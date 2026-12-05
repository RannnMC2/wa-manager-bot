// ============================================================
//  suggest.js - respons untuk perintah yang salah ketik
// ============================================================
import { CFG } from './lib.js'
import { registry } from './registry.js'

// Jarak edit (Levenshtein): berapa huruf yang beda antara dua kata
function distance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    }
  }
  return dp[a.length][b.length]
}

// Cari perintah terdekat dari kata yang diketik
function closest(name) {
  const names = [...registry.keys()]
  const begin = names.find(n => name.length >= 3 && n.startsWith(name)) // contoh: ".tran" -> translate
  if (begin) return begin

  let best = null
  let bestDist = Infinity
  for (const n of names) {
    const d = distance(name, n)
    if (d < bestDist) {
      best = n
      bestDist = d
    }
  }
  return bestDist <= (name.length <= 4 ? 1 : 2) ? best : null
}

export async function replyUnknown(rawName, reply) {
  const name = String(rawName).toLowerCase()
  if (!/^[a-z]{2,20}$/.test(name)) return // abaikan pesan seperti "..", "...", ".5"
  const p = CFG.prefix
  const guess = closest(name)
  if (guess) return reply(`❓ Perintah *${p}${name}* tidak ditemukan.\nMaksud kamu *${p}${guess}*?`)
  return reply(`❓ Perintah *${p}${name}* tidak dikenal.\nKetik *${p}menu* untuk melihat daftar perintah.`)
}

// END suggest.js
