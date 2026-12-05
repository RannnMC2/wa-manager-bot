// ============================================================
//  cmd-admin.js - perintah Grup dan Owner
// ============================================================
import { CFG, Users, db, digits, numOf, send, sleep } from './lib.js'
import { command } from './registry.js'

// ---------- Grup ----------
command({
  name: 'tagall', category: 'Grup', group: true, admin: true, usage: '<pesan>', desc: 'tag semua anggota',
  run: ctx => {
    const ids = ctx.meta.participants.map(p => p.id)
    const body = `📢 ${ctx.args || 'Perhatian!'}\n\n` + ids.map(i => '@' + numOf(i)).join('\n')
    return send(ctx.sock, ctx.chat, { text: body, mentions: ids }, { quoted: ctx.msg })
  },
})

command({
  name: 'hidetag', category: 'Grup', group: true, admin: true, usage: '<pesan>', desc: 'tag tanpa daftar nama',
  run: ctx => {
    const ids = ctx.meta.participants.map(p => p.id)
    return send(ctx.sock, ctx.chat, { text: ctx.args || '📢', mentions: ids }, { quoted: ctx.msg })
  },
})

// ---------- Owner ----------
command({
  name: 'addvip', category: 'Owner', owner: true, usage: '<nomor> <hari>', desc: 'tambah atau perpanjang VIP',
  run: ctx => {
    const n = digits(ctx.argsArr[0])
    const days = parseInt(ctx.argsArr[1])
    if (!n || !days) return ctx.reply(`Contoh: ${CFG.prefix}addvip 628123456789 30`)
    Users.addVip(n, days)
    return ctx.reply(`✅ ${n} jadi VIP. Sisa: ${Users.vipLeft(n)}`)
  },
})

command({
  name: 'delvip', category: 'Owner', owner: true, usage: '<nomor>', desc: 'hapus VIP',
  run: ctx => {
    const n = digits(ctx.args)
    if (!n) return ctx.reply(`Contoh: ${CFG.prefix}delvip 628123456789`)
    Users.delVip(n)
    return ctx.reply(`🗑 VIP ${n} dihapus.`)
  },
})

command({
  name: 'listvip', category: 'Owner', owner: true, desc: 'daftar VIP aktif',
  run: ctx => {
    const list = Object.keys(db.vip).filter(n => db.vip[n] > Date.now())
    return ctx.reply(
      list.length ? '👑 *Daftar VIP*\n' + list.map(n => `• ${n} (${Users.vipLeft(n)})`).join('\n') : 'Belum ada VIP.'
    )
  },
})

command({
  name: 'ban', category: 'Owner', owner: true, usage: '<nomor>', desc: 'blokir pengguna dari bot',
  run: ctx => {
    const n = digits(ctx.args)
    if (!n) return ctx.reply(`Contoh: ${CFG.prefix}ban 628123456789`)
    Users.ban(n)
    return ctx.reply(`✅ ${n} diblokir.`)
  },
})

command({
  name: 'unban', category: 'Owner', owner: true, usage: '<nomor>', desc: 'buka blokir',
  run: ctx => {
    const n = digits(ctx.args)
    if (!n) return ctx.reply(`Contoh: ${CFG.prefix}unban 628123456789`)
    Users.unban(n)
    return ctx.reply(`✅ ${n} dibuka blokirnya.`)
  },
})

command({
  name: 'bc', category: 'Owner', owner: true, usage: '<pesan>', desc: 'broadcast ke semua grup',
  run: async ctx => {
    if (!ctx.args) return ctx.reply(`Contoh: ${CFG.prefix}bc pesan broadcast`)
    const groups = Object.keys(await ctx.sock.groupFetchAllParticipating())
    for (const g of groups) {
      await send(ctx.sock, g, { text: `📣 *Broadcast*\n\n${ctx.args}` })
      await sleep(1500) // jeda supaya tidak dianggap spam
    }
    return ctx.reply(`✅ Terkirim ke ${groups.length} grup.`)
  },
})

// END cmd-admin.js
