# ຄູ່ມື Build ໄຟລ໌ `.apk` & ນຳຂຶ້ນ Google Play Store (`.aab`)

ໂປຣເຈັກນີ້ຕັ້ງຄ່າ **Capacitor Android (`la.kongchan.bill`)**, ໄອຄອນແອັບ, ລະບົບແຊຣ໌ຮູບ Native Android (`WhatsApp / Messenger`), ໜ້າ Privacy Policy (`public/privacy.html`) ແລະ **GitHub Actions (`.github/workflows/build-android.yml`)** ໄວ້ຄົບແລ້ວ.

---

## ຂັ້ນຕອນທີ 1: ເອົາໂຄ້ດຂຶ້ນ GitHub ເພື່ອໃຫ້ Build ໄຟລ໌ `.apk` ອັດຕະໂນມັດ (ຟຣີ!)

1. ເປີດ https://github.com/new → ສ້າງ Repository ໃໝ່ຊື່ **`kongchan-bill`** (ເລືອກ **Private** ຫຼື **Public** ກໍໄດ້, **ບໍ່ຕ້ອງ** ຕິກ Add README) → ກົດ **Create repository**.
2. ເປີດ PowerShell ໃນໂຟນເດີໂປຣເຈັກແລ້ວຣັນ 2 ຄຳສັ່ງນີ້ *(ປ່ຽນ `YOUR_USERNAME` ເປັນຊື່ GitHub ຂອງເຈົ້າ)*:
   ```powershell
   cd "C:\Users\Ausu\.gemini\antigravity\scratch\lao-construction-bill"
   git remote add origin https://github.com/YOUR_USERNAME/kongchan-bill.git
   git push -u origin main
   ```
3. ເປີດແຖບ **Actions** ໃນ GitHub Repository ຂອງເຈົ້າ → ລໍຖ້າປະມານ 3–4 ນາທີ → ກົດເຂົ້າ Workflow **`Build Android APK & Play Store AAB`** → ດ້ານລຸ່ມຈະເຫັນ **`kongchan-bill-debug-apk`** ໃຫ້ກົດດາວໂຫຼດໄຟລ໌ **`app-debug.apk`** ໄປຕິດຕັ້ງໃນມືຖື Android ໄດ້ທັນທີ!

---

## ຂັ້ນຕອນທີ 2: Build ໄຟລ໌ `.aab` ທີ່ລົງລາຍເຊັນແລ້ວ ສຳລັບ Google Play Store

Google Play Store ບັງຄັບໃຫ້ອັບໂຫຼດໄຟລ໌ **`.aab`** ທີ່ເຊັນດ້ວຍ Keystore ຂອງເຈົ້າເອງ (ເກັບໄຟລ໌ Keystore ໄວ້ໃຫ້ດີ ຫ້າມເຮັດເສຍ!):

1. **ສ້າງ Keystore 1 ເທື່ອ** (ໃນ GitHub Codespaces ຫຼື ເຄື່ອງທີ່ມີ `keytool`):
   ```bash
   keytool -genkeypair -v -keystore release.keystore -alias kongchan -keyalg RSA -keysize 2048 -validity 10000
   base64 -w 0 release.keystore > keystore.base64.txt
   ```
2. ໄປທີ່ GitHub Repo → **Settings → Secrets and variables → Actions → New repository secret** ແລ້ວເພີ່ມ 4 ຄ່ານີ້:
   - `ANDROID_KEYSTORE_BASE64` = ຂໍ້ຄວາມທັງໝົດຈາກ `keystore.base64.txt`
   - `ANDROID_KEYSTORE_PASSWORD` = ລະຫັດ Keystore ທີ່ຕັ້ງໄວ້
   - `ANDROID_KEY_ALIAS` = `kongchan`
   - `ANDROID_KEY_PASSWORD` = ລະຫັດ Key ທີ່ຕັ້ງໄວ້
3. ໄປແຖບ **Actions** → ກົດ **Run workflow** → ຈະໄດ້ **`kongchan-bill-playstore-release`** ເຊິ່ງມີທັງ **`app-release.aab`** (ອັບໂຫຼດຂຶ້ນ Google Play Console) ແລະ **`app-release.apk`**!

---

## ຂັ້ນຕອນທີ 3: ອັບໂຫຼດຂຶ້ນ Google Play Console

1. ສະໝັກບັນຊີ https://play.google.com/console (ຄ່າທຳນຽມຄັ້ງດຽວ \$25).
2. ກົດ **Create app** → ຊື່ແອັບ **`ກອງຈັນ ອອກບິນ`** → ພາສາຫຼັກ **Lao / English** → ປະເພດ **App / Free**.
3. ໃສ່ລິ້ງ Privacy Policy: **`https://kongchan-bill.pages.dev/privacy.html`** *(ຢ່າລືມລາກໂຟນເດີ `dist` ໃໝ່ອັບໂຫຼດຂຶ້ນ Cloudflare Pages ອີກ 1 ເທື່ອ ເພື່ອໃຫ້ໜ້າ `/privacy.html` ອອນລາຍ)*
4. ອັບໂຫຼດໄຟລ໌ **`app-release.aab`** ໃນ **Testing → Closed testing** (ຫຼື Production) → ໃສ່ຮູບໄອຄອນ `public/icon-512.png` ແລະ ຮູບໜ້າຈໍແອັບ → ກົດສົ່ງກວດ!
