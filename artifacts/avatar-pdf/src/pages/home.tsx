import { useState, useRef, useCallback, useEffect } from "react";
import { PdfViewer } from "@/components/PdfViewer";
import { HistorySidebar } from "@/components/HistorySidebar";
import { AnimatedAvatar } from "@/components/AnimatedAvatar";
import { useExplainPdf } from "@/hooks/use-explain";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BrainCircuit } from "lucide-react";
import { cn } from "@/lib/utils";

const RATE_LIMIT_MSG = "Whew! I'm catching my breath. Give me just a few seconds before highlighting another line!";

export default function Home() {
  const [pdfTitle, setPdfTitle] = useState<string | null>(null);
  const [avatarType, setAvatarType] = useState<string>("Robot");
  const [selection, setSelection] = useState<{ text: string; rect: DOMRect } | null>(null);
  const [showSpeechBubble, setShowSpeechBubble] = useState(false);

  const { explanation, isTalking, isRateLimited, explain, reset } = useExplainPdf();

  /* ── Draggable avatar ── */
  // Default position: bottom-right, left of sidebar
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
      setAvatarHighlightPos(null);
      setShowSpeechBubble(false);
      reset();
    }
  }, [reset]);

  const handleHighlight = useCallback((text: string, rect: DOMRect) => {
    if (!isTalking) setSelection({ text, rect });
  }, [isTalking]);

  const handleClearHighlight = useCallback(() => {
    if (!isTalking) setSelection(null);
  }, [isTalking]);

  /* ── Kick off explanation ── */
  const handleAskAvatar = useCallback(async () => {
    if (!selection) return;

    // Move avatar near the selected text
    setAvatarHighlightPos({
      x: Math.min(selection.rect.right + 20, window.innerWidth - 280),
      y: Math.max(selection.rect.top - 50, 10),
    });
    setAvatarFixed(null);
    setShowSpeechBubble(true);
    setSelection(null);

    await explain(selection.text, pdfTitle, avatarType);

    // Return home after a short pause
    setTimeout(() => {
      setAvatarHighlightPos(null);
      setShowSpeechBubble(false);
    }, 5000);
  }, [selection, pdfTitle, avatarType, explain]);

  /* ── Resolve final avatar position ── */
  const avatarStyle: React.CSSProperties = avatarHighlightPos
    ? { position: "fixed", top: avatarHighlightPos.y, left: avatarHighlightPos.x, zIndex: 50 }
    : avatarFixed
    ? { position: "fixed", top: avatarFixed.y, left: avatarFixed.x, zIndex: 50 }
    : { position: "fixed", bottom: "2rem", right: "calc(400px + 2rem)", zIndex: 50 };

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

        {/* "Initialize Scan" button appears above the selection */}
        {selection && !isTalking && !showSpeechBubble && (
          <div
            className="fixed z-40"
            style={{ top: selection.rect.bottom + 10, left: selection.rect.left }}
          >
            <button
              onClick={handleAskAvatar}
              className="px-4 py-2 font-mono text-sm border border-primary text-primary bg-background/80 backdrop-blur rounded shadow-[0_0_15px_rgba(0,255,255,0.4)] hover:bg-primary hover:text-background transition-all animate-in fade-in zoom-in"
            >
              ⚡ Initialize Scan
            </button>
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
                <div className="text-yellow-400">
                  {RATE_LIMIT_MSG}
                </div>
              ) : explanation ? (
                <div className="text-foreground">
                  {explanation}
                  {isTalking && (
                    <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-1 align-middle" />
                  )}
                </div>
              ) : (
                <div className="text-primary/70 animate-pulse">
                  [ ANALYZING TARGET DATA... ]
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
