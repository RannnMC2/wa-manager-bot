// ============================================================
//  game.js - sistem poin + game singkat
//  suit, dadu, koin, slot, truth, dare, poin, top
//  (game tebak-tebakan ada di game-quiz.js)
// ============================================================
import { CFG, db, saveDB } from './lib.js'
import { command } from './registry.js'

export const pick = list => list[Math.floor(Math.random() * list.length)]
export const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min

// ---------- Poin ----------
const DAILY_CAP = 300 // batas poin yang bisa didapat per orang per hari (mencegah farming)
const today = () => new Date().toISOString().slice(0, 10)

function entry(number) {
  db.points ??= {}
  const e = (db.points[number] ??= { total: 0, earned: 0, date: today(), name: '' })
  if (e.date !== today()) {
    e.date = today()
    e.earned = 0
  }
  return e
}

export function addPoints(number, amount, name) {
  const e = entry(number)
  if (name) e.name = name
  const gain = Math.max(0, Math.min(amount, DAILY_CAP - e.earned))
  e.total += gain
  e.earned += gain
  saveDB()
  return { gain, total: e.total, capped: gain < amount }
}

command({
  name: 'poin', aliases: ['points'], category: 'Game', desc: 'cek poin game-mu',
  run: ctx => {
    const e = entry(ctx.sender)
    return ctx.reply(`🏅 Poin kamu: *${e.total}*\nPoin hari ini: ${e.earned}/${DAILY_CAP}`)
  },
})

command({
  name: 'top', aliases: ['leaderboard'], category: 'Game', desc: '10 pemain dengan poin terbanyak',
  run: ctx => {
    const rows = Object.entries(db.points ?? {})
      .filter(([, e]) => e.total > 0)
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 10)
    if (!rows.length) return ctx.reply('Belum ada yang punya poin. Mainkan game dulu!')
    const medal = ['🥇', '🥈', '🥉']
    const mask = n => n.slice(0, 4) + '***' + n.slice(-3)
    const lines = rows.map(([n, e], i) => `${medal[i] ?? i + 1 + '.'} ${e.name || mask(n)} - ${e.total}`)
    return ctx.reply('🏆 *Peringkat Poin*\n' + lines.join('\n'))
  },
})

// ---------- Suit ----------
const SUIT = { batu: '✊', gunting: '✌️', kertas: '🖐️' }
const BEATS = { batu: 'gunting', gunting: 'kertas', kertas: 'batu' }

command({
  name: 'suit', category: 'Game', usage: '<batu/gunting/kertas>', desc: 'suit melawan bot',
  run: ctx => {
    const me = ctx.args.trim().toLowerCase()
    if (!SUIT[me]) return ctx.reply(`Contoh: ${CFG.prefix}suit batu\nPilihan: batu, gunting, kertas`)
    const bot = pick(Object.keys(SUIT))
    const result = me === bot ? '🤝 Seri!' : BEATS[me] === bot ? '🎉 Kamu menang!' : '😜 Bot menang!'
    return ctx.reply(`Kamu: ${SUIT[me]} ${me}\nBot: ${SUIT[bot]} ${bot}\n\n${result}`)
  },
})

// ---------- Dadu, koin, slot ----------
const FACE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅']

command({
  name: 'dadu', category: 'Game', usage: '[jumlah 1-5]', desc: 'lempar dadu',
  run: ctx => {
    const n = Math.min(5, Math.max(1, parseInt(ctx.args) || 1))
    const rolls = Array.from({ length: n }, () => rand(1, 6))
    const total = rolls.reduce((a, b) => a + b, 0)
    return ctx.reply(`🎲 ${rolls.map(r => FACE[r - 1] + ' ' + r).join('   ')}` + (n > 1 ? `\nTotal: ${total}` : ''))
  },
})

command({
  name: 'koin', category: 'Game', desc: 'lempar koin',
  run: ctx => ctx.reply(`🪙 Hasilnya: *${pick(['Gambar', 'Angka'])}*`),
})

const REELS = ['🍒', '🍋', '🍇', '🔔', '⭐', '7️⃣']

command({
  name: 'slot', category: 'Game', desc: 'putar mesin slot',
  run: ctx => {
    const r = [pick(REELS), pick(REELS), pick(REELS)]
    const kinds = new Set(r).size
    const result = kinds === 1 ? '🎉 *JACKPOT!* Tiga gambar sama!' : kinds === 2 ? '😮 Hampir! Dua gambar sama.' : '😅 Belum beruntung, coba lagi!'
    return ctx.reply(`🎰 [ ${r.join(' | ')} ]\n\n${result}`)
  },
})

// ---------- Truth or Dare ----------
const TRUTH = [
  'Apa hal paling memalukan yang pernah kamu alami di sekolah?',
  'Apa makanan yang paling kamu benci tapi pernah terpaksa kamu makan?',
  'Kebiasaan aneh apa yang kamu punya?',
  'Apa mimpi teraneh yang pernah kamu alami?',
  'Lagu apa yang diam-diam kamu suka tapi malu mengakuinya?',
  'Apa hal terbodoh yang pernah kamu lakukan karena gengsi?',
  'Siapa teman di grup ini yang menurutmu paling lucu, dan kenapa?',
  'Apa ketakutan terbesarmu yang terdengar sepele?',
  'Apa kebohongan kecil yang paling sering kamu ucapkan?',
  'Kalau bisa mengulang satu hari, hari apa yang kamu pilih?',
]

const DARE = [
  'Kirim voice note menyanyikan satu bait lagu favoritmu.',
  'Kirim stiker paling aneh yang kamu punya ke grup.',
  'Ceritakan lelucon terburuk yang kamu tahu.',
  'Kirim foto benda ketiga terdekat dari tempatmu duduk.',
  'Tirukan suara hewan lewat voice note.',
  'Puji tiga orang di grup ini dengan tulus.',
  'Balas pesan berikutnya hanya memakai emoji.',
  'Ketik pesan berikutnya dengan huruf kapital semua.',
  'Ceritakan kebiasaan paling lucu dari dirimu.',
  'Kirim selfie dengan ekspresi paling konyol.',
]

command({ name: 'truth', category: 'Game', desc: 'pertanyaan jujur acak', run: ctx => ctx.reply(`🫢 *Truth*\n${pick(TRUTH)}`) })
command({ name: 'dare', category: 'Game', desc: 'tantangan acak', run: ctx => ctx.reply(`😈 *Dare*\n${pick(DARE)}`) })

// END game.js

