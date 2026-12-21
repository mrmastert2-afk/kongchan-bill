import type { PaymentStatus } from '../types';

export function buildBillDriveFileName(
  billNo: string,
  customerName: string,
  paymentStatus: PaymentStatus
): string {
  const statusLao =
    paymentStatus === 'paid'
      ? 'ຈ່າຍແລ້ວ'
      : paymentStatus === 'partial'
        ? 'ມັດຈຳ'
        : 'ຍັງບໍ່ຈ່າຍ';
  const cleanBillNo = (billNo || 'BILL').trim().replace(/[\\/:*?"<>|]/g, '-');
  const cleanCustomer = (customerName || '')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 32);

  if (cleanCustomer) {
    return `${cleanBillNo}_${cleanCustomer}_${statusLao}.jpg`;
  }
  return `${cleanBillNo}_${statusLao}.jpg`;
}

export function blobToBase64(blob: Blob): Promise<string> {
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

export interface GDrivePingResult {
  folderName: string;
  folderUrl: string;
}

export async function testGDriveConnection(params: {
  webhookUrl: string;
  secret: string;
  rootFolder: string;
}): Promise<GDrivePingResult> {
  const url = params.webhookUrl.trim();
  if (!url) throw new Error('ກະລຸນາໃສ່ລິ້ງ Google Apps Script URL ກ່ອນ');

  // Use text/plain to avoid CORS preflight OPTIONS (Apps Script does not serve OPTIONS)
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'ping',
      secret: params.secret.trim(),
      rootFolder: params.rootFolder.trim() || 'ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ - ບິນ',
    }),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    folderName?: string;
    folderUrl?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'ເຊື່ອມຕໍ່ Google Drive ບໍ່ສຳເລັດ');
  }
  return {
    folderName: data.folderName || params.rootFolder,
    folderUrl: data.folderUrl || '',
  };
}

export interface GDriveUploadResult {
  fileId: string;
  fileName: string;
  fileUrl: string;
  folderUrl: string;
  folderPath: string;
}

export async function uploadBillImageToGDrive(params: {
  webhookUrl: string;
  secret: string;
  rootFolder: string;
  billNo: string;
  billDate: string;
  customerName: string;
  paymentStatus: PaymentStatus;
  pngBlob: Blob;
}): Promise<GDriveUploadResult> {
  const url = params.webhookUrl.trim();
  if (!url) throw new Error('ຍັງບໍ່ໄດ້ຕັ້ງຄ່າລິ້ງ Google Drive ໃນໜ້າຕັ້ງຄ່າ');

  const imageBase64 = await blobToBase64(params.pngBlob);
  const fileName = buildBillDriveFileName(
    params.billNo,
    params.customerName,
    params.paymentStatus
  );

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'upload_bill',
      secret: params.secret.trim(),
      rootFolder: params.rootFolder.trim() || 'ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ - ບິນ',
      billNo: params.billNo,
      billDate: params.billDate,
      fileName,
      mimeType: params.pngBlob.type || 'image/jpeg',
      imageBase64,
    }),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    fileId?: string;
    fileName?: string;
    fileUrl?: string;
    folderUrl?: string;
    folderPath?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'ອັບໂຫຼດຮູບຂຶ້ນ Google Drive ບໍ່ສຳເລັດ');
  }
  return {
    fileId: data.fileId || '',
    fileName: data.fileName || fileName,
    fileUrl: data.fileUrl || '',
    folderUrl: data.folderUrl || '',
    folderPath: data.folderPath || '',
  };
}

export async function deleteBillImageFromGDrive(params: {
  webhookUrl: string;
  secret: string;
  rootFolder: string;
  billNo: string;
  billDate: string;
}): Promise<{ deletedCount: number }> {
  const url = params.webhookUrl.trim();
  if (!url) return { deletedCount: 0 };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'delete_bill',
      secret: params.secret.trim(),
      rootFolder: params.rootFolder.trim() || 'ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ - ບິນ',
      billNo: params.billNo,
      billDate: params.billDate,
    }),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    deletedCount?: number;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'ລຶບຮູບໃນ Google Drive ບໍ່ສຳເລັດ');
  }
  return { deletedCount: Number(data.deletedCount || 0) };
}
