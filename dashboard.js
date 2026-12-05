import express from 'express';

const app = express();
const PORT = process.env.DASHBOARD_PORT || 3000;

app.use(express.json());

// Izinkan akses CORS agar bisa dihubungkan langsung dari bot-manager.html
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// Middleware autentikasi opsional jika UI_PASSWORD diatur di .env
app.use((req, res, next) => {
  const uiPass = process.env.UI_PASSWORD;
  if (uiPass && req.headers['authorization'] !== uiPass) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});

app.get('/status', (req, res) => {
  res.status(200).json({
    status: 'online',
    bot: 'LlamaBot',
    uptime: `${Math.floor(process.uptime())} detik`,
    timestamp: new Date().toISOString()
  });
});

app.post('/restart', (req, res) => {
  res.status(200).json({ status: 'restarting', message: 'Perintah restart diterima' });
  setTimeout(() => process.exit(0), 1000);
});

app.listen(PORT, () => {
  console.log(`Dashboard API berjalan di http://localhost:${PORT}`);
});
