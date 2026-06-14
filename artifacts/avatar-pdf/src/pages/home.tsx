import { useState, useEffect, useRef } from "react";
import { PdfViewer } from "@/components/PdfViewer";
import { HistorySidebar } from "@/components/HistorySidebar";
import { AnimatedAvatar } from "@/components/AnimatedAvatar";
import { useExplainPdf } from "@/hooks/use-explain";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BrainCircuit } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Home() {
  const [pdfTitle, setPdfTitle] = useState<string | null>(null);
  const handleFileLoad = (title: string | null) => {
    setPdfTitle(title);
    if (!title) {
      setSelection(null);
      setAvatarPos(null);
      setShowSpeechBubble(false);
    }
  };
  const [avatarType, setAvatarType] = useState<string>("Robot");
  
  const [selection, setSelection] = useState<{ text: string; rect: DOMRect } | null>(null);
  const [avatarPos, setAvatarPos] = useState<{ top: number; left: number } | null>(null);
  const [showSpeechBubble, setShowSpeechBubble] = useState(false);
  
  const { explanation, isTalking, explain, setExplanation, setIsTalking } = useExplainPdf();
  
  const handleHighlight = (text: string, rect: DOMRect) => {
    // Only show button if not currently talking
    if (!isTalking) {
      setSelection({ text, rect });
    }
  };

  const handleClearHighlight = () => {
    if (!isTalking) {
      setSelection(null);
    }
  };

  const handleAskAvatar = () => {
    if (!selection) return;
    
    // Move avatar near the highlighted text
    setAvatarPos({
      top: selection.rect.top - 50,
      left: selection.rect.right + 20
    });
    setShowSpeechBubble(true);
    
    explain(selection.text, pdfTitle, avatarType).then(() => {
      // Return home after a delay when done
      setTimeout(() => {
        setAvatarPos(null);
        setShowSpeechBubble(false);
        setSelection(null);
      }, 5000);
    });
  };

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-background text-foreground dark">
      {/* Top Header Bar for Avatar Selection */}
      <div className="fixed top-4 left-4 z-50 flex items-center gap-4 bg-card/80 backdrop-blur-md p-2 rounded-lg border border-border shadow-lg">
        <BrainCircuit className="text-primary w-6 h-6 animate-pulse" />
        <span className="font-mono text-primary text-sm uppercase tracking-widest glow-text">A.I. Core</span>
        <Select value={avatarType} onValueChange={setAvatarType}>
          <SelectTrigger className="w-[150px] border-primary/50 text-primary font-mono bg-background" data-testid="select-avatar-type">
            <SelectValue placeholder="Select Avatar" />
          </SelectTrigger>
          <SelectContent className="bg-background border-primary/50 text-primary font-mono">
            <SelectItem value="Robot" data-testid="avatar-robot">Robot</SelectItem>
            <SelectItem value="Cat" data-testid="avatar-cat">Cat</SelectItem>
            <SelectItem value="Wizard" data-testid="avatar-wizard">Wizard</SelectItem>
            <SelectItem value="Human" data-testid="avatar-human">Human</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 relative overflow-hidden">
        <PdfViewer 
          onHighlight={handleHighlight}
          onClearHighlight={handleClearHighlight}
          onFileLoad={handleFileLoad}
        />
        
        {/* Floating Ask Avatar Button */}
        {selection && !isTalking && !showSpeechBubble && (
          <div 
            className="fixed z-40"
            style={{ 
              top: selection.rect.bottom + 10, 
              left: selection.rect.left 
            }}
          >
            <Button 
              onClick={handleAskAvatar}
              className="font-mono shadow-[0_0_15px_rgba(0,255,255,0.5)] border border-primary animate-in fade-in zoom-in"
              data-testid="button-ask-avatar"
            >
              Initialize Scan
            </Button>
          </div>
        )}
      </div>

      {/* History Sidebar */}
      <HistorySidebar />

      {/* The Avatar layer */}
      <div 
        className={cn(
          "fixed z-50 transition-all duration-1000 ease-in-out",
          !avatarPos && "bottom-8 right-[420px]" // default home position (offset by sidebar width + padding)
        )}
        style={avatarPos ? {
          top: avatarPos.top,
          left: avatarPos.left
        } : undefined}
      >
        <div className="relative">
          <AnimatedAvatar 
            type={avatarType} 
            isTalking={isTalking}
            className="w-24 h-24"
          />
          
          {/* Speech Bubble */}
          {showSpeechBubble && (
            <div className="absolute top-0 left-full ml-4 w-64 p-4 rounded-xl bg-card border border-primary/50 shadow-[0_0_20px_rgba(0,255,255,0.2)] animate-in fade-in slide-in-from-left-4 font-mono text-sm leading-relaxed before:content-[''] before:absolute before:right-full before:top-10 before:border-8 before:border-transparent before:border-r-card">
              {explanation ? (
                <div className="text-foreground">
                  {explanation}
                  {isTalking && <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-1 align-middle" />}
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
