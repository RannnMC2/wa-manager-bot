// ============================================================
//  mode.js - mode bot
//    public : semua orang bisa memakai bot
//    self   : hanya owner yang bisa memakai bot (yang lain diabaikan)
//  Pilihan mode tersimpan di db.json, jadi tetap berlaku setelah bot dimatikan.
// ============================================================
import { db, saveDB } from './lib.js'
import { command } from './registry.js'

export const isSelfMode = () => db.mode === 'self'

function setMode(mode) {
  db.mode = mode
  saveDB()
}

command({
  name: 'public', category: 'Owner', owner: true, desc: 'semua orang bisa memakai bot',
  run: ctx => {
    setMode('public')
    return ctx.reply('🌐 Mode *PUBLIC* aktif. Semua orang bisa memakai bot.')
  },
})

command({
  name: 'self', category: 'Owner', owner: true, desc: 'hanya owner yang bisa memakai bot',
  run: ctx => {
    setMode('self')
    return ctx.reply('🔒 Mode *SELF* aktif. Hanya owner yang bisa memakai bot, perintah dari orang lain diabaikan.')
  },
})

command({
  name: 'mode', category: 'Owner', owner: true, desc: 'lihat mode bot saat ini',
  run: ctx => ctx.reply(`Mode bot saat ini: ${isSelfMode() ? '🔒 SELF (hanya owner)' : '🌐 PUBLIC (semua orang)'}`),
})

// END mode.js

