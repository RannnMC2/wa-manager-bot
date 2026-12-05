// ============================================================
//  ai.js - pemanggilan AI (Llama/Gemini/Groq format OpenAI, atau Claude)
// ============================================================
import { CFG, DEFAULT_SYSTEM } from './lib.js'

export const histories = new Map() // kunci chat -> [{ role, content }]
const EMPTY_ANSWER = '(tidak ada jawaban)'

async function assertOk(res, name) {
  if (res.ok) return
  const body = (await res.text()).slice(0, 200)
  throw new Error(`API ${name} error ${res.status}: ${body}`)
}

async function callOpenAICompat(messages, system, maxTokens) {
  const { url, key, model } = CFG.ai.llama
  if (!key) throw new Error('LLAMA_API_KEY belum diisi di .env')
  const res = await fetch(`${url}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.95,
      max_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, ...messages],
    }),
  })
  await assertOk(res, 'AI')
  const data = await res.json()
  return data.choices?.[0]?.message?.content?.trim() || EMPTY_ANSWER
}

async function callClaude(messages, system, maxTokens) {
  const { key, model } = CFG.ai.claude
  if (!key) throw new Error('CLAUDE_API_KEY belum diisi di .env')
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: maxTokens, system, messages }),
  })
  await assertOk(res, 'Claude')
  const data = await res.json()
  const text = data.content?.filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
  return text || EMPTY_ANSWER
}

/** Tanya AI. Riwayat hanya disimpan kalau panggilan berhasil. */
export async function askAI({ key, prompt, vip, system = DEFAULT_SYSTEM, remember = false }) {
  const past = remember ? histories.get(key) || [] : []
  const messages = [...past, { role: 'user', content: prompt }].slice(-(vip ? 20 : 6))
  while (messages.length && messages[0].role !== 'user') messages.shift() // Claude: harus mulai dari user

  const maxTokens = vip ? 1500 : 600
  const call = CFG.ai.provider === 'claude' ? callClaude : callOpenAICompat
  const answer = toWhatsApp(await call(messages, system + " " + (process.env.BOT_CREATOR_NOTE || ""), maxTokens))

  if (remember) {
    histories.set(key, [...messages, { role: 'assistant', content: answer }])
    if (histories.size > 500) histories.delete(histories.keys().next().value)
  }
  return answer
}

/** Pola umum untuk perintah AI: cek limit -> "mengetik" -> jawab. */
export async function aiReply(ctx, { prompt, system, key, remember = false, vip = ctx.vip }) {
  if (!(await ctx.useLimit())) return
  await ctx.sock.sendPresenceUpdate('composing', ctx.chat)
  await ctx.reply(await askAI({ key, prompt, vip, system, remember }))
}

function toWhatsApp(text) {
  return text.replace(/^#{1,6}\s*(.+)$/gm, '*$1*').replace(/\*\*(.+?)\*\*/g, '*$1*')
}

// END ai.js
