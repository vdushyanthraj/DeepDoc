import { useState, useRef, useEffect, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { X } from "lucide-react";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface PdfViewerProps {
  onHighlight: (text: string, rect: DOMRect) => void;
  onClearHighlight: () => void;
  onFileLoad: (title: string | null) => void;
}

export function PdfViewer({ onHighlight, onClearHighlight, onFileLoad }: PdfViewerProps) {
  const [file, setFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadPdf = useCallback(async (f: File) => {
    const arrayBuffer = await f.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    setPdfDoc(pdf);
  }, []);

  const handleFile = useCallback((f: File) => {
    if (!f || f.type !== "application/pdf") return;
    setFile(f);
    onFileLoad(f.name);
    loadPdf(f);
  }, [onFileLoad, loadPdf]);

  const handleClose = useCallback(() => {
    setFile(null);
    setPdfDoc(null);
    onFileLoad(null);
    onClearHighlight();
  }, [onFileLoad, onClearHighlight]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) handleFile(droppedFile);
  }, [handleFile]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
    e.target.value = "";
  }, [handleFile]);

  const handleSelect = useCallback(() => {
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      onHighlight(selection.toString(), rect);
    } else {
      onClearHighlight();
    }
  }, [onHighlight, onClearHighlight]);

  useEffect(() => {
    document.addEventListener("selectionchange", handleSelect);
    return () => document.removeEventListener("selectionchange", handleSelect);
  }, [handleSelect]);

  useEffect(() => {
    if (!pdfDoc || !containerRef.current) return;
    let cancelled = false;

    const renderPages = async () => {
      if (!containerRef.current) return;
      containerRef.current.innerHTML = "";

      for (let i = 1; i <= pdfDoc.numPages; i++) {
        if (cancelled) return;
        const page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale: 1.5 });

        const pageWrapper = document.createElement("div");
        pageWrapper.style.cssText = `
          position: relative;
          margin-bottom: 16px;
          width: ${viewport.width}px;
          height: ${viewport.height}px;
          box-shadow: 0 4px 20px rgba(0,0,0,0.5);
        `;

        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.cssText = "display: block;";
        pageWrapper.appendChild(canvas);

        const textLayerDiv = document.createElement("div");
        textLayerDiv.className = "pdfTextLayer";
        textLayerDiv.style.cssText = `
          position: absolute;
          top: 0; left: 0;
          width: ${viewport.width}px;
          height: ${viewport.height}px;
          overflow: hidden;
          line-height: 1;
          text-size-adjust: none;
          transform-origin: 0 0;
          z-index: 2;
        `;
        pageWrapper.appendChild(textLayerDiv);

        if (!cancelled) containerRef.current?.appendChild(pageWrapper);

        const context = canvas.getContext("2d")!;
        await page.render({ canvasContext: context, viewport }).promise;

        if (cancelled) return;

        const textLayer = new (pdfjsLib as any).TextLayer({
          textContentSource: page.streamTextContent(),
          container: textLayerDiv,
          viewport,
        });
        await textLayer.render();
      }
    };

    renderPages();
    return () => { cancelled = true; };
  }, [pdfDoc]);

  if (!file) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center border-2 border-dashed rounded-lg transition-colors cursor-pointer ${
          isDragging
            ? "border-primary bg-primary/10"
            : "border-primary/50 bg-background/50 hover:bg-background/80 hover:border-primary/80"
        }`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={handleInputChange}
        />
        <div className="text-primary text-5xl mb-4 select-none">⬆</div>
        <div className="text-primary text-2xl font-mono mb-2 select-none">Drop PDF Here</div>
        <p className="text-muted-foreground text-sm mb-4 select-none">or</p>
        <button
          className="px-5 py-2 rounded border border-primary text-primary font-mono text-sm hover:bg-primary hover:text-background transition-colors select-none"
          onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
        >
          Browse Files
        </button>
        <p className="text-muted-foreground text-xs mt-4 select-none">PDF documents only</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 bg-card/80 border-b border-border backdrop-blur-sm shrink-0">
        <span className="font-mono text-xs text-primary/70 truncate max-w-[80%]">{file.name}</span>
        <button
          onClick={handleClose}
          className="flex items-center gap-1 text-xs font-mono text-muted-foreground hover:text-destructive transition-colors px-2 py-1 rounded border border-transparent hover:border-destructive/50"
          title="Close PDF"
        >
          <X className="w-3 h-3" />
          Close
        </button>
      </div>
      {/* PDF pages */}
      <div
        className="flex-1 overflow-y-auto bg-background/90 p-8 flex flex-col items-center"
        ref={containerRef}
      />
    </div>
  );
}
