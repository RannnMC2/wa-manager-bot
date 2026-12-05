// ============================================================
//  registry.js - pendaftaran perintah + menu otomatis
// ============================================================
import { CFG, Users } from './lib.js'

export const registry = new Map() // nama/alias -> definisi
export const catalog = [] // daftar definisi, untuk menu

export function command(def) {
  const full = { aliases: [], usage: '', desc: '', vip: false, owner: false, group: false, admin: false, ...def }
  catalog.push(full)
  for (const name of [full.name, ...full.aliases]) registry.set(name, full)
}

const CATEGORY_ICONS = { AI: '🤖', Tools: '🛠', Grup: '👥', Game: '🎮', VIP: '👑', Owner: '🔧' }

export function buildMenu(ctx) {
  const p = CFG.prefix
  const header = [
    `╭─❖ *${CFG.botName}* ❖─`,
    `│ Status : ${ctx.vip ? '👑 VIP' : '🆓 Free'}`,
    `│ VIP    : ${Users.vipLeft(ctx.sender)}`,
    `│ Limit  : ${Users.usage(ctx.sender).count}/${Users.limit(ctx.sender)} hari ini`,
    '╰──────────────',
  ].join('\n')

  const sections = Object.entries(CATEGORY_ICONS)
    .filter(([cat]) => cat !== 'Owner' || ctx.owner)
    .map(([cat, icon]) => {
      const lines = catalog
        .filter(d => d.category === cat)
        .map(d => `• ${p}${d.name}${d.usage ? ' ' + d.usage : ''}${d.desc ? ' - ' + d.desc : ''}`)
      return lines.length ? `*${icon} ${cat}*\n${lines.join('\n')}` : ''
    })
    .filter(Boolean)

  return [header, ...sections].join('\n\n')
}

// END registry.js
