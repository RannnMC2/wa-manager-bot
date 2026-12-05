// ============================================================
//  cmd-image.js - buat gambar dengan AI (Cloudflare Workers AI, model FLUX)
//  Memakai akun Cloudflare yang sama dengan AI teks.
//  Satu gambar dihitung 3x pemakaian limit harian.
// ============================================================
import { CFG, Users, saveDB, send } from './lib.js'
import { command } from './registry.js'
import { askAI } from './ai.js'

const IMAGE_COST = 3
const BLOCKED = /nsfw|porn|porno|bugil|telanjang|nude|naked|sex|seks|hentai|erotic|erotis|payudara|vagina|penis|loli|shota|gore|mutilat/i

// Pengaturan: CF_ACCOUNT_ID dan CF_API_TOKEN di .env; kalau kosong, diambil dari pengaturan AI teks (Cloudflare)
function imageConfig() {
  return {
    account: process.env.CF_ACCOUNT_ID || CFG.ai.llama.url.match(/accounts\/([a-f0-9]+)/i)?.[1],
    token: process.env.CF_API_TOKEN || CFG.ai.llama.key,
    model: process.env.IMAGE_MODEL || '@cf/black-forest-labs/flux-1-schnell',
  }
}

// Model gambar paling bagus dengan prompt bahasa Inggris, jadi deskripsi diterjemahkan dulu
async function toEnglishPrompt(text) {
  try {
    const out = await askAI({
      prompt: text,
      vip: false,
      remember: false,
      system:
        'Ubah deskripsi pengguna menjadi prompt pembuat gambar dalam bahasa Inggris: satu paragraf pendek ' +
        '(maksimal 50 kata), deskriptif, tanpa penjelasan tambahan. Balas hanya dengan prompt-nya.',
    })
    const clean = out.replace(/^["'\s]+|["'\s]+$/g, '')
    return clean && clean.length <= 1500 ? clean : text
  } catch {
    return text // kalau AI teks gagal, pakai deskripsi asli
  }
}

async function generate(prompt) {
  const { account, token, model } = imageConfig()
  if (!account || !token) throw new Error('Fitur gambar belum diatur. Isi CF_ACCOUNT_ID dan CF_API_TOKEN di .env')
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 4 }),
    signal: AbortSignal.timeout(90000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`Gagal membuat gambar (${res.status}): ${data.errors?.[0]?.message ?? 'tidak diketahui'}`)
  const base64 = data.result?.image ?? data.image
  if (!base64) throw new Error('Server tidak mengembalikan gambar.')
  return Buffer.from(base64, 'base64')
}

// Memakai limit harian; false (dan membalas) kalau limit tidak cukup
async function spend(ctx, cost) {
  const usage = Users.usage(ctx.sender)
  const max = Users.limit(ctx.sender)
  if (usage.count + cost > max) {
    await ctx.reply(`⛔ Limit harian tidak cukup. Satu gambar memakai ${cost} limit (sisa ${Math.max(0, max - usage.count)}).`)
    return false
  }
  usage.count += cost
  saveDB()
  return true
}

command({
  name: 'gambar', aliases: ['img', 'imagine'], category: 'AI', usage: '<deskripsi>', desc: 'buat gambar dengan AI (3 limit)',
  run: async ctx => {
    const text = (ctx.args || ctx.quoted || '').trim()
    if (!text) return ctx.reply(`Contoh: ${CFG.prefix}gambar kucing astronaut di bulan, gaya kartun`)
    if (text.length > 300) return ctx.reply('Deskripsi terlalu panjang (maksimal 300 huruf).')
    if (BLOCKED.test(text)) return ctx.reply('⛔ Permintaan gambar itu tidak bisa diproses.')
    if (!(await spend(ctx, IMAGE_COST))) return

    let ok = false
    try {
      await ctx.reply('🎨 Sedang menggambar, tunggu sebentar...')
      const prompt = await toEnglishPrompt(text)
      if (BLOCKED.test(prompt)) return ctx.reply('⛔ Permintaan gambar itu tidak bisa diproses.')
      const image = await generate(prompt)
      await send(ctx.sock, ctx.chat, { image, caption: `🎨 ${text}` }, { quoted: ctx.msg })
      ok = true
    } finally {
      if (!ok) {
        Users.usage(ctx.sender).count -= IMAGE_COST // gagal: limit dikembalikan
        saveDB()
      }
    }
  },
})

// END cmd-image.js

