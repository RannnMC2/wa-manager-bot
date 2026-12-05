// ============================================================
//  cmd-lagu.js - cari lagu populer dari berbagai artis
//    lagu   : cari lagu (katalog Deezer, tanpa API key)
//    dengar : kirim sampul + cuplikan resmi 30 detik + tautan ke
//             Deezer, Spotify, YouTube Music, Apple Music, SoundCloud
//  Lagu utuh tidak dikirim lewat bot; pendengar diarahkan ke platform resmi.
// ============================================================
import { CFG, send } from './lib.js'
import { command } from './registry.js'

const results = new Map() // "chat:pengirim" -> { list, time }
const mmss = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

async function searchDeezer(query) {
  const res = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=5`, {
    signal: AbortSignal.timeout(15000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.error) throw new Error('Pencarian lagu gagal: ' + (data.error?.message || res.status))
  return (data.data || []).slice(0, 5)
}

async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

// Tautan pencarian ke tiap platform (selalu bisa dibuka, tanpa API tambahan)
function platformLinks(track) {
  const q = encodeURIComponent(`${track.artist?.name ?? ''} ${track.title}`.trim())
  return [
    ['Deezer', track.link],
    ['Spotify', `https://open.spotify.com/search/${q}`],
    ['YouTube Music', `https://music.youtube.com/search?q=${q}`],
    ['Apple Music', `https://music.apple.com/search?term=${q}`],
    ['SoundCloud', `https://soundcloud.com/search?q=${q}`],
  ].filter(([, url]) => url)
}

command({
  name: 'lagu', aliases: ['song'], category: 'Tools', usage: '<judul/artis>', desc: 'cari lagu dari artis mana pun',
  run: async ctx => {
    const p = CFG.prefix
    if (!ctx.args) return ctx.reply(`Contoh: ${p}lagu tulus pamit`)
    const list = await searchDeezer(ctx.args)
    if (!list.length) return ctx.reply('Lagu tidak ditemukan. Coba tulis judul dan nama artisnya.')
    results.set(`${ctx.chat}:${ctx.sender}`, { list, time: Date.now() })
    const lines = list.map((t, i) => `${i + 1}. *${t.title}* - ${t.artist?.name ?? '?'} (${mmss(Number(t.duration) || 0)})`)
    return ctx.reply(`🎧 *Hasil pencarian*\n${lines.join('\n')}\n\nKetik *${p}dengar <nomor>* untuk cuplikan dan tautan ke platform musik.`)
  },
})

command({
  name: 'dengar', category: 'Tools', usage: '<nomor>', desc: 'cuplikan 30 detik + tautan platform musik',
  run: async ctx => {
    const p = CFG.prefix
    const saved = results.get(`${ctx.chat}:${ctx.sender}`)
    if (!saved || Date.now() - saved.time > 10 * 60 * 1000) return ctx.reply(`Cari lagu dulu dengan *${p}lagu <judul>*`)
    const track = saved.list[parseInt(ctx.args) - 1]
    if (!track) return ctx.reply(`Pilih nomor 1 sampai ${saved.list.length}.`)

    const links = platformLinks(track).map(([name, url]) => `• ${name}: ${url}`).join('\n')
    const caption =
      `🎧 *${track.title}*\n👤 ${track.artist?.name ?? '-'}\n💿 ${track.album?.title ?? '-'}\n⏱ ${mmss(Number(track.duration) || 0)}\n\n` +
      `🔗 *Dengarkan lagu utuh di:*\n${links}\n\n_Cuplikan 30 detik dari Deezer._`

    // Sampul + keterangan (kalau sampul gagal diambil, kirim teks saja)
    try {
      const image = await download(track.album.cover_big || track.album.cover_medium)
      await send(ctx.sock, ctx.chat, { image, caption }, { quoted: ctx.msg })
    } catch {
      await ctx.reply(caption)
    }

    if (!track.preview) return ctx.reply('Lagu ini tidak punya cuplikan. Gunakan tautan di atas untuk mendengarkan.')
    const audio = await download(track.preview)
    return send(ctx.sock, ctx.chat, { audio, mimetype: 'audio/mpeg', fileName: `${track.title} (cuplikan).mp3` }, { quoted: ctx.msg })
  },
})

// END cmd-lagu.js
