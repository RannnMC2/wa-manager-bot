// Jalankan dari folder wa-bot:  node hub/patch.mjs
// Menyisipkan Chat Hub ke bot.js dan index.js. File asli disimpan sebagai *.bak-hub
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'

function patch(file, edit) {
  if (!fs.existsSync(file)) {
    console.log(`✖ ${file} tidak ditemukan. Jalankan skrip ini dari folder wa-bot.`)
    return false
  }
  const src = fs.readFileSync(file, 'utf8')
  if (src.includes('hub/index.js')) {
    console.log(`• ${file} sudah terpasang, dilewati.`)
    return true
  }
  const out = edit(src)
  if (!out) {
    console.log(`✖ ${file}: titik penyisipan tidak ditemukan. Pasang manual (lihat hub/README.md).`)
    return false
  }
  fs.writeFileSync(file + '.bak-hub', src)
  fs.writeFileSync(file, out)
  const check = spawnSync(process.execPath, ['--check', file])
  if (check.status !== 0) {
    fs.writeFileSync(file, src)
    console.log(`✖ ${file}: hasil edit tidak valid, dikembalikan seperti semula.`)
    console.log(String(check.stderr))
    return false
  }
  console.log(`✔ ${file} diperbarui (cadangan: ${file}.bak-hub)`)
  return true
}

// bot.js: sisipkan attachHubSock(sock) tepat sebelum sock.ev.on('connection.update', ...)
const okBot = patch('bot.js', (src) => {
  const lines = src.split('\n')
  const i = lines.findIndex((l) => /sock\.ev\.on\(\s*['"]connection\.update['"]/.test(l))
  if (i < 0) return null
  const indent = lines[i].match(/^\s*/)[0]
  lines.splice(i, 0, `${indent}if (isMain) attachHubSock(sock) // Chat Hub`)
  return "import { attachHubSock } from './hub/index.js'\n" + lines.join('\n')
})

// index.js: jalankan startHub() setelah restoreSubBots()
const okIndex = patch('index.js', (src) => {
  const lines = src.split('\n')
  let i = lines.findIndex((l) => /^\s*restoreSubBots\(\)/.test(l))
  if (i < 0) i = lines.length - 1
  lines.splice(i + 1, 0, 'startHub() // Chat Hub')
  return "import { startHub } from './hub/index.js'\n" + lines.join('\n')
})

console.log(okBot && okIndex
  ? '\nSelesai. Jalankan ulang bot dengan: npm start'
  : '\nAda yang belum berhasil. Baca pesan di atas, atau kirim fotonya ke Claude.')
