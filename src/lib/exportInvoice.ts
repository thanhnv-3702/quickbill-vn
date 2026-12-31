import { toBlob, toPng } from 'html-to-image';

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
    // User cancelled share sheet or browser rejected file sharing -> fall back to download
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
