import { startHub } from './hub/index.js'
// =========================================================================
// index.js — titik masuk: menyalakan bot utama dan sub-bot
// File lain: bot.js (koneksi + penanganan pesan), subbot.js (jadibot),
// lib.js, ai.js, registry.js, dan file perintah (cmd-*.js, dll)
// =========================================================================
import { CFG } from './lib.js'
import { createBot } from './bot.js'
import { restoreSubBots } from './subbot.js'

if (!CFG.botNumber) {
  console.error('BOT_NUMBER belum diisi di .env (format 62xxxxxxxxxx, tanpa + atau spasi).')
  process.exit(1)
}

process.on('unhandledRejection', e => console.error('Unhandled rejection:', e))

await createBot({
  number: CFG.botNumber,
  sessionDir: CFG.sessionDir,
  isMain: true,
  onCode: code => {
    console.log(`\n🔑 KODE PAIRING: ${code}`)
    console.log('WhatsApp > Perangkat tertaut > Tautkan perangkat > Tautkan dengan nomor telepon\n')
  }
})

restoreSubBots() // jalankan lagi sub-bot yang tersimpan
startHub() // Chat Hub (berjalan di http://localhost:3002)

// END index.js
