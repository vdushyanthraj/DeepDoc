import { useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getListExplanationsQueryKey } from "@workspace/api-client-react";

const TYPEWRITER_DELAY_MS = 22;

/** Pick a voice + prosody style per avatar character */
function getVoiceConfig(avatarType: string): { pitch: number; rate: number; preferName?: string } {
  switch (avatarType) {
    case "Robot":   return { pitch: 0.65, rate: 0.88 };
    case "Cat":     return { pitch: 1.55, rate: 1.15 };
    case "Wizard":  return { pitch: 0.75, rate: 0.80 };
    case "Human":
    default:        return { pitch: 1.05, rate: 1.00 };
  }
}

export function useExplainPdf() {
  const queryClient = useQueryClient();
  const [displayedText, setDisplayedText] = useState("");
  const [isTalking, setIsTalking] = useState(false);
  const [isRateLimited, setIsRateLimited] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  /* ── Cancel everything ── */
  const stopAll = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    utteranceRef.current = null;
  }, []);

  /* ── Typewriter (visual only — no longer owns isTalking) ── */
  const runTypewriter = useCallback((fullText: string) => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    let i = 0;
    const step = () => {
      i++;
      setDisplayedText(fullText.slice(0, i));
      if (i < fullText.length) {
        timerRef.current = setTimeout(step, TYPEWRITER_DELAY_MS);
      }
      // isTalking is NOT cleared here — speech synthesis owns that
    };
    step();
  }, []);

  /* ── Text-to-speech — drives isTalking via audio events ── */
  const speakText = useCallback((text: string, avatarType: string) => {
    if (!("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel(); // cancel any previous
    const cfg = getVoiceConfig(avatarType);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.pitch = cfg.pitch;
    utterance.rate = cfg.rate;
    utterance.volume = 1;

    // Pick a voice if available
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      // Prefer English voices; for Robot pick a deeper one if possible
      const en = voices.filter((v) => v.lang.startsWith("en"));
      utterance.voice = en[0] ?? voices[0];
    }

    utterance.onstart = () => setIsTalking(true);
    utterance.onend = () => { setIsTalking(false); utteranceRef.current = null; };
    utterance.onerror = () => { setIsTalking(false); utteranceRef.current = null; };

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, []);

  /* ── Main explain flow ── */
  const explain = useCallback(async (
    selectedText: string,
    pdfTitle: string | null,
    avatarType: string,
    question?: string
  ) => {
    stopAll();
    setDisplayedText("");
    setIsRateLimited(false);
    setIsTalking(true); // "thinking" pulse while waiting for first byte

    let fullText = "";
    let rateLimited = false;

    try {
      const response = await fetch("/api/pdf/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedText, pdfTitle, avatarType, question: question || null }),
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
            rateLimited = true;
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
        // Show text char-by-char and speak it — both start together.
        // isTalking is driven by speech onstart/onend, not typewriter.
        runTypewriter(fullText);
        // Voices may not be loaded yet on first call; tiny delay handles that
        const startSpeech = () => speakText(fullText, avatarType);
        if (window.speechSynthesis.getVoices().length === 0) {
          window.speechSynthesis.addEventListener("voiceschanged", startSpeech, { once: true });
        } else {
          startSpeech();
        }
      } else if (!fullText) {
        setIsTalking(false);
      }
    } catch (e) {
      setIsTalking(false);
      console.error(e);
    }
  }, [stopAll, runTypewriter, speakText, queryClient]);

  const reset = useCallback(() => {
    stopAll();
    setDisplayedText("");
    setIsRateLimited(false);
    setIsTalking(false);
  }, [stopAll]);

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
