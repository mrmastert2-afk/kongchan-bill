/**
 * Google Apps Script — ຮັບຮູບໃບບິນ PNG ຈາກເວັບ "ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ"
 * ແລ້ວບັນທຶກລົງ Google Drive ຕາມໂຄງສ້າງ:
 *   ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ - ບິນ / YYYY-MM / YYYY-MM-DD / B-202612-001_ຊື່ລູກຄ້າ_ສະຖານະ.png
 *
 * ວິທີຕິດຕັ້ງ (1 ນາທີ):
 * 1. ເປີດ https://script.google.com/ (ດ້ວຍບັນຊີ mr.mastert2@gmail.com) → ກົດ "New project"
 * 2. ລຶບໂຄ້ດເກົ່າອອກແລ້ວວາງໂຄ້ດນີ້ທັງໝົດໃສ່ → ກົດ Save
 * 3. ກົດ "Deploy" (ມຸມຂວາເທິງ) → "New deployment" → ເລືອກປະເພດ "Web app"
 *    - Execute as: Me (mr.mastert2@gmail.com)
 *    - Who has access: Anyone
 * 4. ກົດ "Deploy" → ກົດອະນຸຍາດ Google Drive → ກ໋ອບ "Web app URL" ມາວາງໃນໜ້າ "ຕັ້ງຄ່າ" ຂອງເວັບ!
 */

var SECRET_KEY = 'kongchan-drive-2026';

function getOrCreateSubfolder(parent, name) {
  var cleanName = String(name || '').trim() || 'Unknown';
  var iter = parent.getFoldersByName(cleanName);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parent.createFolder(cleanName);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({ ok: true, service: 'kongchan-bill-gdrive-bridge' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Missing request body' });
    }

    var payload = JSON.parse(e.postData.contents);
    if (SECRET_KEY && payload.secret !== SECRET_KEY) {
      return jsonResponse({ ok: false, error: 'ລະຫັດລັບ (Secret Key) ບໍ່ຕົງກັນ' });
    }

    var rootName = String(payload.rootFolder || 'ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ - ບິນ').trim();
    var rootFolder = getOrCreateSubfolder(DriveApp.getRootFolder(), rootName);

    // ທົດສອບການເຊື່ອມຕໍ່
    if (payload.action === 'ping') {
      return jsonResponse({
        ok: true,
        folderName: rootFolder.getName(),
        folderUrl: rootFolder.getUrl(),
      });
    }

    // ອັບໂຫຼດຮູບໃບບິນ PNG ລົງໂຟເດີ YYYY-MM / YYYY-MM-DD
    if (payload.action === 'upload_bill') {
      var billDate = String(payload.billDate || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(billDate)) {
        billDate = Utilities.formatDate(new Date(), 'Asia/Vientiane', 'yyyy-MM-dd');
      }
      var yearMonth = billDate.slice(0, 7); // e.g. 2026-12

      var monthFolder = getOrCreateSubfolder(rootFolder, yearMonth);
      var dayFolder = getOrCreateSubfolder(monthFolder, billDate);

      var billNo = String(payload.billNo || 'BILL').trim();
      var fileName = String(payload.fileName || (billNo + '.jpg')).trim();
      var mimeType = String(payload.mimeType || 'image/jpeg').trim();
      var base64Data = String(payload.imageBase64 || '');
      if (!base64Data) {
        return jsonResponse({ ok: false, error: 'Missing imageBase64' });
      }

      // ຖ້າມີຮູບບິນເລກດຽວກັນຢູ່ແລ້ວ (ເຊັ່ນ ອັບເດດຈາກ ຍັງບໍ່ຈ່າຍ -> ຈ່າຍແລ້ວ) ໃຫ້ລຶບສະບັບເກົ່າລົງຖັງຂີ້ເຫຍື້ອກ່ອນ
      var existing = dayFolder.getFiles();
      var prefix = billNo + '_';
      while (existing.hasNext()) {
        var f = existing.next();
        var n = f.getName();
        if (n === fileName || n === billNo + '.png' || n === billNo + '.jpg' || n.indexOf(prefix) === 0) {
          f.setTrashed(true);
        }
      }

      var bytes = Utilities.base64Decode(base64Data);
      var blob = Utilities.newBlob(bytes, mimeType, fileName);
      var created = dayFolder.createFile(blob);

      return jsonResponse({
        ok: true,
        fileId: created.getId(),
        fileName: created.getName(),
        fileUrl: created.getUrl(),
        folderUrl: dayFolder.getUrl(),
        folderPath: rootName + '/' + yearMonth + '/' + billDate,
      });
    }

    // ລຶບຮູບໃບບິນໃນ Google Drive (ຍ້າຍລົງຖັງຂີ້ເຫຍື້ອ) ເມື່ອລຶບບິນໃນເວັບ
    if (payload.action === 'delete_bill') {
      var delDate = String(payload.billDate || '').slice(0, 10);
      var delBillNo = String(payload.billNo || '').trim();
      if (!delBillNo) {
        return jsonResponse({ ok: false, error: 'Missing billNo' });
      }
      var deletedCount = 0;
      if (/^\d{4}-\d{2}-\d{2}$/.test(delDate)) {
        var delYearMonth = delDate.slice(0, 7);
        var mIter = rootFolder.getFoldersByName(delYearMonth);
        if (mIter.hasNext()) {
          var mFolder = mIter.next();
          var dIter = mFolder.getFoldersByName(delDate);
          if (dIter.hasNext()) {
            var dFolder = dIter.next();
            var files = dFolder.getFiles();
            var delPrefix = delBillNo + '_';
            var exactPng = delBillNo + '.png';
            var exactJpg = delBillNo + '.jpg';
            while (files.hasNext()) {
              var file = files.next();
              var fname = file.getName();
              if (fname === exactPng || fname === exactJpg || fname.indexOf(delPrefix) === 0) {
                file.setTrashed(true);
                deletedCount++;
              }
            }
          }
        }
      }
      return jsonResponse({
        ok: true,
        deletedCount: deletedCount,
      });
    }

    return jsonResponse({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
