import { Client, GatewayIntentBits, Partials, ChannelType, PermissionFlagsBits } from 'discord.js'

const TEXT_TYPES = [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.PublicThread, ChannelType.PrivateThread]
// Izin untuk link undangan: View Channels + Send Messages + Attach Files + Read Message History
const INVITE_PERMISSIONS = 1024 + 2048 + 32768 + 65536

// Dipanggil dari hub saat pengguna memasukkan token di web. Mengembalikan { send, stop }.
export function startDiscord(hub, token) {
  let stopped = false
  hub.setStatus('discord', 'connecting')

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.DirectMessages,
      GatewayIntentBits.MessageContent,
    ],
    partials: [Partials.Channel],
  })

  const chatId = (channelId) => 'discord:' + channelId

  function describe(channel) {
    if (channel.isDMBased()) {
      const who = channel.recipient ? channel.recipient.globalName || channel.recipient.username : 'DM'
      return 'DM: ' + who
    }
    const guild = channel.guild ? channel.guild.name : ''
    return (guild ? guild + ' / ' : '') + '#' + channel.name
  }

  function registerVisibleChannels() {
    let count = 0
    for (const guild of client.guilds.cache.values()) {
      for (const channel of guild.channels.cache.values()) {
        if (!TEXT_TYPES.includes(channel.type)) continue
        const perms = channel.permissionsFor(client.user)
        if (!perms || !perms.has(PermissionFlagsBits.ViewChannel) || !perms.has(PermissionFlagsBits.SendMessages)) continue
        hub.registerChat({ id: chatId(channel.id), platform: 'discord', name: describe(channel) })
        count++
      }
    }
    return count
  }

  function reportConnected() {
    if (stopped) return
    const channels = registerVisibleChannels()
    hub.setStatus('discord', 'connected', {
      account: client.user.tag,
      guilds: client.guilds.cache.size,
      channels,
      invite: `https://discord.com/oauth2/authorize?client_id=${client.user.id}&scope=bot&permissions=${INVITE_PERMISSIONS}`,
    })
  }

  client.once('ready', reportConnected)
  client.on('channelCreate', reportConnected)
  client.on('guildCreate', reportConnected)
  client.on('guildDelete', reportConnected)

  client.on('messageCreate', async (message) => {
    if (stopped) return
    try {
      const channel = message.channel
      if (!channel.isDMBased() && !TEXT_TYPES.includes(channel.type)) return

      let text = message.content || ''
      let image = null

      for (const att of message.attachments.values()) {
        if (!image && att.contentType && att.contentType.startsWith('image/') && att.size < 8 * 1024 * 1024) {
          try {
            const res = await fetch(att.url)
            image = { buffer: Buffer.from(await res.arrayBuffer()), mime: att.contentType.split(';')[0] }
          } catch {
            text += `\n[gambar: ${att.name}]`
          }
        } else {
          text += `\n[lampiran: ${att.name}]`
        }
      }
      if (message.stickers && message.stickers.size) text += '\n[stiker]'
      text = text.trim()
      if (!text && !image) return

      const self = message.author.id === client.user.id
      hub.addMessage({
        id: message.id,
        platform: 'discord',
        chatId: chatId(channel.id),
        chatName: describe(channel),
        from: self ? 'Saya' : message.member?.displayName || message.author.globalName || message.author.username,
        text,
        image,
        ts: message.createdTimestamp,
        self,
      })
    } catch (e) {
      console.error('[hub/discord] gagal memproses pesan:', e.message)
    }
  })

  client.on('error', (e) => console.error('[hub/discord]', e.message))
  client.on('shardDisconnect', () => { if (!stopped) hub.setStatus('discord', 'connecting') })
  client.on('shardResume', reportConnected)

  client.login(token).catch((e) => {
    if (stopped) return
    const msg = String((e && (e.code || e.message)) || e) + ' ' + String((e && e.message) || '')
    let note = 'Gagal masuk ke Discord: ' + ((e && e.message) || 'penyebab tidak diketahui')
    let kind = 'other'
    if (/TokenInvalid|invalid token|An invalid token/i.test(msg)) {
      note = 'Token tidak valid. Salin ulang token dari menu Bot di Discord Developer Portal.'
      kind = 'token'
    } else if (/DisallowedIntents|disallowed intents/i.test(msg)) {
      note = 'Message Content Intent belum aktif. Aktifkan di Developer Portal > Bot > Privileged Gateway Intents, simpan, lalu coba lagi.'
      kind = 'intent'
    }
    console.error('[hub/discord] login gagal:', note)
    hub.setStatus('discord', 'error', { note, kind })
    if (kind === 'token' && hub.discordFailed) hub.discordFailed(kind)
  })

  return {
    async stop() {
      stopped = true
      try { await client.destroy() } catch { /* abaikan */ }
    },
    refresh: reportConnected,
    async send(id, text, image) {
      const channel = await client.channels.fetch(id.replace(/^discord:/, ''))
      if (!channel || !channel.isTextBased()) throw new Error('Channel tidak ditemukan')
      const payload = {}
      if (text) payload.content = text
      if (image) payload.files = [{ attachment: image.buffer, name: 'gambar.' + (image.mime.split('/')[1] || 'jpg') }]
      const sent = await channel.send(payload)
      return sent.id
    },
  }
}
