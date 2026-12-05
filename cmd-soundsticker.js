// ============================================================
//  cmd-soundsticker.js - pendekatan "stiker bersuara" dari bot
//    stikersuara : video -> stiker animasi + suara videonya (pesan suara)
//    tovn        : audio / video -> pesan suara (voice note)
//  CATATAN: ini BUKAN format "sound sticker" asli WhatsApp. Format baru itu
//  belum bisa dikirim lewat Baileys, jadi bot mengirim dua pesan berurutan.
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

const SCALE = 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba'

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    execFile('ffmpeg', args, { timeout: 120000 }, (err, _out, stderr) => {
      if (!err) return resolve()
      if (err.code === 'ENOENT') return reject(new Error('ffmpeg belum terpasang. Jalankan di Termux: pkg install ffmpeg'))
      const e = new Error('Gagal mengonversi: ' + String(stderr).trim().split('\n').slice(-2).join(' '))
      e.noAudio = /does not contain any stream|matches no streams/i.test(String(stderr))
      reject(e)
    })
  })
}

// kind: "sticker" (stiker animasi) atau "voice" (pesan suara opus)
async function convert(buffer, kind, maxSeconds) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const input = path.join(os.tmpdir(), `snd-${id}.bin`)
  const output = path.join(os.tmpdir(), `snd-${id}.${kind === 'sticker' ? 'webp' : 'ogg'}`)
  fs.writeFileSync(input, buffer)
  try {
    const args =
      kind === 'sticker'
        ? ['-y', '-i', input, '-t', String(maxSeconds), '-vf', `fps=10,${SCALE}`, '-loop', '0', '-an', '-c:v', 'libwebp', '-q:v', '30', output]
        : ['-y', '-i', input, '-t', String(maxSeconds), '-vn', '-c:a', 'libopus', '-b:a', '32k', '-ac', '1', output]
    await runFfmpeg(args)
    return fs.readFileSync(output)
  } finally {
    fs.rmSync(input, { force: true })
    fs.rmSync(output, { force: true })
  }
}

// Cari media di pesan itu sendiri atau di pesan yang di-reply
function findMedia(ctx, types) {
  const m = unwrap(ctx.msg.message)
  const info = m?.extendedTextMessage?.contextInfo || m?.audioMessage?.contextInfo || m?.videoMessage?.contextInfo
  const quoted = unwrap(info?.quotedMessage)
  if (types.some(t => m?.[t])) return { key: ctx.msg.key, message: m }
  if (types.some(t => quoted?.[t])) {
    return { key: { remoteJid: ctx.chat, id: info.stanzaId, participant: info.participant }, message: quoted }
  }
  return null
}

const download = (target, ctx) =>
  downloadMediaMessage(target, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: ctx.sock.updateMediaMessage })

const sendVoice = (ctx, audio) =>
  send(ctx.sock, ctx.chat, { audio, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: ctx.msg })

command({
  name: 'stikersuara', aliases: ['ssuara', 'soundsticker'], category: 'Tools', usage: '(reply video)', desc: 'stiker animasi + suara dari video',
  run: async ctx => {
    const target = findMedia(ctx, ['videoMessage'])
    if (!target) return ctx.reply(`Kirim atau reply video pendek (maksimal 10 detik) dengan *${CFG.prefix}stikersuara*`)
    if ((target.message.videoMessage.seconds ?? 0) > 10) return ctx.reply('Video maksimal 10 detik.')

    await ctx.reply('⏳ Membuat stiker dan suaranya...')
    const buffer = await download(target, ctx)
    await send(ctx.sock, ctx.chat, { sticker: await convert(buffer, 'sticker', 6) }, { quoted: ctx.msg })

    try {
      await sendVoice(ctx, await convert(buffer, 'voice', 10))
      return ctx.reply('_Ini stiker + pesan suara (dua pesan), bukan stiker bersuara asli WhatsApp._')
    } catch (e) {
      if (e.noAudio) return ctx.reply('ℹ️ Video ini tidak punya suara, jadi hanya stikernya yang dikirim.')
      throw e
    }
  },
})

command({
  name: 'tovn', aliases: ['toptt'], category: 'Tools', usage: '(reply audio/video)', desc: 'ubah audio/video jadi pesan suara',
  run: async ctx => {
    const target = findMedia(ctx, ['audioMessage', 'videoMessage'])
    if (!target) return ctx.reply(`Kirim atau reply audio / video dengan *${CFG.prefix}tovn*`)
    const media = target.message.audioMessage || target.message.videoMessage
    if ((media.seconds ?? 0) > 300) return ctx.reply('Durasi maksimal 5 menit.')

    await ctx.reply('⏳ Mengubah jadi pesan suara...')
    try {
      return await sendVoice(ctx, await convert(await download(target, ctx), 'voice', 300))
    } catch (e) {
      if (e.noAudio) return ctx.reply('ℹ️ Media ini tidak punya suara.')
      throw e
    }
  },
})

// END cmd-soundsticker.js
