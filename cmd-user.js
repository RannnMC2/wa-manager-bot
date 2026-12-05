// ============================================================
//  cmd-user.js - perintah Tools, AI, dan VIP
// ============================================================
import { CFG, Users, formatUptime } from './lib.js'
import { histories, aiReply } from './ai.js'
import { command, buildMenu } from './registry.js'

// ---------- Tools ----------
command({
  name: 'menu', aliases: ['help'], category: 'Tools', desc: 'tampilkan menu',
  run: ctx => ctx.reply(buildMenu(ctx)),
})

command({
  name: 'ping', category: 'Tools', desc: 'cek bot aktif',
  run: ctx => ctx.reply(`🏓 Pong!\nUptime: ${formatUptime(process.uptime())}`),
})

command({
  name: 'cekvip', category: 'Tools', desc: 'status VIP dan limit',
  run: ctx =>
    ctx.reply(
      `Status: ${ctx.vip ? '👑 VIP' : '🆓 Free'}\nSisa VIP: ${Users.vipLeft(ctx.sender)}\n` +
        `Limit: ${Users.usage(ctx.sender).count}/${Users.limit(ctx.sender)} hari ini`
    ),
})

command({
  name: 'owner', category: 'Tools', desc: 'kontak owner',
  run: ctx => ctx.reply(`👑 Owner:\n${CFG.owners.map(o => 'wa.me/' + o).join('\n') || '-'}`),
})

// ---------- AI ----------
command({
  name: 'ai', aliases: ['tanya'], category: 'AI', usage: '<pertanyaan>', desc: 'tanya AI',
  run: ctx => {
    if (!ctx.args) return ctx.reply(`Contoh: ${CFG.prefix}ai apa itu black hole?`)
    return aiReply(ctx, { prompt: ctx.args, key: `${ctx.chat}:${ctx.sender}`, remember: true })
  },
})

command({
  name: 'ringkas', category: 'AI', usage: '<teks>', desc: 'ringkas teks atau pesan yang di-reply',
  run: ctx => {
    const src = ctx.args || ctx.quoted
    if (!src) return ctx.reply(`Contoh: ${CFG.prefix}ringkas <teks> (atau reply sebuah pesan)`)
    return aiReply(ctx, { prompt: `Ringkas teks berikut dalam poin-poin singkat:\n\n${src}` })
  },
})

command({
  name: 'translate', aliases: ['tr'], category: 'AI', usage: '<bahasa> <teks>', desc: 'terjemahkan',
  run: ctx => {
    const [lang, ...rest] = ctx.argsArr
    const text = rest.join(' ') || ctx.quoted
    if (!lang || !text) return ctx.reply(`Contoh: ${CFG.prefix}translate inggris selamat pagi`)
    return aiReply(ctx, { prompt: `Terjemahkan ke bahasa ${lang}. Hanya berikan hasil terjemahan:\n\n${text}` })
  },
})

command({
  name: 'code', category: 'AI', usage: '<permintaan>', desc: 'bantuan menulis kode',
  run: ctx => {
    if (!ctx.args) return ctx.reply(`Contoh: ${CFG.prefix}code buat fungsi fibonacci di python`)
    return aiReply(ctx, {
      prompt: ctx.args,
      system: 'Kamu programmer senior. Berikan kode dalam blok kode dengan penjelasan singkat.',
    })
  },
})

command({
  name: 'reset', category: 'AI', desc: 'hapus memori percakapan AI',
  run: ctx => {
    const prefix = `${ctx.chat}:${ctx.sender}`
    for (const k of histories.keys()) if (k.startsWith(prefix)) histories.delete(k)
    return ctx.reply('🧹 Memori percakapan AI direset.')
  },
})

// ---------- VIP ----------
command({
  name: 'vipai', category: 'VIP', vip: true, usage: '<pertanyaan>', desc: 'AI mode mendalam',
  run: ctx => {
    if (!ctx.args) return ctx.reply(`Contoh: ${CFG.prefix}vipai jelaskan relativitas secara detail`)
    return aiReply(ctx, {
      prompt: ctx.args,
      key: `${ctx.chat}:${ctx.sender}:vip`,
      remember: true,
      system: 'Kamu pakar yang memberi jawaban mendalam, terstruktur, dengan contoh. Gunakan bahasa pengguna.',
    })
  },
})

command({
  name: 'persona', category: 'VIP', vip: true, usage: '<peran> | <pertanyaan>', desc: 'AI dengan peran tertentu',
  run: ctx => {
    const [role, ...q] = ctx.args.split('|')
    const question = q.join('|').trim()
    if (!role.trim() || !question) return ctx.reply(`Contoh: ${CFG.prefix}persona guru matematika | jelaskan integral`)
    return aiReply(ctx, {
      prompt: question,
      key: `${ctx.chat}:${ctx.sender}:persona`,
      remember: true,
      system: `Berperan sebagai ${role.trim()}. Jawab sesuai peran itu.`,
    })
  },
})

// END cmd-user.js
