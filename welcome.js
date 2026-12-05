// ============================================================
//  welcome.js - kata sambutan otomatis untuk anggota baru grup
//  Di dalam teks sambutan bisa dipakai:
//    {user}  -> tag anggota baru
//    {grup}  -> nama grup
//    {jumlah} -> jumlah anggota grup sekarang
// ============================================================
import { CFG, db, saveDB, numOf, send } from './lib.js'
import { command } from './registry.js'

const MAX_TEXT = 500
const defaultText = () =>
  `👋 Selamat datang {user} di *{grup}*!\nSemoga betah ya. Kamu anggota ke-{jumlah}.\nKetik *${CFG.prefix}menu* untuk melihat perintah bot.`

const confOf = chat => {
  db.welcome ??= {}
  return (db.welcome[chat] ??= {})
}

function render(template, { users, group, count }) {
  return template
    .replaceAll('{user}', users.map(j => '@' + numOf(j)).join(' '))
    .replaceAll('{grup}', group)
    .replaceAll('{jumlah}', String(count))
}

// ---------- Pengiriman otomatis saat ada anggota baru ----------
export function registerWelcome(sock) {
  sock.ev.on('group-participants.update', async ev => {
    try {
      if (ev.action !== 'add') return
      const conf = db.welcome?.[ev.id] ?? {}
      if (conf.on === false) return // dimatikan lewat perintah welcome off

      const me = [sock.user?.id, sock.user?.lid].filter(Boolean).map(numOf)
      const joined = ev.participants
        .map(p => (typeof p === 'string' ? p : p.id))
        .filter(jid => !me.includes(numOf(jid))) // jangan menyambut bot sendiri
      if (!joined.length) return

      const meta = await sock.groupMetadata(ev.id)
      const text = render(conf.text || defaultText(), { users: joined, group: meta.subject, count: meta.participants.length })
      await send(sock, ev.id, { text, mentions: joined })
    } catch (e) {
      console.error('Error sambutan:', e.message)
    }
  })
}

// ---------- Perintah pengaturan (admin grup) ----------
command({
  name: 'welcome', category: 'Grup', group: true, admin: true, usage: '<on/off/test>', desc: 'atur sambutan anggota baru',
  run: async ctx => {
    const arg = ctx.args.trim().toLowerCase()
    const conf = confOf(ctx.chat)

    if (arg === 'on' || arg === 'off') {
      conf.on = arg === 'on'
      saveDB()
      return ctx.reply(conf.on ? '✅ Sambutan anggota baru *diaktifkan*.' : '🔕 Sambutan anggota baru *dimatikan*.')
    }

    const template = conf.text || defaultText()
    if (arg === 'test') {
      const jid = ctx.msg.key.participant || ctx.chat
      const text = render(template, { users: [jid], group: ctx.meta.subject, count: ctx.meta.participants.length })
      return send(ctx.sock, ctx.chat, { text, mentions: [jid] }, { quoted: ctx.msg })
    }

    return ctx.reply(
      `👋 Sambutan: *${conf.on === false ? 'MATI' : 'AKTIF'}*\n\nTeks saat ini:\n${template}\n\n` +
        `Perintah:\n• ${CFG.prefix}welcome on / off\n• ${CFG.prefix}welcome test\n• ${CFG.prefix}setwelcome <teks>`
    )
  },
})

command({
  name: 'setwelcome', category: 'Grup', group: true, admin: true, usage: '<teks>', desc: 'ubah teks sambutan',
  run: ctx => {
    if (!ctx.args) {
      return ctx.reply(
        `Contoh:\n${CFG.prefix}setwelcome Halo {user}, selamat datang di {grup}! | Baca aturan grup ya.\n\n` +
          `• {user} = tag anggota baru\n• {grup} = nama grup\n• {jumlah} = jumlah anggota\n• Tanda | = baris baru\n` +
          `• ${CFG.prefix}setwelcome reset = kembali ke teks bawaan`
      )
    }
    const conf = confOf(ctx.chat)
    if (ctx.args.trim().toLowerCase() === 'reset') {
      delete conf.text
      saveDB()
      return ctx.reply('✅ Teks sambutan dikembalikan ke bawaan.')
    }
    const text = ctx.args.split('|').map(s => s.trim()).join('\n')
    if (text.length > MAX_TEXT) return ctx.reply(`Teks terlalu panjang (maksimal ${MAX_TEXT} huruf).`)
    conf.text = text
    conf.on = true
    saveDB()
    return ctx.reply(`✅ Teks sambutan disimpan dan sambutan diaktifkan.\nCoba dengan *${CFG.prefix}welcome test*`)
  },
})

// END welcome.js
