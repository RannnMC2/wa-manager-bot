# Chat Hub untuk wa-bot

Aplikasi web untuk membaca dan membalas chat **WhatsApp** (lewat bot utama, tanpa login ulang) dan **Discord**, berjalan di dalam program bot yang sama. Semua penyambungan dilakukan dari web, tanpa mengedit `.env`.

## Pasang pertama kali

Di Termux, satu per satu:

```
cd ~/wa-bot
unzip -o ~/storage/downloads/hub-untuk-wa-bot.zip
npm install express ws discord.js
node hub/patch.mjs
npm start
```

`patch.mjs` hanya perlu dijalankan sekali. Ia menyisipkan dua baris ke `bot.js` dan `index.js`, dan menyimpan file asli sebagai `*.bak-hub`.

## Memperbarui dari versi lama

Cukup timpa isi folder `hub`, lalu jalankan ulang bot:

```
cd ~/wa-bot
unzip -o ~/storage/downloads/hub-untuk-wa-bot.zip
npm start
```

## Dipakai dari web

1. Buka `http://localhost:3000` (atau port yang kamu atur lewat `HUB_PORT`) di browser HP yang menjalankan bot.
2. Pertama kali, buat kata sandi di layar yang muncul. Pembuatan kata sandi pertama hanya bisa dari perangkat yang menjalankan bot.
3. Buka menu **Koneksi**:
   - **WhatsApp** otomatis tersambung lewat bot utama. Tidak ada QR.
   - **Discord**: tempel token bot lalu tekan Hubungkan. Panduan membuat token ada di kartu yang sama, termasuk tombol **Undang bot ke server**.
4. Buka menu **Chat** untuk membaca dan membalas.

Menu **Atur** berisi pengaturan kata sandi, suara, mode hemat (mengurangi animasi dan blur), notifikasi, dan penghapusan riwayat.

## Catatan

- Token Discord dan kata sandi (disimpan dalam bentuk hash) tersimpan di `hub/data/settings.json` dengan izin hanya untuk pemilik. Token tidak pernah dikirim balik ke browser.
- Isi `UI_PASSWORD` di `.env` bila ingin kata sandi awal dari file. Kata sandi yang dibuat di web akan menggantikannya.
- `HUB_PORT` di `.env` mengubah port (bawaan 3000). `HUB_ENABLED=false` mematikan Chat Hub.
- Chat WhatsApp muncul saat ada pesan masuk atau keluar, ditambah semua grup yang diikuti bot. Balasan bot sendiri juga tampil.
- Pesan yang diketik dari Chat Hub dikirim sebagai akun bot, sehingga bot melihatnya sebagai pesan dari akunnya sendiri. Perintah bot (misalnya `.menu`) yang diketik dari sini bisa ikut dijalankan.
- Hanya **bot utama** yang tersambung. Sub-bot (jadibot) tidak ikut.
- Akses dari perangkat lain: buka `http://IP-HP:PORT` setelah kata sandi dibuat. Notifikasi browser hanya bekerja di `localhost` atau lewat HTTPS. Jangan membuka port ke internet tanpa HTTPS.
- Discord memakai **bot resmi**. Jangan memakai token akun pribadi (melanggar aturan Discord).

## Melepas Chat Hub

```
cp bot.js.bak-hub bot.js
cp index.js.bak-hub index.js
```

Atau isi `HUB_ENABLED=false` di `.env`.

## Pasang manual (jika patch.mjs gagal)

Di `index.js`, tambahkan di bagian import lalu panggil setelah `restoreSubBots()`:

```js
import { startHub } from './hub/index.js'
// ...
startHub()
```

Di `bot.js`, tambahkan import dan satu baris tepat sebelum `sock.ev.on('connection.update', ...)`:

```js
import { attachHubSock } from './hub/index.js'
// ...
if (isMain) attachHubSock(sock)
```
