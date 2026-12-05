// ============================================================
//  cmd-text.js - ubah teks menjadi stiker (memakai ffmpeg drawtext)
//  Syarat di Termux: pkg install ffmpeg
// ============================================================
import fs from 'fs'
import os from 'os'
import path from 'path'
import { execFile } from 'child_process'
import { CFG, send } from './lib.js'
import { command } from './registry.js'

const MAX_CHARS = 150
const BOX = 450 // area teks dalam kotak 512x512

// ---------- Mencari font ----------
const FONT_DIRS = ['/system/fonts', '/system/font', `${process.env.PREFIX || '/usr'}/share/fonts`]
const PREFERRED = ['Roboto-Bold.ttf', 'RobotoStatic-Bold.ttf', 'Roboto-Regular.ttf', 'RobotoStatic-Regular.ttf', 'NotoSans-Regular.ttf', 'DroidSans.ttf']

function findFont() {
  const custom = process.env.FONT_PATH
  if (custom && fs.existsSync(custom)) return custom
  for (const dir of FONT_DIRS) {
    if (!fs.existsSync(dir)) continue
    const files = fs.readdirSync(dir)
    const pick =
      PREFERRED.find(f => files.includes(f)) ||
      files.find(f => /\.(ttf|otf)$/i.test(f) && !/emoji|symbol|cjk|arab|hebrew|thai|deva|beng|tamil/i.test(f))
    if (pick) return path.join(dir, pick)
  }
  return null
}

// ---------- Tata letak teks ----------
function wrap(text, width) {
  const lines = []
  let line = ''
  for (let word of text.split(' ')) {
    while (word.length > width) {
      if (line) lines.push(line)
      line = ''
      lines.push(word.slice(0, width))
      word = word.slice(width)
    }
    if (!line) line = word
    else if ((line + ' ' + word).length <= width) line += ' ' + word
    else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

// Pilih ukuran huruf terbesar yang masih muat di kotak, tanpa memotong kata di tengah
function layout(text) {
  const longest = Math.max(...text.split(' ').map(w => w.length))
  for (let size = 150; size >= 28; size -= 4) {
    const perLine = Math.floor(BOX / (size * 0.7))
    if (perLine < longest) continue // kata terpanjang belum muat dalam satu baris
    const lines = wrap(text, perLine)
    if (lines.length * size * 1.25 <= BOX) return { size, lines }
  }
  // Kata sangat panjang: terpaksa dipotong
  return { size: 28, lines: wrap(text, Math.floor(BOX / (28 * 0.7))) }
}

const esc = p => p.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'")

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    execFile('ffmpeg', args, { timeout: 60000 }, (err, _out, stderr) => {
      if (!err) return resolve()
      const msg = String(stderr)
      if (err.code === 'ENOENT') return reject(new Error('ffmpeg belum terpasang. Jalankan di Termux: pkg install ffmpeg'))
      if (/No such filter.*drawtext/i.test(msg)) return reject(new Error('ffmpeg di HP ini tidak punya fitur teks (drawtext).'))
      reject(new Error('Gagal membuat stiker: ' + msg.trim().split('\n').slice(-2).join(' ')))
    })
  })
}

async function textToSticker(text) {
  const font = findFont()
  if (!font) throw new Error('Font tidak ditemukan. Isi FONT_PATH di .env dengan lokasi file .ttf')

  const { size, lines } = layout(text)
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const files = lines.map((_, i) => path.join(os.tmpdir(), `txt-${id}-${i}.txt`))
  const output = path.join(os.tmpdir(), `txt-${id}.webp`)
  lines.forEach((line, i) => fs.writeFileSync(files[i], line))
  try {
    // Satu drawtext per baris supaya setiap baris berada tepat di tengah
    // Posisi dihitung dari garis dasar huruf, jadi jarak antarbaris selalu rata
    const lineHeight = Math.round(size * 1.25)
    const firstBase = Math.round(256 - ((lines.length - 1) * lineHeight) / 2 + size * 0.36)
    const draw = files
      .map(
        (f, i) =>
          `drawtext=fontfile='${esc(font)}':textfile='${esc(f)}':expansion=none:fontsize=${size}:fontcolor=black` +
          `:x=(w-text_w)/2:y=${firstBase + i * lineHeight}-ascent`
      )
      .join(',')
    await runFfmpeg(['-y', '-f', 'lavfi', '-i', 'color=c=white:s=512x512:d=1', '-vf', draw, '-frames:v', '1', '-c:v', 'libwebp', '-q:v', '90', output])
    return fs.readFileSync(output)
  } finally {
    for (const f of files) fs.rmSync(f, { force: true })
    fs.rmSync(output, { force: true })
  }
}

command({
  name: 'stext', aliases: ['teks'], category: 'Tools', usage: '<teks>', desc: 'ubah teks jadi stiker',
  run: async ctx => {
    const text = (ctx.args || ctx.quoted || '').replace(/\s+/g, ' ').trim()
    if (!text) return ctx.reply(`Contoh: ${CFG.prefix}stext halo semuanya\n(atau reply sebuah pesan teks dengan ${CFG.prefix}stext)`)
    if (text.length > MAX_CHARS) return ctx.reply(`Teks terlalu panjang (maksimal ${MAX_CHARS} huruf).`)
    const webp = await textToSticker(text)
    return send(ctx.sock, ctx.chat, { sticker: webp }, { quoted: ctx.msg })
  },
})

// END cmd-text.js
