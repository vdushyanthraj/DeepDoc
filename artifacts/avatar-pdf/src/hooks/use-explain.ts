import { useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getListExplanationsQueryKey } from "@workspace/api-client-react";

const TYPEWRITER_DELAY_MS = 18;

export function useExplainPdf() {
  const queryClient = useQueryClient();
  const [displayedText, setDisplayedText] = useState("");
  const [isTalking, setIsTalking] = useState(false);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTypewriter = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /** Plays text out char-by-char; controls isTalking locally — no backend dependency */
  const runTypewriter = useCallback((fullText: string) => {
    stopTypewriter();
    setIsTalking(true);
    let i = 0;
    const step = () => {
      i++;
      setDisplayedText(fullText.slice(0, i));
      if (i < fullText.length) {
        timerRef.current = setTimeout(step, TYPEWRITER_DELAY_MS);
      } else {
        setIsTalking(false); // mouth stops the exact moment the last char appears
      }
    };
    step();
  }, [stopTypewriter]);

  const explain = useCallback(async (
    selectedText: string,
    pdfTitle: string | null,
    avatarType: string
  ) => {
    stopTypewriter();
    setDisplayedText("");
    setIsRateLimited(false);
    setIsTalking(true); // optimistic — "thinking" state while waiting for first byte

    let fullText = "";
    let rateLimited = false;

    try {
      const response = await fetch("/api/pdf/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedText, pdfTitle, avatarType }),
      });

      const reader = response.body!.getReader();
      const decoder = new TextDecoder();

      outer: while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n").filter((l) => l.startsWith("data: "));

        for (const line of lines) {
          let data: Record<string, unknown>;
          try { data = JSON.parse(line.slice(6)); } catch { continue; }

          if (data.status === "ratelimit") {
            setIsRateLimited(true);
            setIsTalking(false);
            queryClient.invalidateQueries({ queryKey: getListExplanationsQueryKey() });
            break outer;
          }
          if (data.content && typeof data.content === "string") {
            fullText += data.content;
          }
          if (data.done) {
            queryClient.invalidateQueries({ queryKey: getListExplanationsQueryKey() });
          }
        }
      }

      if (!rateLimited && fullText) {
        runTypewriter(fullText);
      } else if (!fullText) {
        setIsTalking(false);
      }
    } catch (e) {
      setIsTalking(false);
      console.error(e);
    }
  }, [stopTypewriter, runTypewriter, queryClient]);

  const reset = useCallback(() => {
    stopTypewriter();
    setDisplayedText("");
    setIsRateLimited(false);
    setIsTalking(false);
  }, [stopTypewriter]);

  return {
    explanation: displayedText,
    isTalking,
    isRateLimited,
    explain,
    reset,
    setExplanation: setDisplayedText,
    setIsTalking,
  };
}
