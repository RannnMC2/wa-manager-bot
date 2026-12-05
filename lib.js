// ============================================================
//  lib.js - konfigurasi, database, dan utilitas
// ============================================================
import 'dotenv/config'
import fs from 'fs'

// ---------- KONFIGURASI ----------
const env = (key, fallback = '') => process.env[key] ?? fallback
export const digits = s => String(s || '').replace(/\D/g, '')

export const CFG = {
  prefix: env('BOT_PREFIX', '.'),
  botName: env('BOT_NAME', 'LlamaBot'),
  botNumber: digits(env('BOT_NUMBER')),
  owners: env('OWNER_NUMBERS').split(',').map(digits).filter(Boolean),
  limits: { free: Number(env('FREE_DAILY_LIMIT', 10)), vip: Number(env('VIP_DAILY_LIMIT', 200)) },
  cooldownMs: { free: 3000, vip: 1000 },
  sessionDir: './session',
  ai: {
    provider: env('AI_PROVIDER', 'llama').toLowerCase(), // "llama" (format OpenAI) atau "claude"
    llama: {
      // Dipakai juga untuk Groq, Gemini, Meta, dll (selama format OpenAI)
      url: env('LLAMA_BASE_URL', 'https://api.groq.com/openai/v1').replace(/\/+$/, ''),
      key: env('LLAMA_API_KEY'),
      model: env('LLAMA_MODEL', 'llama-3.3-70b-versatile'),
    },
    claude: { key: env('CLAUDE_API_KEY'), model: env('CLAUDE_MODEL', 'claude-haiku-5-5') },
  },
}

export const DEFAULT_SYSTEM = process.env.BOT_PERSONA || `Kamu adalah ${CFG.botName},Kamu adalah bot yang gaul asik kepada semua orang dan gak baperan walaupun mereka suka melawak,kamu di ciptakakan oleh aertherly sky.`

// ---------- DATABASE (file JSON) ----------
const DB_FILE = './db.json'
export const db = { vip: {}, usage: {}, banned: [] }
try {
  if (fs.existsSync(DB_FILE)) Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8')))
} catch (e) {
  console.error('db.json rusak, memakai data kosong:', e.message)
}
export const saveDB = () => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2))
const todayStr = () => new Date().toISOString().slice(0, 10)

export const Users = {
  isOwner: n => CFG.owners.includes(n),
  isVip: n => Users.isOwner(n) || (db.vip[n] ?? 0) > Date.now(),
  isBanned: n => db.banned.includes(n),
  limit: n => (Users.isVip(n) ? CFG.limits.vip : CFG.limits.free),

  vipLeft(n) {
    if (Users.isOwner(n)) return 'Permanen (Owner)'
    if (!Users.isVip(n)) return 'Tidak VIP'
    return `${Math.ceil((db.vip[n] - Date.now()) / 86400000)} hari lagi`
  },
  usage(n) {
    if (!db.usage[n] || db.usage[n].date !== todayStr()) db.usage[n] = { date: todayStr(), count: 0 }
    return db.usage[n]
  },
  addVip(n, days) {
    const base = (db.vip[n] ?? 0) > Date.now() ? db.vip[n] : Date.now()
    db.vip[n] = base + days * 86400000
    saveDB()
  },
  delVip(n) {
    delete db.vip[n]
    saveDB()
  },
  ban(n) {
    if (!db.banned.includes(n)) db.banned.push(n)
    saveDB()
  },
  unban(n) {
    db.banned = db.banned.filter(x => x !== n)
    saveDB()
  },
}

// ---------- UTILITAS ----------
export const sleep = ms => new Promise(r => setTimeout(r, ms))
export const numOf = jid => String(jid || '').split('@')[0].split(':')[0]

export const formatUptime = sec => {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return `${h} jam ${m} menit`
}

export const unwrap = message =>
  message?.ephemeralMessage?.message || message?.viewOnceMessage?.message || message

export const getText = m =>
  m?.conversation || m?.extendedTextMessage?.text || m?.imageMessage?.caption || m?.videoMessage?.caption || ''

export const getQuotedText = m => {
  const q = m?.extendedTextMessage?.contextInfo?.quotedMessage
  return q?.conversation || q?.extendedTextMessage?.text || ''
}

// Catat ID pesan yang dikirim bot sendiri, supaya balasannya tidak diproses sebagai perintah
export const sentIds = new Set()
export async function send(sock, jid, content, options) {
  const res = await sock.sendMessage(jid, content, options)
  if (res?.key?.id) {
    sentIds.add(res.key.id)
    if (sentIds.size > 300) sentIds.delete(sentIds.values().next().value)
  }
  return res
}

// Nomor pengirim (mendukung format LID di Baileys v7 bila tersedia)
export function resolveSender(sock, msg, isGroup) {
  if (msg.key.fromMe) return numOf(sock.user?.id)
  const k = msg.key
  return numOf(isGroup ? k.participantAlt || k.participant : k.remoteJidAlt || k.remoteJid)
}

// END lib.js
