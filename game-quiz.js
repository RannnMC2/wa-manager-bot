// ============================================================
//  game-quiz.js - game tebak-tebakan dengan hadiah poin
//  tebakangka, matematika, acakkata  +  jawab, hint, nyerah
//  Satu chat hanya boleh punya satu game yang berjalan.
// ============================================================
import { CFG, send } from './lib.js'
import { command } from './registry.js'
import { addPoints, pick, rand } from './game.js'

const games = new Map() // id chat -> game yang sedang berjalan

function endGame(chat) {
  const g = games.get(chat)
  if (g) clearTimeout(g.timer)
  games.delete(chat)
}

function startGame(ctx, game, seconds) {
  game.starter = ctx.sender
  game.timer = setTimeout(() => {
    games.delete(ctx.chat)
    send(ctx.sock, ctx.chat, { text: `⏰ Waktu habis! ${game.reveal()}` }).catch(() => {})
  }, seconds * 1000)
  games.set(ctx.chat, game)
}

const busy = ctx =>
  ctx.reply(`Masih ada game yang berjalan di chat ini. Jawab dengan *${CFG.prefix}jawab* atau akhiri dengan *${CFG.prefix}nyerah*.`)

function win(ctx, game, extra = '') {
  endGame(ctx.chat)
  const r = addPoints(ctx.sender, game.reward, ctx.msg?.pushName)
  return ctx.reply(`🎉 *Benar!* ${extra}\n+${r.gain} poin${r.capped ? ' (batas harian tercapai)' : ''} • Total: ${r.total}`)
}

// ---------- Soal ----------
const WORDS = [
  'komputer', 'sekolah', 'keyboard', 'bintang', 'pelangi', 'jendela', 'perahu', 'gunung', 'sepeda', 'semangat',
  'petualang', 'matahari', 'telepon', 'internet', 'pelajar', 'harimau', 'nusantara', 'merdeka', 'bahagia', 'sahabat',
  'makanan', 'kendaraan', 'perpustakaan', 'pemandangan', 'olahraga', 'kebudayaan', 'liburan', 'keluarga', 'burung', 'samudra',
]

function scramble(word) {
  const chars = [...word]
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand(0, i)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  const result = chars.join('')
  return result === word ? scramble(word) : result
}

function makeMath() {
  const op = pick(['+', '-', '×'])
  let a, b, answer
  if (op === '+') {
    a = rand(10, 99)
    b = rand(10, 99)
    answer = a + b
  } else if (op === '-') {
    a = rand(30, 99)
    b = rand(10, a - 1)
    answer = a - b
  } else {
    a = rand(3, 15)
    b = rand(3, 12)
    answer = a * b
  }
  return { question: `${a} ${op} ${b}`, answer }
}

// ---------- Memulai game ----------
command({
  name: 'tebakangka', category: 'Game', desc: 'tebak angka 1-100 bersama-sama',
  run: ctx => {
    if (games.has(ctx.chat)) return busy(ctx)
    const answer = rand(1, 100)
    startGame(ctx, { type: 'angka', answer, tries: 0, max: 8, reward: 20, reveal: () => `Angkanya adalah *${answer}*.` }, 180)
    return ctx.reply(
      `🔢 *Tebak Angka*\nAku memilih angka 1-100. Kalian punya 8 kesempatan (dihitung bersama).\n` +
        `Jawab dengan *${CFG.prefix}jawab <angka>*\nHadiah: 20 poin`
    )
  },
})

command({
  name: 'matematika', aliases: ['math'], category: 'Game', desc: 'soal hitungan cepat (30 detik)',
  run: ctx => {
    if (games.has(ctx.chat)) return busy(ctx)
    const { question, answer } = makeMath()
    startGame(ctx, { type: 'math', answer, reward: 15, reveal: () => `Jawabannya *${answer}*.` }, 30)
    return ctx.reply(`🧮 *Matematika*\nBerapa hasil dari *${question}* ?\nJawab dengan *${CFG.prefix}jawab <angka>* dalam 30 detik.\nHadiah: 15 poin`)
  },
})

command({
  name: 'acakkata', aliases: ['tebakkata'], category: 'Game', desc: 'susun huruf acak jadi kata (60 detik)',
  run: ctx => {
    if (games.has(ctx.chat)) return busy(ctx)
    const word = pick(WORDS)
    startGame(ctx, { type: 'kata', answer: word, reward: 25, reveal: () => `Jawabannya *${word}*.` }, 60)
    return ctx.reply(
      `🔤 *Acak Kata*\nSusun huruf ini jadi kata yang benar:\n\n*${[...scramble(word).toUpperCase()].join(' ')}*\n\n` +
        `Jumlah huruf: ${word.length}\nJawab dengan *${CFG.prefix}jawab <kata>* dalam 60 detik.\n` +
        `Butuh petunjuk? Ketik *${CFG.prefix}hint* (hadiah berkurang).\nHadiah: 25 poin`
    )
  },
})

// ---------- Menjawab ----------
command({
  name: 'jawab', category: 'Game', usage: '<jawaban>', desc: 'jawab game yang sedang berjalan',
  run: ctx => {
    const game = games.get(ctx.chat)
    if (!game) {
      return ctx.reply(`Belum ada game yang berjalan. Mulai dengan *${CFG.prefix}tebakangka*, *${CFG.prefix}matematika*, atau *${CFG.prefix}acakkata*.`)
    }
    const input = ctx.args.trim().toLowerCase()
    if (!input) return ctx.reply(`Tulis jawabanmu. Contoh: ${CFG.prefix}jawab 42`)

    if (game.type === 'angka') {
      const n = Number(input)
      if (!Number.isInteger(n) || n < 1 || n > 100) return ctx.reply('Jawab dengan angka bulat 1 sampai 100.')
      game.tries++
      if (n === game.answer) return win(ctx, game, `Angkanya ${n}, tertebak pada percobaan ke-${game.tries}.`)
      if (game.tries >= game.max) {
        endGame(ctx.chat)
        return ctx.reply(`💥 Kesempatan habis! ${game.reveal()}`)
      }
      return ctx.reply(`${n < game.answer ? '⬆️ Terlalu kecil' : '⬇️ Terlalu besar'}. Sisa kesempatan: ${game.max - game.tries}`)
    }

    if (String(game.answer).toLowerCase() === input) return win(ctx, game)
    return ctx.reply('❌ Belum tepat, coba lagi!')
  },
})

command({
  name: 'hint', category: 'Game', desc: 'petunjuk untuk acakkata',
  run: ctx => {
    const game = games.get(ctx.chat)
    if (!game || game.type !== 'kata') return ctx.reply('Petunjuk hanya tersedia saat game acakkata berjalan.')
    game.reward = Math.max(5, game.reward - 10)
    return ctx.reply(`💡 Huruf pertamanya *${game.answer[0].toUpperCase()}* (${game.answer.length} huruf).\nHadiah sekarang: ${game.reward} poin`)
  },
})

command({
  name: 'nyerah', category: 'Game', desc: 'akhiri game yang sedang berjalan',
  run: ctx => {
    const game = games.get(ctx.chat)
    if (!game) return ctx.reply('Tidak ada game yang sedang berjalan.')
    if (game.starter !== ctx.sender && !ctx.owner) return ctx.reply('Hanya pembuat game yang bisa mengakhirinya.')
    endGame(ctx.chat)
    return ctx.reply(`🏳️ Game diakhiri. ${game.reveal()}`)
  },
})

// END game-quiz.js

