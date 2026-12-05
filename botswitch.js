// ============================================================
//  botswitch.js - hidupkan / matikan bot
//    Di grup           : admin grup (atau owner) -> bot diam di grup itu
//    Di chat pribadi   : owner -> bot diam di mana-mana (jeda total)
//  Saat bot dimatikan, semua perintah diabaikan kecuali ".bot".
// ============================================================
import { CFG, db, saveDB, numOf } from './lib.js'
import { command } from './registry.js'

// Dipakai bot.js untuk setiap pesan masuk
export const isBotOff = chat => db.botOff === true || Boolean(db.offGroups?.includes(chat))

const idsOf = p => [p.id, p.phoneNumber, p.lid].filter(Boolean).map(numOf)

command({
  name: 'bot', category: 'Grup', usage: 'on / off', desc: 'hidupkan atau matikan bot',
  run: async ctx => {
    const p = CFG.prefix
    const arg = ctx.args.trim().toLowerCase()
    db.offGroups ??= []

    if (arg !== 'on' && arg !== 'off') {
      const here = ctx.isGroup ? (db.offGroups.includes(ctx.chat) ? '🔕 MATI' : '🔔 HIDUP') : null
      return ctx.reply(
        `Contoh: ${p}bot off  atau  ${p}bot on\n\n` +
          (here ? `Status bot di grup ini: ${here}\n` : '') +
          `Status global: ${db.botOff ? '🔕 MATI' : '🔔 HIDUP'}`
      )
    }

    if (ctx.isGroup) {
      const meta = await ctx.sock.groupMetadata(ctx.chat)
      const me = meta.participants.find(m => idsOf(m).includes(ctx.sender))
      if (!ctx.owner && !me?.admin) return ctx.reply('⛔ Hanya admin grup yang bisa menghidupkan atau mematikan bot.')

      if (arg === 'off') {
        if (!db.offGroups.includes(ctx.chat)) db.offGroups.push(ctx.chat)
        saveDB()
        return ctx.reply(`🔕 Bot dimatikan di grup ini. Admin bisa menyalakannya lagi dengan *${p}bot on*.`)
      }
      db.offGroups = db.offGroups.filter(c => c !== ctx.chat)
      saveDB()
      return ctx.reply('🔔 Bot dihidupkan lagi di grup ini.')
    }

    // Chat pribadi: pengaturan global, hanya owner
    if (!ctx.owner) return ctx.reply('⛔ Di chat pribadi, hanya owner yang bisa mengatur ini. Di grup, pakai perintah ini sebagai admin.')
    db.botOff = arg === 'off'
    saveDB()
    return ctx.reply(
      db.botOff
        ? `🔕 Bot dimatikan di SEMUA chat. Kamu bisa menyalakannya lagi dengan *${p}bot on* di chat pribadi.`
        : '🔔 Bot dihidupkan lagi di semua chat.'
    )
  },
})

// END botswitch.js

