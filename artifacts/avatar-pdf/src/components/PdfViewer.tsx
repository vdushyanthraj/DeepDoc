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

/**
 * Two-pass text layer render:
 * Pass 1 — position each span at the correct x/y/font-size from the PDF transform.
 * Pass 2 — measure the actual rendered width, apply scaleX so text width matches PDF exactly.
 * This gives pixel-accurate selection that lines up with the canvas.
 */
async function buildTextLayer(
  page: pdfjsLib.PDFPageProxy,
  viewport: pdfjsLib.PageViewport,
  container: HTMLDivElement
) {
  const textContent = await page.getTextContent();

  type SpanMeta = { span: HTMLSpanElement; targetWidth: number; angle: number };
  const metas: SpanMeta[] = [];

  // Pass 1: create spans, position them
  for (const item of textContent.items) {
    if (!("str" in item) || !item.str.trim()) continue;

    // Apply viewport transform to the item's content-space transform
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    // tx = [a, b, c, d, translateX, translateY]
    const angle = Math.atan2(tx[1], tx[0]);
    const fontHeight = Math.hypot(tx[2], tx[3]);
    const x = tx[4];
    // PDF y-origin is bottom-left; translateY here is already flipped by viewport
    const y = tx[5] - fontHeight;

    const span = document.createElement("span");
    span.textContent = item.str;
    span.style.cssText = `
      position: absolute;
      left: ${x}px;
      top: ${y}px;
      font-size: ${fontHeight}px;
      font-family: sans-serif;
      white-space: pre;
      color: transparent;
      cursor: text;
      transform-origin: 0% 0%;
      line-height: 1;
      user-select: text;
    `;
    if (angle !== 0) span.style.transform = `rotate(${angle}rad)`;
    container.appendChild(span);

    // item.width is in PDF units; at this viewport scale it becomes:
    const targetWidth = item.width * viewport.scale;
    metas.push({ span, targetWidth, angle });
  }

  // Pass 2: measure rendered width and apply scaleX to match PDF width exactly
  for (const { span, targetWidth, angle } of metas) {
    if (targetWidth <= 0) continue;
    const measured = span.getBoundingClientRect().width;
    if (measured <= 0) continue;
    const sx = targetWidth / measured;
    const rot = angle !== 0 ? `rotate(${angle}rad) ` : "";
    span.style.transform = `${rot}scaleX(${sx})`;
  }
}

export function PdfViewer({ onHighlight, onClearHighlight, onFileLoad }: PdfViewerProps) {
  const [file, setFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadPdf = useCallback(async (f: File) => {
    const arrayBuffer = await f.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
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
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }, [handleFile]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
    e.target.value = "";
  }, [handleFile]);

  const handleSelectionChange = useCallback(() => {
    const sel = window.getSelection();
    if (sel && sel.toString().trim().length > 0) {
      const range = sel.getRangeAt(0);
      onHighlight(sel.toString().trim(), range.getBoundingClientRect());
    } else {
      onClearHighlight();
    }
  }, [onHighlight, onClearHighlight]);

  useEffect(() => {
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => document.removeEventListener("selectionchange", handleSelectionChange);
  }, [handleSelectionChange]);

  useEffect(() => {
    if (!pdfDoc || !containerRef.current) return;
    let cancelled = false;

    (async () => {
      if (!containerRef.current) return;
      containerRef.current.innerHTML = "";

      for (let p = 1; p <= pdfDoc.numPages; p++) {
        if (cancelled) return;
        const page = await pdfDoc.getPage(p);
        const viewport = page.getViewport({ scale: 1.5 });

        // Page wrapper — both layers are absolutely positioned inside this
        const wrapper = document.createElement("div");
        wrapper.style.cssText = `
          position: relative;
          flex-shrink: 0;
          margin-bottom: 16px;
          width: ${viewport.width}px;
          height: ${viewport.height}px;
          box-shadow: 0 4px 24px rgba(0,0,0,0.6);
        `;

        // Canvas (render layer, pointer-events off so clicks reach text spans)
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.cssText = "position: absolute; top:0; left:0; pointer-events: none;";
        wrapper.appendChild(canvas);

        // Text layer (on top, captures mouse for selection)
        const textDiv = document.createElement("div");
        textDiv.style.cssText = `
          position: absolute; top:0; left:0;
          width: ${viewport.width}px; height: ${viewport.height}px;
          overflow: hidden; user-select: text;
        `;
        wrapper.appendChild(textDiv);

        containerRef.current!.appendChild(wrapper);

        // Render PDF graphics
        await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
        if (cancelled) return;

        // Overlay selectable text spans
        await buildTextLayer(page, viewport, textDiv);
      }
    })();

    return () => { cancelled = true; };
  }, [pdfDoc]);

  /* ── Upload screen ── */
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
        <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={handleInputChange} />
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

  /* ── PDF viewer ── */
  return (
    <div className="relative w-full h-full flex flex-col">
      <div className="flex items-center justify-between px-4 py-2 bg-card/80 border-b border-border backdrop-blur-sm shrink-0">
        <span className="font-mono text-xs text-primary/70 truncate max-w-[80%]">{file.name}</span>
        <button
          onClick={handleClose}
          className="flex items-center gap-1 text-xs font-mono text-muted-foreground hover:text-destructive transition-colors px-2 py-1 rounded border border-transparent hover:border-destructive/50"
        >
          <X className="w-3 h-3" /> Close
        </button>
      </div>
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto bg-background/90 p-8 flex flex-col items-center"
      />
    </div>
  );
}
