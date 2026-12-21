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

export async function renderBillToBlob(node: HTMLElement): Promise<Blob> {
  // Ensure self-hosted Saysettha OT font is loaded before snapshot
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  const dataUrl = await toJpeg(node, {
    cacheBust: true,
    pixelRatio: 2.5,
    quality: 0.95,
    backgroundColor: '#FFFFFF',
    skipAutoScale: true,
  });
  if (!dataUrl) {
    throw new Error('ບໍ່ສາມາດສ້າງຮູບໃບບິນໄດ້');
  }
  return dataUrlToBlob(dataUrl, 'image/jpeg');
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
      // Fallback: write to cache & open native share sheet so user can save/send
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
      // Fallback to direct download if Web Share fails on desktop/browser
    }
  }

  triggerBlobDownload(blob, filename);
  return 'downloaded';
}
