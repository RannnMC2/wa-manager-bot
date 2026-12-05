const express = require('express');
const app = express();
// Middleware untuk memproses data berformat JSON dari Netlify
app.use(express.json());
// Endpoint untuk menerima webhook
app.post('/webhook', (req, res) => {
const configData = req.body;
console.log('Konfigurasi baru diterima dari Netlify:', configData);
// Di sini kamu bisa menambahkan logika untuk memperbarui pengaturan bot
// atau menyimpan data tersebut sesuai kebutuhanmu.
// Kirim respons kembali bahwa data berhasil diterima
res.status(200).json({
success: true,
message: 'Webhook berhasil diterima oleh server Railway!',
data: configData
});
});
// Menjalankan server menggunakan port dari Railway (process.env.PORT) atau port 3000
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
console.log(Server bot dan webhook aktif di port ${PORT});
});