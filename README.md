# Paket Bot Web Manager & Konfigurasi

Isi paket file:
1. `bot-manager.html` — Aplikasi Web Manager antarmuka visual (tanpa mode simulasi, langsung terhubung ke API bot).
2. `index.js` — File utama bot yang bersih (menjalankan bot utama, sub-bot, dan Chat Hub bawaan di port 3002).
3. `dashboard.js` — File server API Express opsional (port 3000) yang sudah dilengkapi dukungan CORS dan endpoint `/status`.

## Cara Pakai Cepat
1. Pastikan bot di Termux berjalan normal dengan perintah:
   ```bash
   npm start
   ```
2. Buka file `bot-manager.html` langsung di browser HP/PC kamu.
3. Masukkan URL server bot (misalnya `http://localhost:3002` untuk Chat Hub bawaan, atau `http://localhost:3000` jika menggunakan `dashboard.js`), lalu klik **Sambungkan**.
# wa-manager-bot
