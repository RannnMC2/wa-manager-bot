// ============================================================
//  moderation.js - kick, mute (pesan dihapus otomatis), unmute
//  Syarat: bot harus menjadi admin grup.
//  WhatsApp tidak punya fitur "mute anggota", jadi bot menghapus
//  setiap pesan dari anggota yang di-mute (selama bot menyala).
// ============================================================
import { CFG, Users, db, saveDB, digits, numOf, unwrap, send } from './lib.js'
import { command } from './registry.js'

// ---------- Bantuan ----------
// Satu anggota bisa punya beberapa ID (nomor telepon dan LID), jadi semuanya dicatat
const idsOf = p => [p.id, p.phoneNumber, p.lid].filter(Boolean).map(numOf)
const tag = p => '@' + numOf(p.id)
const say = (ctx, text, target) => send(ctx.sock, ctx.chat, { text, mentions: [target.id] }, { quoted: ctx.msg })
const mutedList = chat => {
  db.muted ??= {}
  return (db.muted[chat] ??= [])
}

function botParticipant(ctx) {
  const mine = [ctx.sock.user?.id, ctx.sock.user?.lid].filter(Boolean).map(numOf)
  return ctx.meta.participants.find(p => idsOf(p).some(n => mine.includes(n)))
}

// Orang yang dituju: dari @tag, reply, atau nomor yang diketik
function getTarget(ctx) {
  const info = unwrap(ctx.msg.message)?.extendedTextMessage?.contextInfo
  const jid = info?.mentionedJid?.[0] || info?.participant
  const wanted = jid ? numOf(jid) : digits(ctx.args)
  if (!wanted) return null
  return ctx.meta.participants.find(p => idsOf(p).includes(wanted)) || null
}

// Cek semua syarat; kalau gagal, bot membalas alasannya dan hasilnya null
async function pickTarget(ctx, name, strict = true) {
  const bot = botParticipant(ctx)
  if (strict && !bot?.admin) {
    await ctx.reply('⚠️ Jadikan bot admin grup dulu, baru perintah ini bisa dipakai.')
    return null
  }
  const target = getTarget(ctx)
  if (!target) {
    await ctx.reply(`Tag atau reply orangnya.\nContoh: ${CFG.prefix}${name} @nama`)
    return null
  }
  if (strict) {
    const refuse = text => ctx.reply(text).then(() => null)
    if (target === bot) return refuse('😅 Perintah ini tidak bisa dipakai ke bot sendiri.')
    if (target.admin) return refuse('⛔ Perintah ini tidak bisa dipakai ke admin grup.')
    if (idsOf(target).some(n => Users.isOwner(n))) return refuse('⛔ Perintah ini tidak bisa dipakai ke owner bot.')
  }
  return target
}

// ---------- Perintah ----------
command({
  name: 'kick', aliases: ['tendang'], category: 'Grup', group: true, admin: true, usage: '@tag', desc: 'keluarkan anggota',
  run: async ctx => {
    const target = await pickTarget(ctx, 'kick')
    if (!target) return
    const [res] = (await ctx.sock.groupParticipantsUpdate(ctx.chat, [target.id], 'remove')) || []
    if (res && String(res.status) !== '200') return ctx.reply(`⚠️ Gagal mengeluarkan (kode ${res.status}).`)
    return say(ctx, `✅ ${tag(target)} dikeluarkan dari grup.`, target)
  },
})

command({
  name: 'mute', category: 'Grup', group: true, admin: true, usage: '@tag', desc: 'bisukan anggota (pesan dihapus)',
  run: async ctx => {
    const target = await pickTarget(ctx, 'mute')
    if (!target) return
    const list = mutedList(ctx.chat)
    for (const n of idsOf(target)) if (!list.includes(n)) list.push(n)
    saveDB()
    return say(ctx, `🔇 ${tag(target)} dibisukan. Setiap pesannya akan dihapus otomatis.`, target)
  },
})

command({
  name: 'unmute', category: 'Grup', group: true, admin: true, usage: '@tag', desc: 'buka bisu anggota',
  run: async ctx => {
    const target = await pickTarget(ctx, 'unmute', false)
    if (!target) return
    const ids = idsOf(target)
    db.muted ??= {}
    db.muted[ctx.chat] = mutedList(ctx.chat).filter(n => !ids.includes(n))
    saveDB()
    return say(ctx, `🔊 ${tag(target)} boleh bicara lagi.`, target)
  },
})

command({
  name: 'mutelist', category: 'Grup', group: true, admin: true, desc: 'daftar anggota yang dibisukan',
  run: ctx => {
    const list = mutedList(ctx.chat)
    const people = ctx.meta.participants.filter(p => idsOf(p).some(n => list.includes(n)))
    if (!people.length) return ctx.reply('Tidak ada anggota yang sedang dibisukan.')
    return send(
      ctx.sock, ctx.chat,
      { text: '🔇 *Anggota dibisukan*\n' + people.map(p => '• ' + tag(p)).join('\n'), mentions: people.map(p => p.id) },
      { quoted: ctx.msg }
    )
  },
})

// ---------- Penjaga: dipanggil index.js untuk setiap pesan masuk ----------
export async function checkMuted(sock, msg) {
  const chat = msg.key.remoteJid
  if (msg.key.fromMe || !chat?.endsWith('@g.us')) return false
  const list = db.muted?.[chat]
  if (!list?.length) return false

  const ids = [msg.key.participant, msg.key.participantAlt].filter(Boolean).map(numOf)
  if (!ids.some(n => list.includes(n))) return false

  try {
    await sock.sendMessage(chat, { delete: msg.key })
  } catch (e) {
    console.error('Gagal menghapus pesan (bot bukan admin?):', e.message)
  }
  return true
}

// END moderation.js
