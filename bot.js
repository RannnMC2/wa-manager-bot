import express from 'express'
import cors from 'cors'
app.use(cors());
import { attachHubSock } from './hub/index.js'
// ============================================================
//  bot.js - satu "bot" = satu koneksi WhatsApp
//  Dipakai oleh bot utama (index.js) dan sub-bot (subbot.js)
// ============================================================
import fs from 'fs'
import pino from 'pino'
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys'
import { CFG, Users, saveDB, numOf, unwrap, getText, getQuotedText, send, sentIds, resolveSender } from './lib.js'
import { registry } from './registry.js'
import { isBotOff } from './botswitch.js'
import { registerWelcome } from './welcome.js'
import { isSelfMode } from './mode.js'
import { checkMuted } from './moderation.js'
import { replyUnknown } from './suggest.js'
import './cmd-user.js'
import './cmd-admin.js'
import './cmd-text.js'
import './cmd-media.js'
import './cmd-soundsticker.js'
import './cmd-lagu.js'
import './cmd-music.js'
import './cmd-image.js'
import './game-quiz.js'

export const mainRef = { sock: null } // koneksi bot utama (untuk mengirim pemberitahuan)
export const bots = new Map() // nomor -> pengendali sub-bot yang sedang berjalan

// ---------- PENANGAN PESAN ----------
const lastUse = new Map() // nomor -> waktu perintah terakhir (cooldown)
const claimed = new Set() // pesan yang sudah dijawab satu bot, supaya tidak dijawab dua kali
const JADIBOT_FOOTER = `\n\n🤖 _Jadibot • ${CFG.botName}_` // tanda di setiap balasan sub-bot

function claim(msg) {
  const key = msg.key.remoteJid + ':' + msg.key.id
  if (claimed.has(key)) return false
  claimed.add(key)
  if (claimed.size > 500) claimed.delete(claimed.values().next().value)
  return true
}

const isGroupAdmin = (meta, sender) =>
  Boolean(meta.participants.find(p => numOf(p.id) === sender || numOf(p.phoneNumber) === sender)?.admin)

async function handleMessage(sock, msg, isMain) {
  if (!msg?.message || msg.key.remoteJid === 'status@broadcast') return
  if (sentIds.has(msg.key.id)) return // balasan bot sendiri
  if (Date.now() / 1000 - Number(msg.messageTimestamp || 0) > 60) return // abaikan pesan lama

  const m = unwrap(msg.message)
  if (await checkMuted(sock, msg)) return
  const text = getText(m)
  if (!text.startsWith(CFG.prefix)) return

  const [rawName, ...argsArr] = text.slice(CFG.prefix.length).trim().split(/\s+/)
  const def = registry.get(rawName.toLowerCase())

  const chat = msg.key.remoteJid
  const isGroup = chat.endsWith('@g.us')
  const sender = resolveSender(sock, msg, isGroup)
  if (Users.isBanned(sender)) return

  const owner = Users.isOwner(sender)
  if (isSelfMode() && !owner && !msg.key.fromMe) return // mode self: hanya owner / akun bot itu sendiri
  if (!claim(msg)) return // sudah dijawab bot lain (misalnya sub-bot di grup yang sama)

  const vip = Users.isVip(sender)
  const reply = t => send(sock, chat, { text: isMain ? t : t + JADIBOT_FOOTER }, { quoted: msg })

  // Cooldown anti-spam
  const now = Date.now()
  if (now - (lastUse.get(sender) ?? 0) < (vip ? CFG.cooldownMs.vip : CFG.cooldownMs.free)) return
  lastUse.set(sender, now)
  if (!def) return replyUnknown(rawName, reply)

  // Cek izin
  if (def.owner && !owner) return reply('⛔ Perintah ini khusus owner.')
  if (def.vip && !vip) return reply('👑 Fitur ini khusus VIP. Hubungi owner untuk upgrade.')
  if ((def.group || def.admin) && !isGroup) return reply('⛔ Perintah ini hanya bisa dipakai di grup.')

  const ctx = {
    sock, msg, chat, isGroup, sender, owner, vip, reply,
    args: argsArr.join(' '),
    argsArr,
    quoted: getQuotedText(m),
    meta: null,
    async useLimit() {
      const usage = Users.usage(sender)
      const max = Users.limit(sender)
      if (usage.count >= max) {
        await reply(`⛔ Limit harian habis (${usage.count}/${max}).\nUpgrade ke 👑 VIP untuk limit lebih besar.`)
        return false
      }
      usage.count++
      saveDB()
      return true
    },
  }

  try {
    if (def.group || def.admin) {
      ctx.meta = await sock.groupMetadata(chat)
      if (def.admin && !owner && !isGroupAdmin(ctx.meta, sender)) return reply('⛔ Hanya admin grup.')
    }
    await def.run(ctx)
  } catch (e) {
    console.error(`Error pada perintah "${def.name}":`, e)
    await reply('⚠️ Terjadi error: ' + e.message)
  }
}

// ---------- KONEKSI ----------
/**
 * Menjalankan satu koneksi WhatsApp.
 *  isMain  : true untuk bot utama (otomatis jadi owner, ada sambutan anggota baru)
 *  onCode  : dipanggil dengan kode pairing
 *  onOpen  : dipanggil sekali saat pertama kali online
 *  onClosed: dipanggil dengan alasan saat bot berhenti total (sub-bot saja)
 */
export async function createBot({ number, sessionDir, isMain = false, onCode, onOpen, onClosed }) {
  let stopped = false
  let opened = false
  let current = null
  const startedAt = Date.now()
  const cleanup = () => fs.rmSync(sessionDir, { recursive: true, force: true })

  const finish = reason => {
    if (stopped) return
    stopped = true
    bots.delete(number)
    cleanup()
    onClosed?.(reason)
  }

  const connect = async () => {
    const { state, saveCreds } = await useMultiFileAuthState(sessionDir)
    const { version } = await fetchLatestBaileysVersion()
    const sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: ['Ubuntu', 'Chrome', '20.0.04'],
    })
    current = sock
    if (isMain) mainRef.sock = sock

    // Login dengan kode pairing (tanpa QR)
    if (!sock.authState.creds.registered) {
      setTimeout(async () => {
        if (stopped) return
        try {
          onCode?.(await sock.requestPairingCode(number))
        } catch (e) {
          console.error('Gagal meminta kode pairing:', e.message)
          if (!isMain) finish('gagal meminta kode pairing')
        }
      }, 3000)
    }

    sock.ev.on('creds.update', saveCreds)
    if (isMain) registerWelcome(sock)

    if (isMain) attachHubSock(sock) // Chat Hub
    sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
      if (stopped || sock !== current) return
      if (connection === 'open') {
        const me = numOf(sock.user?.id)
        if (isMain && me && !CFG.owners.includes(me)) CFG.owners.push(me) // pemilik akun bot utama jadi owner
        console.log(`✅ ${isMain ? CFG.botName : 'Sub-bot'} online sebagai ${me}`)
        if (!opened) {
          opened = true
          onOpen?.(me)
        }
      }
      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode
        if (code === 405) { console.log("❌ WhatsApp menolak versi Baileys ini (405). Update Baileys lalu jalankan lagi."); if (!isMain) finish("versi Baileys ditolak"); if (isMain) setInterval(() => {}, 3600000); return }
        if (code === DisconnectReason.loggedOut) {
          console.log(`❌ ${number}: sesi tidak valid / logout.`)
          if (!isMain) return finish('logout')
          cleanup() // bot utama: hapus sesi lalu minta kode baru
        } else if (!isMain && !sock.authState.creds.registered) {
          return finish('kode pairing kedaluwarsa')
        } else {
          console.log(`🔄 ${number}: terputus (${code ?? 'tidak diketahui'}), menyambung ulang...`)
        }
        setTimeout(() => {
          if (!stopped) connect().catch(e => console.error('Gagal menyambung ulang:', e.message))
        }, 5000)
      }
    })

    sock.ev.on('messages.upsert', ({ messages }) => {
      for (const msg of messages) handleMessage(sock, msg, isMain).catch(e => console.error('Error handler:', e))
    })
  }

  const controller = {
    number,
    startedAt,
    async stop() {
      if (stopped) return
      stopped = true
      bots.delete(number)
      try {
        await current?.logout()
      } catch {
        try {
          current?.end(undefined)
        } catch {}
      }
      cleanup()
      onClosed?.('dihentikan')
    },
  }
  if (!isMain) bots.set(number, controller)
  await connect()
  return controller
}

// Tambahkan kode ini di bagian paling bawah file bot.js kamu
const app = express();
const PORT = process.env.PORT || 3002;

app.get('/status', (req, res) => {
    res.status(200).json({ status: 'online', message: 'Bot aktif!' });
});

app.listen(PORT, () => {
    console.log(`Server web berjalan di port ${PORT}`);
});

// END bot.js

