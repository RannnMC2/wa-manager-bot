// ============================================================
//  cmd-music.js - musik
//    musik + putar : cari dan kirim lagu BEBAS LISENSI dari Jamendo (Creative Commons)
//    rekomendasi   : AI merekomendasikan lagu (hanya teks)
//    tomp3         : ubah audio / voice note / video milikmu menjadi mp3
//  Syarat di Termux: pkg install ffmpeg
//  Butuh JAMENDO_CLIENT_ID di .env (gratis di devportal.jamendo.com)
// ============================================================
import fs from 'fs'
import os from 'os'
import path from 'path'
import { execFile } from 'child_process'
import pino from 'pino'
import { downloadMediaMessage } from '@whiskeysockets/baileys'
import { CFG, unwrap, send } from './lib.js'
import { command } from './registry.js'
import { aiReply } from './ai.js'

const MAX_BYTES = 15 * 1024 * 1024 // batas aman ukuran audio WhatsApp
const mmss = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

// ---------- Jamendo ----------
const results = new Map() // "chat:pengirim" -> { list, time }

async function searchJamendo(query) {
  const clientId = process.env.JAMENDO_CLIENT_ID
  if (!clientId) throw new Error('JAMENDO_CLIENT_ID belum diisi di .env (daftar gratis di devportal.jamendo.com)')
  for (const field of ['search', 'namesearch']) {
    const url = `https://api.jamendo.com/v3.0/tracks/?client_id=${clientId}&format=json&limit=15&${field}=${encodeURIComponent(query)}`
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.headers?.status === 'failed') throw new Error('Pencarian musik gagal: ' + (data.headers?.error_message || res.status))
    const list = (data.results || []).filter(t => t.audiodownload_allowed && t.audiodownload).slice(0, 5)
    if (list.length) return list
  }
  return []
}

command({
  name: 'musik', aliases: ['carilagu'], category: 'Tools', usage: '<judul/artis>', desc: 'cari lagu bebas lisensi',
  run: async ctx => {
    const p = CFG.prefix
    if (!ctx.args) return ctx.reply(`Contoh: ${p}musik chill piano`)
    const list = await searchJamendo(ctx.args)
    if (!list.length) return ctx.reply('Tidak ada lagu bebas lisensi yang cocok. Coba kata kunci lain (misalnya genre: rock, piano, lofi).')
    results.set(`${ctx.chat}:${ctx.sender}`, { list, time: Date.now() })
    const lines = list.map((t, i) => `${i + 1}. *${t.name}* - ${t.artist_name} (${mmss(Number(t.duration) || 0)})`)
    return ctx.reply(
      `🎵 *Hasil pencarian*\n${lines.join('\n')}\n\nKetik *${p}putar <nomor>* untuk mengirim lagunya.\n` +
        `_Lagu dari Jamendo, berlisensi Creative Commons. Bukan lagu populer komersial._`
    )
  },
})

command({
  name: 'putar', category: 'Tools', usage: '<nomor>', desc: 'kirim lagu hasil pencarian sebagai mp3',
  run: async ctx => {
    const p = CFG.prefix
    const saved = results.get(`${ctx.chat}:${ctx.sender}`)
    if (!saved || Date.now() - saved.time > 10 * 60 * 1000) return ctx.reply(`Cari lagu dulu dengan *${p}musik <judul>*`)
    const track = saved.list[parseInt(ctx.args) - 1]
    if (!track) return ctx.reply(`Pilih nomor 1 sampai ${saved.list.length}.`)

    await ctx.reply(`⏳ Mengambil "${track.name}"...`)
    const res = await fetch(track.audiodownload, { signal: AbortSignal.timeout(120000) })
    if (!res.ok) throw new Error(`Gagal mengunduh lagu (${res.status})`)
    const audio = Buffer.from(await res.arrayBuffer())
    if (audio.length > MAX_BYTES) return ctx.reply(`File terlalu besar untuk WhatsApp. Dengarkan di sini: ${track.shareurl}`)

    await send(ctx.sock, ctx.chat, { audio, mimetype: 'audio/mpeg', fileName: `${track.artist_name} - ${track.name}.mp3` }, { quoted: ctx.msg })
    return ctx.reply(`🎵 *${track.name}* - ${track.artist_name}\nSumber: Jamendo\nLisensi: ${track.license_ccurl || '-'}\n${track.shareurl || ''}`)
  },
})

// ---------- Rekomendasi dari AI (teks saja) ----------
command({
  name: 'rekomendasi', aliases: ['rekomlagu'], category: 'AI', usage: '<suasana/genre>', desc: 'AI merekomendasikan lagu',
  run: ctx => {
    if (!ctx.args) return ctx.reply(`Contoh: ${CFG.prefix}rekomendasi lagu santai untuk belajar`)
    return aiReply(ctx, {
      prompt: `Rekomendasikan 5 lagu untuk: ${ctx.args}. Format: nomor, judul - artis, lalu satu kalimat alasan.`,
      system:
        'Kamu pemandu musik. Sebut hanya lagu nyata yang kamu yakini ada; kalau tidak yakin, katakan terus terang. ' +
        'Jangan menulis lirik. Jawab dalam bahasa Indonesia.',
    })
  },
})

// ---------- Ubah audio/video menjadi mp3 ----------
function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    execFile('ffmpeg', args, { timeout: 180000 }, (err, _out, stderr) => {
      if (!err) return resolve()
      const msg = String(stderr)
      if (err.code === 'ENOENT') return reject(new Error('ffmpeg belum terpasang. Jalankan di Termux: pkg install ffmpeg'))
      if (/Unknown encoder.*mp3/i.test(msg)) return reject(new Error('ffmpeg di HP ini belum mendukung mp3.'))
      reject(new Error('Gagal mengonversi: ' + msg.trim().split('\n').slice(-2).join(' ')))
    })
  })
}

async function toMp3(buffer) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const input = path.join(os.tmpdir(), `mp3-${id}.bin`)
  const output = path.join(os.tmpdir(), `mp3-${id}.mp3`)
  fs.writeFileSync(input, buffer)
  try {
    await runFfmpeg(['-y', '-i', input, '-vn', '-c:a', 'libmp3lame', '-q:a', '4', output])
    return fs.readFileSync(output)
  } finally {
    fs.rmSync(input, { force: true })
    fs.rmSync(output, { force: true })
  }
}

command({
  name: 'tomp3', aliases: ['mp3'], category: 'Tools', usage: '(reply audio/video)', desc: 'ubah audio/video jadi mp3',
  run: async ctx => {
    const m = unwrap(ctx.msg.message)
    const info = m?.extendedTextMessage?.contextInfo || m?.audioMessage?.contextInfo || m?.videoMessage?.contextInfo
    const quoted = unwrap(info?.quotedMessage)

    let target = null
    if (m?.audioMessage || m?.videoMessage) {
      target = { key: ctx.msg.key, message: m }
    } else if (quoted?.audioMessage || quoted?.videoMessage) {
      target = { key: { remoteJid: ctx.chat, id: info.stanzaId, participant: info.participant }, message: quoted }
    }
    if (!target) return ctx.reply(`Kirim atau reply audio / voice note / video dengan *${CFG.prefix}tomp3*`)

    const media = target.message.audioMessage || target.message.videoMessage
    if ((media.seconds ?? 0) > 900) return ctx.reply('Durasi maksimal 15 menit.')

    await ctx.reply('⏳ Mengonversi ke mp3...')
    const buffer = await downloadMediaMessage(target, 'buffer', {}, {
      logger: pino({ level: 'silent' }),
      reuploadRequest: ctx.sock.updateMediaMessage,
    })
    const mp3 = await toMp3(buffer)
    if (mp3.length > MAX_BYTES) return ctx.reply('Hasil konversi terlalu besar untuk dikirim lewat WhatsApp.')
    return send(ctx.sock, ctx.chat, { audio: mp3, mimetype: 'audio/mpeg', fileName: 'audio.mp3' }, { quoted: ctx.msg })
  },
})

// END cmd-music.js

