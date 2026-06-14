import { useState, useRef, useEffect, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import "pdfjs-dist/web/pdf_viewer.css";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface PdfViewerProps {
  onHighlight: (text: string, rect: DOMRect) => void;
  onClearHighlight: () => void;
  onFileLoad: (title: string) => void;
}

export function PdfViewer({ onHighlight, onClearHighlight, onFileLoad }: PdfViewerProps) {
  const [file, setFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadPdf = async (url: string) => {
    const loadingTask = pdfjsLib.getDocument(url);
    const pdf = await loadingTask.promise;
    setPdfDoc(pdf);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && droppedFile.type === "application/pdf") {
      setFile(droppedFile);
      onFileLoad(droppedFile.name);
      const url = URL.createObjectURL(droppedFile);
      loadPdf(url);
    }
  }, [onFileLoad]);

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

    const renderPages = async () => {
      containerRef.current!.innerHTML = "";
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale: 1.5 });

        const pageContainer = document.createElement("div");
        pageContainer.className = "relative mb-4 shadow-xl";
        pageContainer.style.width = `${viewport.width}px`;
        pageContainer.style.height = `${viewport.height}px`;

        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.className = "block";
        pageContainer.appendChild(canvas);

        const textLayerDiv = document.createElement("div");
        textLayerDiv.className = "textLayer absolute top-0 left-0 w-full h-full opacity-50";
        pageContainer.appendChild(textLayerDiv);

        containerRef.current!.appendChild(pageContainer);

        const context = canvas.getContext("2d")!;
        await page.render({ canvasContext: context, viewport }).promise;

        const textContent = await page.getTextContent();
        pdfjsLib.renderTextLayer({
          textContent,
          container: textLayerDiv,
          viewport,
          textDivs: []
        });
      }
    };

    renderPages();
  }, [pdfDoc]);

  if (!file) {
    return (
      <div 
        className="w-full h-full flex flex-col items-center justify-center border-2 border-dashed border-primary/50 rounded-lg bg-background/50 hover:bg-background/80 transition-colors"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <div className="text-primary text-4xl mb-4">Drop PDF Here</div>
        <p className="text-muted-foreground text-sm">Upload a document to start analyzing</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full overflow-y-auto bg-background/90 p-8 flex flex-col items-center" ref={containerRef}>
    </div>
  );
}
