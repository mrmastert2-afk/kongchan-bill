import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { toJpeg } from 'html-to-image';

function dataUrlToBlob(dataUrl: string, mimeType: string): Blob {
  const parts = dataUrl.split(',');
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function blobToBase64Data(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ແປງຮູບບິນບໍ່ສຳເລັດ'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

// Always snapshot the bill at a spacious 580px width x 3x pixelRatio = 1,740px Ultra-HD JPG,
// so even on narrow 360px phones the exported image is wide, compact, and razor-sharp.
const EXPORT_WIDTH_PX = 580;

export async function renderBillToBlob(node: HTMLElement): Promise<Blob> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-10000px';
  wrapper.style.top = '0';
  wrapper.style.width = `${EXPORT_WIDTH_PX}px`;
  wrapper.style.background = '#FFFFFF';
  wrapper.style.zIndex = '-1';
  wrapper.style.pointerEvents = 'none';

  const clone = node.cloneNode(true) as HTMLElement;
  clone.style.width = `${EXPORT_WIDTH_PX}px`;
  clone.style.maxWidth = `${EXPORT_WIDTH_PX}px`;
  clone.style.margin = '0';
  clone.style.borderRadius = '0';
  clone.style.boxShadow = 'none';

  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    // Wait two frames so layout & images settle cleanly at 580px width
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

    const dataUrl = await toJpeg(clone, {
      cacheBust: true,
      width: EXPORT_WIDTH_PX,
      pixelRatio: 3, // 580 * 3 = 1,740px Ultra-HD
      quality: 0.98,
      backgroundColor: '#FFFFFF',
      skipAutoScale: true,
    });
    if (!dataUrl) {
      throw new Error('ບໍ່ສາມາດສ້າງຮູບໃບບິນໄດ້');
    }
    return dataUrlToBlob(dataUrl, 'image/jpeg');
  } finally {
    document.body.removeChild(wrapper);
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadBillImage(node: HTMLElement, billNo: string): Promise<string> {
  const blob = await renderBillToBlob(node);
  const filename = `bill-${billNo.replace(/[^a-zA-Z0-9-_]/g, '_')}.jpg`;

  if (Capacitor.isNativePlatform()) {
    const base64Data = await blobToBase64Data(blob);
    try {
      await Filesystem.writeFile({
        path: `KongchanBills/${filename}`,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });
      return filename;
    } catch {
      const cached = await Filesystem.writeFile({
        path: filename,
        data: base64Data,
        directory: Directory.Cache,
      });
      await Share.share({
        title: `ໃບບິນ ${billNo}`,
        files: [cached.uri],
      });
      return filename;
    }
  }

  triggerBlobDownload(blob, filename);
  return filename;
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

export async function shareBillImage(
  node: HTMLElement,
  billNo: string,
  shopName: string
): Promise<ShareOutcome> {
  const blob = await renderBillToBlob(node);
  const filename = `bill-${billNo.replace(/[^a-zA-Z0-9-_]/g, '_')}.jpg`;

  if (Capacitor.isNativePlatform()) {
    const base64Data = await blobToBase64Data(blob);
    const saved = await Filesystem.writeFile({
      path: filename,
      data: base64Data,
      directory: Directory.Cache,
    });
    try {
      await Share.share({
        title: `ໃບບິນ ${billNo} — ${shopName}`,
        text: `ໃບບິນຈາກ ${shopName} (${billNo})`,
        files: [saved.uri],
        dialogTitle: 'ສົ່ງຮູບໃບບິນ (WhatsApp / Messenger)',
      });
      return 'shared';
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('cancel')) return 'cancelled';
      throw err;
    }
  }

  const file = new File([blob], filename, { type: 'image/jpeg' });
  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };

  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        title: `ໃບບິນ ${billNo} — ${shopName}`,
        text: `ໃບບິນຈາກ ${shopName} (${billNo})`,
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  triggerBlobDownload(blob, filename);
  return 'downloaded';
}
