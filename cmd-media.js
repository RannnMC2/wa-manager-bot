// ============================================================
//  cmd-media.js - pembuat stiker (memakai ffmpeg, tanpa sharp)
//  Syarat di Termux: pkg install ffmpeg
// ============================================================
import fs from 'fs'
import os from 'os'
import path from 'path'
import { execFile } from 'child_process'
import pino from 'pino'
import { downloadMediaMessage } from '@whiskeysockets/baileys'
import { CFG, unwrap, send } from './lib.js'
import { command } from './registry.js'

// Ubah ke kotak 512x512, bagian kosong dibuat transparan
const SCALE = 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba'

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    execFile('ffmpeg', args, { timeout: 60000 }, (err, _out, stderr) => {
      if (!err) return resolve()
      if (err.code === 'ENOENT') return reject(new Error('ffmpeg belum terpasang. Jalankan di Termux: pkg install ffmpeg'))
      reject(new Error('Gagal mengonversi: ' + String(stderr).trim().split('\n').slice(-2).join(' ')))
    })
  })
}

async function toSticker(buffer, isVideo) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const input = path.join(os.tmpdir(), `stk-${id}.${isVideo ? 'mp4' : 'img'}`)
  const output = path.join(os.tmpdir(), `stk-${id}.webp`)
  fs.writeFileSync(input, buffer)
  try {
    const args = isVideo
      ? ['-y', '-i', input, '-t', '6', '-vf', `fps=10,${SCALE}`, '-loop', '0', '-an', '-c:v', 'libwebp', '-q:v', '30', output]
      : ['-y', '-i', input, '-frames:v', '1', '-vf', SCALE, '-c:v', 'libwebp', '-q:v', '75', output]
    await runFfmpeg(args)
    return fs.readFileSync(output)
  } finally {
    fs.rmSync(input, { force: true })
    fs.rmSync(output, { force: true })
  }
}

command({
  name: 'sticker', aliases: ['s', 'stiker'], category: 'Tools', usage: '(kirim/reply gambar)', desc: 'buat stiker',
  run: async ctx => {
    const m = unwrap(ctx.msg.message)
    const info = m?.extendedTextMessage?.contextInfo || m?.imageMessage?.contextInfo || m?.videoMessage?.contextInfo
    const quoted = unwrap(info?.quotedMessage)

    let target = null
    if (m?.imageMessage || m?.videoMessage) {
      target = { key: ctx.msg.key, message: m } // gambar/video dikirim bersama perintah
    } else if (quoted?.imageMessage || quoted?.videoMessage) {
      target = { key: { remoteJid: ctx.chat, id: info.stanzaId, participant: info.participant }, message: quoted }
    }
    if (!target) return ctx.reply(`Kirim atau reply gambar/video pendek dengan *${CFG.prefix}sticker*`)

    const isVideo = Boolean(target.message.videoMessage)
    if (isVideo && (target.message.videoMessage.seconds ?? 0) > 10) return ctx.reply('Video maksimal 10 detik.')

    await ctx.reply('⏳ Sedang membuat stiker...')
    const buffer = await downloadMediaMessage(target, 'buffer', {}, {
      logger: pino({ level: 'silent' }),
      reuploadRequest: ctx.sock.updateMediaMessage,
    })
    const webp = await toSticker(buffer, isVideo)
    return send(ctx.sock, ctx.chat, { sticker: webp }, { quoted: ctx.msg })
  },
})

// END cmd-media.js

