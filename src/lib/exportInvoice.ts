import { toBlob, toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

export async function exportElementToPngDataUrl(element: HTMLElement): Promise<string> {
  return toPng(element, {
    cacheBust: true,
    pixelRatio: 2.5,
    backgroundColor: '#ffffff',
  });
}

export async function downloadInvoicePng(element: HTMLElement, fileName: string): Promise<void> {
  const dataUrl = await exportElementToPngDataUrl(element);
  const link = document.createElement('a');
  link.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
  link.href = dataUrl;
  link.click();
}

function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Không thể đọc kích thước ảnh để xuất PDF'));
    img.src = dataUrl;
  });
}

/**
 * Generates and downloads a real, high-resolution PDF file directly in the browser.
 * Works reliably on Desktop & Mobile (Chrome, Safari, Edge, Zalo WebView) without depending on window.print().
 */
export async function downloadInvoicePdf(
  element: HTMLElement,
  fileName: string,
  isThermalReceipt = false,
): Promise<void> {
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const dataUrl = await exportElementToPngDataUrl(element);
  const { width: imgPxW, height: imgPxH } = await loadImageDimensions(dataUrl);

  if (isThermalReceipt) {
    // 80mm thermal receipt paper width, auto height
    const paperWidthMm = 80;
    const marginMm = 3;
    const contentWidthMm = paperWidthMm - marginMm * 2;
    const contentHeightMm = (imgPxH * contentWidthMm) / imgPxW;
    const paperHeightMm = Math.max(100, contentHeightMm + marginMm * 2);

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [paperWidthMm, paperHeightMm],
    });
    pdf.addImage(dataUrl, 'PNG', marginMm, marginMm, contentWidthMm, contentHeightMm, undefined, 'FAST');
    pdf.save(safeName);
    return;
  }

  // Standard A4 portrait (210 x 297 mm)
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();
  const marginMm = 10;
  const maxWidthMm = pageWidthMm - marginMm * 2;
  const maxHeightMm = pageHeightMm - marginMm * 2;

  let renderW = maxWidthMm;
  let renderH = (imgPxH * renderW) / imgPxW;

  // If invoice fits within one A4 page or is slightly taller, scale proportionally to fit cleanly on 1 page
  if (renderH > maxHeightMm) {
    const scale = maxHeightMm / renderH;
    renderW = renderW * scale;
    renderH = maxHeightMm;
  }

  const offsetX = (pageWidthMm - renderW) / 2;
  pdf.addImage(dataUrl, 'PNG', offsetX, marginMm, renderW, renderH, undefined, 'FAST');
  pdf.save(safeName);
}

export async function shareInvoicePng(
  element: HTMLElement,
  fileName: string,
  title: string,
  text: string,
): Promise<'shared' | 'downloaded'> {
  const safeName = fileName.endsWith('.png') ? fileName : `${fileName}.png`;

  try {
    const blob = await toBlob(element, {
      cacheBust: true,
      pixelRatio: 2.5,
      backgroundColor: '#ffffff',
    });

    if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      const file = new File([blob], safeName, { type: 'image/png' });
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;

      if (canShareFiles) {
        await navigator.share({
          title,
          text,
          files: [file],
        });
        return 'shared';
      }
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'shared';
    }
  }

  await downloadInvoicePng(element, safeName);
  return 'downloaded';
}

export async function copyInvoiceImageToClipboard(element: HTMLElement): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
    return false;
  }
  const blob = await toBlob(element, {
    cacheBust: true,
    pixelRatio: 2.5,
    backgroundColor: '#ffffff',
  });
  if (!blob) return false;
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  return true;
}

export function triggerTextDownload(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
