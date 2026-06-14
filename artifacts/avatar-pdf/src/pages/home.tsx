import { useState, useRef, useCallback, useEffect } from "react";
import { PdfViewer } from "@/components/PdfViewer";
import { HistorySidebar } from "@/components/HistorySidebar";
import { AnimatedAvatar } from "@/components/AnimatedAvatar";
import { useExplainPdf } from "@/hooks/use-explain";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BrainCircuit, Send } from "lucide-react";
import { cn } from "@/lib/utils";

const RATE_LIMIT_MSG = "Whew! I'm catching my breath. Give me just a few seconds before highlighting another line!";

export default function Home() {
  const [pdfTitle, setPdfTitle] = useState<string | null>(null);
  const [avatarType, setAvatarType] = useState<string>("Robot");
  const [selection, setSelection] = useState<{ text: string; rect: DOMRect } | null>(null);
  const [question, setQuestion] = useState("");
  const [showSpeechBubble, setShowSpeechBubble] = useState(false);
  const questionInputRef = useRef<HTMLInputElement>(null);

  const { explanation, isTalking, isRateLimited, explain, reset } = useExplainPdf();

  /* ── Auto-focus question input when selection appears ── */
  useEffect(() => {
    if (selection && !isTalking) {
      setTimeout(() => questionInputRef.current?.focus(), 50);
    }
  }, [selection, isTalking]);

  /* ── Draggable avatar ── */
  const [avatarFixed, setAvatarFixed] = useState<{ x: number; y: number } | null>(null);
  const [avatarHighlightPos, setAvatarHighlightPos] = useState<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);
  const dragStart = useRef<{ mx: number; my: number; ax: number; ay: number } | null>(null);
  const avatarRef = useRef<HTMLDivElement>(null);

  const handleAvatarMouseDown = useCallback((e: React.MouseEvent) => {
    if (isTalking) return;
    e.preventDefault();
    const el = avatarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragStart.current = { mx: e.clientX, my: e.clientY, ax: rect.left, ay: rect.top };
    isDraggingRef.current = false;

    const onMove = (ev: MouseEvent) => {
      if (!dragStart.current) return;
      const dx = ev.clientX - dragStart.current.mx;
      const dy = ev.clientY - dragStart.current.my;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) isDraggingRef.current = true;
      setAvatarFixed({ x: dragStart.current.ax + dx, y: dragStart.current.ay + dy });
      setAvatarHighlightPos(null);
    };
    const onUp = () => {
      dragStart.current = null;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [isTalking]);

  /* ── Highlight / selection ── */
  const handleFileLoad = useCallback((title: string | null) => {
    setPdfTitle(title);
    if (!title) {
      setSelection(null);
      setQuestion("");
      setAvatarHighlightPos(null);
      setShowSpeechBubble(false);
      reset();
    }
  }, [reset]);

  const handleHighlight = useCallback((text: string, rect: DOMRect) => {
    if (!isTalking) {
      setSelection({ text, rect });
      setQuestion("");
    }
  }, [isTalking]);

  const handleClearHighlight = useCallback(() => {
    // Don't auto-clear while the popup is visible — user must explicitly
    // dismiss via Escape, submit, or clicking outside the popup.
    if (!isTalking && !selection) setSelection(null);
  }, [isTalking, selection]);

  /* ── Kick off explanation/question ── */
  const handleSubmit = useCallback(async (q?: string) => {
    if (!selection) return;

    setAvatarHighlightPos({
      x: Math.min(selection.rect.right + 20, window.innerWidth - 320),
      y: Math.max(selection.rect.top - 50, 10),
    });
    setAvatarFixed(null);
    setShowSpeechBubble(true);
    setSelection(null);
    setQuestion("");

    await explain(selection.text, pdfTitle, avatarType, q?.trim() || undefined);

    setTimeout(() => {
      setAvatarHighlightPos(null);
      setShowSpeechBubble(false);
    }, 5000);
  }, [selection, pdfTitle, avatarType, explain]);

  /* ── Dismiss popup on Escape or click-outside ── */
  const popupRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setSelection(null); setQuestion(""); }
    };
    const onPointer = (e: PointerEvent) => {
      if (selection && popupRef.current && !popupRef.current.contains(e.target as Node)) {
        setSelection(null);
        setQuestion("");
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [selection]);

  /* ── Avatar position ── */
  const avatarStyle: React.CSSProperties = avatarHighlightPos
    ? { position: "fixed", top: avatarHighlightPos.y, left: avatarHighlightPos.x, zIndex: 50 }
    : avatarFixed
    ? { position: "fixed", top: avatarFixed.y, left: avatarFixed.x, zIndex: 50 }
    : { position: "fixed", bottom: "2rem", right: "calc(400px + 2rem)", zIndex: 50 };

  /* ── Selection popup position — stays on screen ── */
  const popupTop = selection ? Math.min(selection.rect.bottom + 10, window.innerHeight - 160) : 0;
  const popupLeft = selection ? Math.max(10, Math.min(selection.rect.left, window.innerWidth - 380)) : 0;

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-background text-foreground dark">

      {/* Header */}
      <div className="fixed top-4 left-4 z-50 flex items-center gap-4 bg-card/80 backdrop-blur-md p-2 rounded-lg border border-border shadow-lg">
        <BrainCircuit className="text-primary w-6 h-6 animate-pulse" />
        <span className="font-mono text-primary text-sm uppercase tracking-widest">A.I. Core</span>
        <Select value={avatarType} onValueChange={setAvatarType}>
          <SelectTrigger className="w-[150px] border-primary/50 text-primary font-mono bg-background">
            <SelectValue placeholder="Select Avatar" />
          </SelectTrigger>
          <SelectContent className="bg-background border-primary/50 text-primary font-mono">
            <SelectItem value="Robot">Robot</SelectItem>
            <SelectItem value="Cat">Cat</SelectItem>
            <SelectItem value="Wizard">Wizard</SelectItem>
            <SelectItem value="Human">Human</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* PDF area */}
      <div className="flex-1 relative overflow-hidden">
        <PdfViewer
          onHighlight={handleHighlight}
          onClearHighlight={handleClearHighlight}
          onFileLoad={handleFileLoad}
        />

        {/* Selection popup — question input + action buttons */}
        {selection && !isTalking && !showSpeechBubble && (
          <div
            ref={popupRef}
            className="fixed z-40 w-[360px] bg-card/95 backdrop-blur-md border border-primary/60 rounded-xl shadow-[0_0_24px_rgba(0,255,255,0.15)] animate-in fade-in zoom-in-95 duration-150"
            style={{ top: popupTop, left: popupLeft }}
          >
            {/* Selected text preview */}
            <div className="px-4 pt-3 pb-2 border-b border-border">
              <p className="font-mono text-[11px] text-primary/50 uppercase tracking-widest mb-1">Selected text</p>
              <p className="text-xs text-muted-foreground line-clamp-2 font-mono leading-relaxed">
                "{selection.text.length > 120 ? selection.text.slice(0, 120) + "…" : selection.text}"
              </p>
            </div>

            {/* Question input */}
            <div className="px-4 py-3">
              <div className="flex items-center gap-2 bg-background/70 border border-border rounded-lg px-3 py-2 focus-within:border-primary/70 transition-colors">
                <input
                  ref={questionInputRef}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSubmit(question);
                    if (e.key === "Escape") { setSelection(null); setQuestion(""); }
                  }}
                  placeholder="Ask a specific question… or leave blank to explain"
                  className="flex-1 bg-transparent text-xs font-mono text-foreground placeholder:text-muted-foreground/60 outline-none"
                />
                <button
                  onClick={() => handleSubmit(question)}
                  className="text-primary hover:text-primary/80 transition-colors"
                  title="Send"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => handleSubmit()}
                  className="flex-1 text-xs font-mono py-1.5 rounded border border-border text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors"
                >
                  ⚡ Explain
                </button>
                <button
                  onClick={() => handleSubmit(question)}
                  disabled={!question.trim()}
                  className="flex-1 text-xs font-mono py-1.5 rounded border border-primary/60 text-primary hover:bg-primary hover:text-background transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  ✦ Ask Question
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* History sidebar */}
      <HistorySidebar />

      {/* Draggable avatar */}
      <div
        ref={avatarRef}
        style={avatarStyle}
        className="transition-[top,left] duration-700 ease-in-out select-none"
        onMouseDown={handleAvatarMouseDown}
        title="Drag to reposition"
      >
        <div className={cn("relative", !isTalking && "cursor-grab active:cursor-grabbing")}>
          <AnimatedAvatar type={avatarType} isTalking={isTalking} className="w-24 h-24" />

          {/* Speech bubble */}
          {showSpeechBubble && (
            <div className="absolute top-0 left-full ml-4 w-72 p-4 rounded-xl bg-card border border-primary/50 shadow-[0_0_20px_rgba(0,255,255,0.2)] animate-in fade-in slide-in-from-left-4 font-mono text-sm leading-relaxed before:content-[''] before:absolute before:right-full before:top-10 before:border-8 before:border-transparent before:border-r-card">
              {isRateLimited ? (
                <div className="text-yellow-400">{RATE_LIMIT_MSG}</div>
              ) : explanation ? (
                <div className="text-foreground">
                  {explanation}
                  {isTalking && <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-1 align-middle" />}
                </div>
              ) : (
                <div className="text-primary/70 animate-pulse">[ ANALYZING TARGET DATA... ]</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
