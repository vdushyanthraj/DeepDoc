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

router.post("/pdf/explain", async (req, res): Promise<void> => {
  const parsed = ExplainTextBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { selectedText, pdfTitle, avatarType } = parsed.data;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  let fullExplanation = "";

  try {
    const stream = await ai.models.generateContentStream({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `You are a brilliant AI companion embedded in a PDF reader. Explain the following highlighted text in a clear, concise, and engaging way. Keep the explanation to 2-4 sentences. Be insightful, not just surface-level.

Highlighted text:
"${selectedText}"${pdfTitle ? `\n\n(From document: ${pdfTitle})` : ""}`,
            },
          ],
        },
      ],
      config: { maxOutputTokens: 8192 },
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
    });
  } catch (err) {
    req.log.error({ err }, "Gemini stream error");
    res.write(`data: ${JSON.stringify({ error: "AI error occurred" })}\n\n`);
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
