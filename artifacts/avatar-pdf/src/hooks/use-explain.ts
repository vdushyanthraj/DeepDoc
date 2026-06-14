import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getListExplanationsQueryKey } from "@workspace/api-client-react";

export function useExplainPdf() {
  const queryClient = useQueryClient();
  const [explanation, setExplanation] = useState("");
  const [isTalking, setIsTalking] = useState(false);

  const explain = async (selectedText: string, pdfTitle: string | null, avatarType: string) => {
    setIsTalking(true);
    setExplanation("");
    try {
      const response = await fetch('/api/pdf/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedText, pdfTitle, avatarType }),
      });
      
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value);
        const lines = text.split('\n').filter(l => l.startsWith('data: '));
        for (const line of lines) {
          const data = JSON.parse(line.slice(6));
          if (data.content) setExplanation(prev => prev + data.content);
          if (data.done) {
            setIsTalking(false);
            queryClient.invalidateQueries({ queryKey: getListExplanationsQueryKey() });
          }
        }
      }
    } catch (e) {
      setIsTalking(false);
      console.error(e);
    }
  };

  return { explanation, isTalking, explain, setExplanation, setIsTalking };
}
