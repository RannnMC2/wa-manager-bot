// =====================================================================
//  Chat Hub - tampilan web untuk membaca dan membalas chat WhatsApp + Discord.
//  WhatsApp memakai koneksi (sock) bot utama, jadi tidak perlu login lagi.
//  Discord, kata sandi, dan pengaturan lain diatur langsung dari web.
//  Dipakai dari bot.js:   attachHubSock(sock)
//  Dipakai dari index.js: startHub()
// =====================================================================
import 'dotenv/config'
import path from 'node:path'
import fs from 'node:fs'
import http from 'node:http'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { WebSocketServer } from 'ws'
import pino from 'pino'
import { downloadMediaMessage } from '@whiskeysockets/baileys'
import { startDiscord } from './discord.js'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.HUB_PORT) || 3000
const ENV_PASSWORD = process.env.UI_PASSWORD || ''
const ENV_DISCORD_TOKEN = process.env.DISCORD_BOT_TOKEN || ''
const DATA_DIR = path.join(DIR, 'data')
const MEDIA_DIR = path.join(DATA_DIR, 'media')
const HISTORY_FILE = path.join(DATA_DIR, 'history.json')
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json')
const MAX_PER_CHAT = 200
const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const SESSION_MS = 30 * 24 * 3600 * 1000
const logger = pino({ level: 'silent' })

fs.mkdirSync(MEDIA_DIR, { recursive: true })

// ---------- Pengaturan (kata sandi, token Discord, sesi login) ----------
let settings = { passwordHash: '', discordToken: '', sessions: [] }
try { settings = { ...settings, ...JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) } } catch { /* belum ada */ }

function saveSettings() {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings), { mode: 0o600 })
    fs.chmodSync(SETTINGS_FILE, 0o600)
  } catch (e) { console.error('[hub] gagal menyimpan pengaturan:', e.message) }
}

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex')
const digest = (s) => crypto.createHash('sha256').update(String(s)).digest()

const hasPassword = () => !!(settings.passwordHash || ENV_PASSWORD)

function hashPassword(pw) {
  const salt = crypto.randomBytes(16)
  return salt.toString('hex') + ':' + crypto.scryptSync(pw, salt, 32).toString('hex')
}
function checkPassword(pw) {
  pw = String(pw || '')
  if (settings.passwordHash) {
    try {
      const [s, h] = settings.passwordHash.split(':')
      return crypto.timingSafeEqual(crypto.scryptSync(pw, Buffer.from(s, 'hex'), 32), Buffer.from(h, 'hex'))
    } catch { return false }
  }
  if (ENV_PASSWORD) return crypto.timingSafeEqual(digest(pw), digest(ENV_PASSWORD))
  return false
}

function newSession() {
  const token = crypto.randomBytes(32).toString('hex')
  settings.sessions = settings.sessions.filter((s) => s.exp > Date.now()).slice(-19)
  settings.sessions.push({ h: sha(token), exp: Date.now() + SESSION_MS })
  saveSettings()
  return token
}
function validSession(token) {
  if (!token) return false
  const h = sha(token)
  return settings.sessions.some((s) => s.h === h && s.exp > Date.now())
}
function revokeSession(token) {
  const h = sha(token)
  settings.sessions = settings.sessions.filter((s) => s.h !== h)
  saveSettings()
}

function isLocalReq(req) {
  const a = (req.socket && req.socket.remoteAddress) || ''
  const local = a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1'
  const h = req.headers || {}
  return local && !h['x-forwarded-for'] && !h['cf-connecting-ip'] && !h['x-real-ip']
}

function publicSettings() {
  const tok = settings.discordToken
  return {
    hasPassword: hasPassword(),
    passwordFromEnv: !settings.passwordHash && !!ENV_PASSWORD,
    discordSaved: !!tok,
    discordFromEnv: !tok && !!ENV_DISCORD_TOKEN,
    discordTail: tok ? tok.slice(-4) : '',
  }
}

// ---------- Penyimpanan riwayat ----------
let store = { chats: {}, messages: {} }
try { store = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')) } catch { /* mulai kosong */ }

let saveTimer
function save() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => fs.writeFile(HISTORY_FILE, JSON.stringify(store), () => {}), 500)
}

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }
function saveMedia(buffer, mime) {
  const name = crypto.randomBytes(16).toString('hex') + '.' + (EXT[mime] || 'jpg')
  fs.writeFileSync(path.join(MEDIA_DIR, name), buffer)
  return '/media/' + name
}

function startOfToday() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
function todayCount() {
  const t = startOfToday()
  let n = 0
  for (const list of Object.values(store.messages)) for (const m of list) if (m.ts >= t) n++
  return n
}

// ---------- Hub: dipakai adapter WhatsApp & Discord ----------
const clients = new Set()
const status = { discord: { state: 'off' }, whatsapp: { state: 'connecting' } }
const adapters = {}

function broadcast(obj) {
  const s = JSON.stringify(obj)
  for (const c of clients) if (c.authed && c.readyState === 1) c.send(s)
}

const hub = {
  setStatus(platform, state, extra = {}) {
    status[platform] = { state, ...extra }
    broadcast({ type: 'status', platform, status: status[platform] })
  },

  // Dipanggil adapter Discord saat token terbukti tidak valid: hapus token yang tersimpan.
  discordFailed(kind) {
    if (kind === 'token' && settings.discordToken) {
      settings.discordToken = ''
      saveSettings()
      broadcast({ type: 'settings', settings: publicSettings() })
    }
  },

  registerChat({ id, platform, name }) {
    const existing = store.chats[id]
    if (existing) {
      if (name && existing.name !== name) {
        existing.name = name
        save()
        broadcast({ type: 'chat', chat: existing })
      }
      return
    }
    store.chats[id] = { id, platform, name: name || id, lastTs: 0, preview: '' }
    save()
    broadcast({ type: 'chat', chat: store.chats[id] })
  },

  addMessage(m) {
    const list = store.messages[m.chatId] || (store.messages[m.chatId] = [])
    const id = m.id || crypto.randomUUID()
    if (list.some((x) => x.id === id)) return // sudah ada (gema dari pesan yang kita kirim)

    const chat = store.chats[m.chatId] ||
      (store.chats[m.chatId] = { id: m.chatId, platform: m.platform, name: m.chatName || m.chatId, lastTs: 0, preview: '' })
    if (m.chatName) chat.name = m.chatName

    const image = m.image ? saveMedia(m.image.buffer, m.image.mime) : null
    const msg = {
      id, chatId: m.chatId, platform: m.platform, from: m.from || '',
      text: m.text || '', image, ts: m.ts || Date.now(), self: !!m.self,
    }
    list.push(msg)
    if (list.length > MAX_PER_CHAT) list.splice(0, list.length - MAX_PER_CHAT)
    if (msg.ts >= chat.lastTs) {
      chat.lastTs = msg.ts
      chat.preview = (msg.text || (image ? '[gambar]' : '')).slice(0, 80)
    }
    save()
    broadcast({ type: 'message', chat, message: msg })
  },
}

// ---------- Adapter WhatsApp: menempel ke sock milik bot utama ----------
let sock = null
const waNames = {}  // jid -> nama tampilan
const waGroups = {} // jid grup -> nama grup

const waChatId = (jid) => 'whatsapp:' + jid
const numberOf = (jid) => String(jid || '').split('@')[0].split(':')[0]
const isPn = (jid) => !!jid && jid.endsWith('@s.whatsapp.net')
const skipJid = (jid) => !jid || jid.endsWith('@broadcast') || jid.endsWith('@newsletter')

async function waChatName(s, key, pushName) {
  const jid = key.remoteJid
  if (jid.endsWith('@g.us')) {
    if (waGroups[jid]) return waGroups[jid]
    try {
      const meta = await s.groupMetadata(jid)
      waGroups[jid] = meta.subject
      return meta.subject
    } catch { return 'Grup ' + numberOf(jid).slice(-6) }
  }
  if (!key.fromMe && pushName) waNames[jid] = pushName
  if (waNames[jid]) return waNames[jid]
  const pn = [key.remoteJid, key.remoteJidAlt].find(isPn)
  return pn ? '+' + numberOf(pn) : 'Kontak ' + numberOf(jid).slice(-4)
}

async function refreshWaGroups(s) {
  try {
    const groups = await s.groupFetchAllParticipating()
    for (const g of Object.values(groups || {})) {
      waGroups[g.id] = g.subject
      hub.registerChat({ id: waChatId(g.id), platform: 'whatsapp', name: g.subject })
    }
  } catch { /* abaikan */ }
}

async function handleWaMessages(s, messages) {
  for (const m of messages) {
    try {
      if (sock !== s) return
      const key = m.key
      const jid = key && key.remoteJid
      if (skipJid(jid) || !m.message) continue

      const content = m.message.ephemeralMessage?.message ||
        m.message.viewOnceMessage?.message ||
        m.message.viewOnceMessageV2?.message ||
        m.message

      let text = content.conversation ||
        content.extendedTextMessage?.text ||
        content.imageMessage?.caption ||
        content.videoMessage?.caption || ''
      let image = null

      if (content.imageMessage) {
        try {
          const buffer = await downloadMediaMessage(m, 'buffer', {}, { logger, reuploadRequest: s.updateMediaMessage })
          image = { buffer, mime: content.imageMessage.mimetype || 'image/jpeg' }
        } catch { text = (text + '\n[gambar]').trim() }
      } else if (content.videoMessage) text = (text + '\n[video]').trim()
      else if (content.audioMessage) text = '[pesan suara]'
      else if (content.documentMessage) text = ('[dokumen: ' + (content.documentMessage.fileName || 'tanpa nama') + ']\n' + text).trim()
      else if (content.stickerMessage) text = '[stiker]'

      if (!text && !image) continue // reaksi, protokol, dll.

      const fromMe = !!key.fromMe
      const isGroup = jid.endsWith('@g.us')
      const name = await waChatName(s, key, m.pushName)
      const participant = key.participant || m.participant
      if (isGroup && participant && !fromMe && m.pushName) waNames[participant] = m.pushName
      const groupSender = () => {
        if (waNames[participant]) return waNames[participant]
        const pn = [participant, key.participantAlt].find(isPn)
        return pn ? '+' + numberOf(pn) : 'Anggota'
      }

      const rawTs = m.messageTimestamp && m.messageTimestamp.toString ? m.messageTimestamp.toString() : m.messageTimestamp
      hub.addMessage({
        id: key.id,
        platform: 'whatsapp',
        chatId: waChatId(jid),
        chatName: name,
        from: fromMe ? 'Saya' : (isGroup ? groupSender() : name),
        text, image,
        ts: Number(rawTs) * 1000 || Date.now(),
        self: fromMe,
      })
    } catch (e) {
      console.error('[hub] gagal memproses pesan WhatsApp:', e.message)
    }
  }
}

// Dipanggil dari bot.js setiap kali sock bot utama dibuat (termasuk saat reconnect).
export function attachHubSock(s) {
  sock = s
  hub.setStatus('whatsapp', 'connecting')

  s.ev.on('messages.upsert', ({ messages }) => { handleWaMessages(s, messages) })
  s.ev.on('contacts.upsert', (list) => {
    for (const c of list || []) if (c.id && (c.name || c.notify)) waNames[c.id] = c.name || c.notify
  })
  s.ev.on('connection.update', ({ connection }) => {
    if (sock !== s) return
    if (connection === 'open') {
      hub.setStatus('whatsapp', 'connected', { account: numberOf(s.user && s.user.id) })
      refreshWaGroups(s)
    }
    if (connection === 'close') hub.setStatus('whatsapp', 'connecting')
  })
}

adapters.whatsapp = {
  async send(id, text, image) {
    if (!sock) throw new Error('Bot WhatsApp belum tersambung')
    const jid = id.replace(/^whatsapp:/, '')
    const sent = image
      ? await sock.sendMessage(jid, { image: image.buffer, caption: text || undefined })
      : await sock.sendMessage(jid, { text })
    return sent.key.id
  },
}

// ---------- Discord: dihubungkan dari web ----------
async function connectDiscord() {
  if (adapters.discord) {
    await adapters.discord.stop()
    adapters.discord = null
  }
  const token = settings.discordToken || ENV_DISCORD_TOKEN
  if (!token) {
    hub.setStatus('discord', 'off')
    return
  }
  adapters.discord = startDiscord(hub, token)
}

// ---------- Server web + WebSocket ----------
const app = express()
app.disable('x-powered-by')
app.use(express.static(path.join(DIR, 'public')))
app.use('/media', express.static(MEDIA_DIR, {
  maxAge: '7d',
  setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff'),
}))

const server = http.createServer(app)
const wss = new WebSocketServer({ server, maxPayload: 14 * 1024 * 1024 })
wss.on('error', () => {}) // wss meneruskan error server; sudah ditangani di server.on('error') pada startHub()

const sendTo = (ws, obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)) }
const delay = (ms) => new Promise((r) => setTimeout(r, ms))

function sendInit(ws) {
  const chats = Object.values(store.chats).sort((a, b) => b.lastTs - a.lastTs)
  sendTo(ws, { type: 'init', chats, status, settings: publicSettings(), stats: { today: todayCount() } })
}

function grant(ws, token) {
  ws.authed = true
  ws.token = token
  sendTo(ws, { type: 'session', token })
  sendInit(ws)
}

function wipeHistory() {
  store = { chats: {}, messages: {} }
  save()
  try {
    for (const f of fs.readdirSync(MEDIA_DIR)) fs.unlinkSync(path.join(MEDIA_DIR, f))
  } catch { /* abaikan */ }
  if (adapters.discord && adapters.discord.refresh) adapters.discord.refresh()
  if (sock) refreshWaGroups(sock)
}

wss.on('connection', (ws, req) => {
  ws.authed = false
  ws.fails = 0
  ws.token = null
  ws.local = isLocalReq(req)
  clients.add(ws)
  sendTo(ws, { type: 'auth_required', mode: hasPassword() ? 'login' : (ws.local ? 'setup' : 'blocked') })

  ws.on('close', () => clients.delete(ws))
  ws.on('error', () => clients.delete(ws))

  ws.on('message', async (raw) => {
    let d
    try { d = JSON.parse(raw) } catch { return }
    const ok = (message) => sendTo(ws, { type: 'ok', message })
    const fail = (message) => sendTo(ws, { type: 'error', message })

    // ----- Belum masuk: hanya login atau pembuatan kata sandi pertama -----
    if (!ws.authed) {
      if (d.type === 'setup') {
        if (hasPassword()) return fail('Kata sandi sudah dibuat. Silakan masuk.')
        if (!ws.local) return sendTo(ws, { type: 'auth_failed', reason: 'blocked' })
        const pw = String(d.password || '')
        if (pw.length < 6) return fail('Kata sandi minimal 6 karakter.')
        settings.passwordHash = hashPassword(pw)
        return grant(ws, newSession())
      }
      if (d.type === 'auth') {
        if (d.token && validSession(String(d.token))) return grant(ws, String(d.token))
        if (d.password && checkPassword(d.password)) return grant(ws, newSession())
        await delay(450)
        sendTo(ws, { type: 'auth_failed', reason: d.token && !d.password ? 'expired' : 'wrong' })
        if (++ws.fails >= 5) ws.close()
      }
      return
    }

    // ----- Sudah masuk -----
    switch (d.type) {
      case 'open':
        sendTo(ws, { type: 'history', chatId: d.chatId, messages: store.messages[d.chatId] || [] })
        break

      case 'send': {
        const chat = store.chats[d.chatId]
        const adapter = chat && adapters[chat.platform]
        if (!adapter) return fail('Chat tidak ditemukan atau layanannya belum tersambung.')
        const text = String(d.text || '').trim()
        let image = null
        if (d.image && d.image.data) {
          if (!EXT[d.image.mime]) return fail('Format gambar tidak didukung (PNG, JPG, GIF, WebP).')
          const buffer = Buffer.from(d.image.data, 'base64')
          if (buffer.length > MAX_IMAGE_BYTES) return fail('Gambar terlalu besar (maksimal 8 MB).')
          image = { buffer, mime: d.image.mime }
        }
        if (!text && !image) return
        try {
          const id = await adapter.send(chat.id, text, image)
          hub.addMessage({ id, platform: chat.platform, chatId: chat.id, chatName: chat.name, from: 'Saya', text, image, ts: Date.now(), self: true })
        } catch (e) {
          fail('Gagal mengirim: ' + e.message)
        }
        break
      }

      case 'discord_connect': {
        const token = String(d.token || '').trim()
        if (!/^[\w.\-]{30,120}$/.test(token)) return fail('Format token tidak benar. Salin token lengkap dari menu Bot di Developer Portal.')
        settings.discordToken = token
        saveSettings()
        broadcast({ type: 'settings', settings: publicSettings() })
        await connectDiscord()
        break
      }

      case 'discord_retry':
        await connectDiscord()
        break

      case 'discord_disconnect':
        settings.discordToken = ''
        saveSettings()
        broadcast({ type: 'settings', settings: publicSettings() })
        await connectDiscord()
        ok('Discord diputus dan token dihapus dari perangkat ini.')
        break

      case 'set_password': {
        if (hasPassword() && !checkPassword(d.current)) return fail('Kata sandi saat ini salah.')
        const next = String(d.next || '')
        if (next.length < 6) return fail('Kata sandi baru minimal 6 karakter.')
        settings.passwordHash = hashPassword(next)
        settings.sessions = []
        const token = newSession()
        ws.token = token
        sendTo(ws, { type: 'session', token })
        for (const c of clients) if (c !== ws) c.close()
        broadcast({ type: 'settings', settings: publicSettings() })
        ok('Kata sandi diperbarui. Perangkat lain perlu masuk ulang.')
        break
      }

      case 'logout':
        if (ws.token) revokeSession(ws.token)
        ws.authed = false
        ws.token = null
        sendTo(ws, { type: 'auth_required', mode: 'login' })
        break

      case 'clear_history':
        wipeHistory()
        for (const c of clients) if (c.authed) sendInit(c)
        ok('Riwayat chat dihapus.')
        break
    }
  })
})

// Dipanggil dari index.js satu kali.
let started = false
export function startHub() {
  if (started) return
  started = true
  if (process.env.HUB_ENABLED === 'false') {
    console.log('[hub] dinonaktifkan (HUB_ENABLED=false)')
    return
  }
  connectDiscord().catch((e) => console.error('[hub] Discord gagal dimulai:', e.message))

  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') console.error(`[hub] port ${PORT} sudah dipakai program lain. Isi HUB_PORT=3001 (atau angka lain) di .env. Bot tetap berjalan tanpa Chat Hub.`)
    else console.error('[hub] server gagal berjalan:', e.message)
  })
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[hub] Chat Hub aktif di http://localhost:${PORT}`)
    if (!hasPassword()) console.log('[hub] Buka alamat itu di HP ini untuk membuat kata sandi pertama.')
  })
}
