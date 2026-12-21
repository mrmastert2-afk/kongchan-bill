export async function compressQrImage(file: File, maxSize = 500): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ອ່ານໄຟລ໌ຮູບບໍ່ສຳເລັດ'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ຮູບພາບບໍ່ຖືກຕ້ອງ ກະລຸນາເລືອກໄຟລ໌ JPG ຫຼື PNG'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ບໍ່ສາມາດບີບອັດຮູບໄດ້'));
          return;
        }
        // White background preserves QR contrast even if transparent PNG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png', 0.92));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
