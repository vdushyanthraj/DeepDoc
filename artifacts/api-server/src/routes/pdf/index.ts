import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, explanationsTable } from "@workspace/db";
import {
  ExplainTextBody,
  DeleteExplanationParams,
  ListExplanationsResponseItem,
} from "@workspace/api-zod";
import { ai } from "../../lib/gemini";

const router: IRouter = Router();

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as Record<string, unknown>;
  if (e.status === 429) return true;
  if (typeof e.message === "string") {
    const msg = e.message.toLowerCase();
    if (msg.includes("429") || msg.includes("quota") || msg.includes("resource_exhausted") || msg.includes("rate limit")) return true;
  }
  return false;
}

function buildPrompt(selectedText: string, pdfTitle: string | null | undefined, question: string | null | undefined): string {
  const doc = pdfTitle ? `\n(From: ${pdfTitle})` : "";
  if (question && question.trim()) {
    return `You are a brilliant AI companion in a PDF reader. Answer the user's question about the highlighted text concisely and clearly in 2-4 sentences. Be direct and insightful.

Highlighted text: "${selectedText}"${doc}

User's question: "${question.trim()}"

Answer the question specifically — don't just explain the text generally.`;
  }
  return `You are a brilliant AI companion in a PDF reader. Explain the highlighted text clearly in 2-4 concise sentences. Be insightful, not surface-level.

Highlighted text: "${selectedText}"${doc}`;
}

router.post("/pdf/explain", async (req, res): Promise<void> => {
  const parsed = ExplainTextBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { selectedText, pdfTitle, avatarType, question } = parsed.data;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  let fullExplanation = "";

  try {
    const stream = await ai.models.generateContentStream({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: buildPrompt(selectedText, pdfTitle, question) }] }],
      config: { maxOutputTokens: 350 },
    });

    for await (const chunk of stream) {
      const text = chunk.text;
      if (text) {
        fullExplanation += text;
        res.write(`data: ${JSON.stringify({ content: text })}\n\n`);
      }
    }

    await db.insert(explanationsTable).values({
      selectedText,
      pdfTitle: pdfTitle ?? null,
      explanation: fullExplanation,
      avatarType,
      question: question ?? null,
    });
  } catch (err) {
    if (isRateLimitError(err)) {
      req.log.warn("Gemini rate limit hit (429)");
      res.write(`data: ${JSON.stringify({ status: "ratelimit", message: "Rate limit reached" })}\n\n`);
    } else {
      req.log.error({ err }, "Gemini stream error");
      res.write(`data: ${JSON.stringify({ error: "AI error occurred" })}\n\n`);
    }
  }

  res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  res.end();
});

router.get("/pdf/explanations", async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(explanationsTable)
    .orderBy(explanationsTable.createdAt);

  const result = rows.map((r) =>
    ListExplanationsResponseItem.parse({
      ...r,
      pdfTitle: r.pdfTitle ?? null,
      createdAt: r.createdAt.toISOString(),
    })
  );

  res.json(result);
});

router.delete("/pdf/explanations/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteExplanationParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(explanationsTable)
    .where(eq(explanationsTable.id, params.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Explanation not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
