"use client";

import { toPng } from "html-to-image";
import JSZip from "jszip";

/**
 * Chart image exports: per-card PNG at 2x retina (interactive controls hidden
 * during capture) and a bulk .zip bundle of all cards + README.txt.
 */

/** Capture one chart card as a 2x PNG data URL. Hides [data-export-hide] controls. */
export async function captureCardPng(el: HTMLElement): Promise<string> {
  return toPng(el, {
    pixelRatio: 2,
    cacheBust: true,
    filter: (node) =>
      !(node instanceof HTMLElement && node.hasAttribute("data-export-hide")),
  });
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

export interface ChartCapture {
  filename: string;
  el: HTMLElement;
}

/** Capture all cards and bundle them (plus README.txt) into one .zip. */
export async function downloadChartsZip(
  captures: ChartCapture[],
  readme: string,
  zipName: string
) {
  const zip = new JSZip();
  for (const c of captures) {
    const dataUrl = await captureCardPng(c.el);
    zip.file(c.filename, dataUrl.split(",")[1], { base64: true });
  }
  zip.file("README.txt", readme);
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = zipName;
  a.click();
  URL.revokeObjectURL(url);
}
