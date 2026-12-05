// ============================================================
//  subbot.js - "jadibot": pengguna VIP bisa menjalankan bot
//  dengan nomor WhatsApp mereka sendiri (login lewat kode pairing).
//  - Wajib membaca peringatan dan mengetik "setuju" dulu
//  - Setiap balasan sub-bot diberi tanda "Jadibot"
//  - Owner mendapat pemberitahuan saat jadibot aktif / berhenti
//  Sub-bot memakai perintah yang sama, tapi TIDAK mendapat hak owner.
// ============================================================
import fs from 'fs'
import { CFG, Users, db, saveDB, digits, sleep, send, formatUptime } from './lib.js'
import { command } from './registry.js'
import { bots, createBot, mainRef } from './bot.js'

const MAX_SUBBOTS = Number(process.env.MAX_SUBBOTS || 3)
const sessionDirOf = number => `./subbots/${number}`
const subs = () => (db.subbots ??= {})

// ---------- Pemberitahuan lewat bot utama ----------
function notify(number, text) {
  if (!mainRef.sock) return
  send(mainRef.sock, `${number}@s.whatsapp.net`, { text }).catch(() => {})
}

function notifyOwners(text) {
  const targets = new Set(CFG.owners.filter(n => n !== CFG.botNumber))
  for (const n of targets) notify(n, text)
}

function closeMessage(reason) {
  const p = CFG.prefix
  if (reason === 'logout') return `⚠️ Bot kamu berhenti karena perangkatnya dihapus dari WhatsApp. Ketik *${p}jadibot <nomor>* untuk memasangnya lagi.`
  if (reason === 'kode pairing kedaluwarsa') return `⌛ Kode pairing kedaluwarsa. Ketik *${p}jadibot <nomor>* untuk meminta kode baru.`
  if (reason === 'gagal meminta kode pairing') return `⚠️ Gagal meminta kode pairing. Coba lagi dengan *${p}jadibot <nomor>*.`
  return null // "dihentikan": pemiliknya sudah tahu
}

function hooks(number) {
  const owner = subs()[number]?.owner
  return {
    onOpen: () => notifyOwners(`🔔 *Jadibot aktif*\nNomor: ${number}\nPemilik: ${owner}`),
    onClosed: reason => {
      delete subs()[number]
      saveDB()
      notifyOwners(`🔕 *Jadibot berhenti*\nNomor: ${number}\nAlasan: ${reason}`)
      const text = closeMessage(reason)
      if (text && owner) notify(owner, text)
    },
  }
}

function warningText(number) {
  const p = CFG.prefix
  return (
    `⚠️ *PERINGATAN SEBELUM JADI BOT*\nNomor: ${number}\n\n` +
    `Baca dulu ya:\n` +
    `1. Akun WhatsApp nomor ini akan tertaut ke perangkat pemilik bot, seperti WhatsApp Web. ` +
    `Secara teknis pemilik bot bisa mengakses akun itu. Pastikan kamu percaya.\n` +
    `2. Ini bukan layanan resmi WhatsApp. Ada risiko nomor diblokir (banned). Pakai nomor cadangan kalau bisa.\n` +
    `3. Dilarang spam, broadcast massal, atau hal yang melanggar hukum. Pemilik bot bisa menghentikan bot-mu kapan saja.\n` +
    `4. Bot ikut berhenti kalau masa VIP-mu habis.\n` +
    `5. Setiap balasan dari bot-mu diberi tanda "🤖 Jadibot".\n` +
    `6. Kamu bisa berhenti kapan saja dengan *${p}stopbot* atau lewat WhatsApp > Perangkat tertaut.\n\n` +
    `Kalau kamu mengerti dan setuju, ketik:\n*${p}jadibot ${number} setuju*`
  )
}

// ---------- Perintah ----------
command({
  name: 'jadibot', category: 'VIP', vip: true, usage: '<nomor kamu>', desc: 'jalankan bot dengan nomor WhatsApp-mu',
  run: async ctx => {
    const p = CFG.prefix
    if (ctx.isGroup) return ctx.reply('⚠️ Pakai perintah ini di chat pribadi dengan bot, bukan di grup.')

    const number = digits(ctx.argsArr[0])
    const agreed = (ctx.argsArr[1] || '').toLowerCase() === 'setuju'
    if (!number) {
      return ctx.reply(
        `Contoh: ${p}jadibot 628123456789\n\nIsi dengan nomor WhatsApp-mu sendiri (format 62, tanpa + dan spasi). ` +
          `Kamu akan diberi peringatan dulu sebelum bot dibuat.`
      )
    }
    if (!ctx.owner && number !== ctx.sender) return ctx.reply('⛔ Nomor harus sama dengan nomor WhatsApp kamu sendiri.')
    if (number === CFG.botNumber) return ctx.reply('⛔ Nomor itu adalah nomor bot utama.')
    if (bots.has(number)) return ctx.reply(`Bot untuk nomor ini sudah berjalan. Ketik *${p}stopbot* untuk menghentikannya.`)
    if (!ctx.owner && Object.values(subs()).some(s => s.owner === ctx.sender)) {
      return ctx.reply(`Kamu sudah punya bot. Ketik *${p}stopbot* dulu kalau mau memasang ulang.`)
    }
    if (bots.size >= MAX_SUBBOTS) return ctx.reply(`⛔ Slot bot penuh (${bots.size}/${MAX_SUBBOTS}). Coba lagi nanti.`)

    if (!agreed) return ctx.reply(warningText(number)) // belum setuju: tampilkan peringatan saja

    fs.rmSync(sessionDirOf(number), { recursive: true, force: true }) // mulai dari sesi baru
    subs()[number] = { owner: ctx.sender, created: Date.now() }
    saveDB()
    await ctx.reply('⏳ Menyiapkan kode pairing...')

    try {
      await createBot({
        number,
        sessionDir: sessionDirOf(number),
        ...hooks(number),
        onCode: code =>
          ctx.reply(
            `🔑 *Kode pairing: ${code}*\n\nDi HP nomor ${number}:\n1. Buka WhatsApp > Perangkat tertaut\n` +
              `2. Tautkan perangkat > Tautkan dengan nomor telepon\n3. Masukkan kode di atas\n\n` +
              `Kode cepat kedaluwarsa, jadi masukkan segera.`
          ),
        onOpen: () => {
          hooks(number).onOpen()
          ctx.reply(`✅ Bot kamu sudah aktif! Coba kirim *${p}menu* dari WhatsApp nomor ${number}.`)
        },
      })
    } catch (e) {
      delete subs()[number]
      saveDB()
      throw e
    }
  },
})

command({
  name: 'stopbot', category: 'VIP', usage: '', desc: 'hentikan bot milikmu',
  run: async ctx => {
    const number = ctx.owner && ctx.args ? digits(ctx.args) : null // owner boleh menghentikan nomor mana pun
    const target = number ? bots.get(number) : [...bots.values()].find(b => subs()[b.number]?.owner === ctx.sender)
    if (!target) return ctx.reply('Tidak ada bot milikmu yang sedang berjalan.')
    await target.stop()
    return ctx.reply(`✅ Bot ${target.number} dihentikan dan perangkatnya dilepas dari WhatsApp.`)
  },
})

command({
  name: 'listbot', category: 'Owner', owner: true, desc: 'daftar sub-bot yang aktif',
  run: ctx => {
    if (!bots.size) return ctx.reply(`Belum ada sub-bot aktif (0/${MAX_SUBBOTS}).`)
    const lines = [...bots.values()].map(
      b => `• ${b.number} (milik ${subs()[b.number]?.owner ?? '?'}) - aktif ${formatUptime((Date.now() - b.startedAt) / 1000)}`
    )
    return ctx.reply(`🤖 *Sub-bot aktif (${bots.size}/${MAX_SUBBOTS})*\n${lines.join('\n')}`)
  },
})

// ---------- Dijalankan saat bot utama menyala ----------
export async function restoreSubBots() {
  for (const number of Object.keys(subs())) {
    if (!fs.existsSync(sessionDirOf(number))) {
      delete subs()[number]
      continue
    }
    try {
      await createBot({ number, sessionDir: sessionDirOf(number), ...hooks(number) })
    } catch (e) {
      console.error(`Gagal menjalankan sub-bot ${number}:`, e.message)
    }
    await sleep(3000) // jeda supaya HP tidak kewalahan
  }
  saveDB()
}

// Masa VIP habis -> sub-bot ikut dihentikan (dicek tiap jam)
setInterval(async () => {
  for (const [number, ctrl] of [...bots]) {
    const rec = subs()[number]
    if (rec && !Users.isVip(rec.owner)) {
      notify(rec.owner, '⌛ Masa VIP kamu sudah habis, jadi bot kamu dihentikan.')
      await ctrl.stop()
    }
  }
}, 60 * 60 * 1000).unref()

// END subbot.js

