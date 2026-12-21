import type { Campaign, ChatResult } from '../shared/types.ts'
import { cleanProposal } from '../shared/campaign.ts'
import { SCHEMA, systemPrompt, partialReply } from './prompt.ts'

const HOST = 'http://127.0.0.1:11434'
let controller: AbortController | null = null

async function call(path: string, init?: RequestInit): Promise<Response> {
  let res: Response
  try {
    res = await fetch(HOST + path, init)
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new Error('Could not reach Ollama. Make sure the Ollama app is running.')
  }
  if (!res.ok) throw new Error(`Ollama: ${(await res.text()).slice(0, 300)}`)
  return res
}

export async function listModels(): Promise<string[]> {
  const data = (await (await call('/api/tags')).json()) as { models: Array<{ name: string }> }
  return data.models.map(m => m.name)
}

export const stop = () => controller?.abort()

export async function chat(model: string, c: Campaign, message: string, onReply: (s: string) => void): Promise<ChatResult> {
  controller = new AbortController()
  const show = (await (await call('/api/show', { method: 'POST', body: JSON.stringify({ model }) })).json()) as { capabilities?: string[] }
  const caps = show.capabilities ?? []
  const images = c.sources.flatMap(s => (s.image ? [s.image] : []))
  const { text, truncated } = systemPrompt(c)
  const warnings: string[] = []
  if (truncated) warnings.push('Your uploads are long, so the model only saw the first part of them.')
  if (images.length && !caps.includes('vision')) warnings.push(`${model} cannot read images, so they were skipped.`)

  const res = await call('/api/chat', {
    method: 'POST',
    signal: controller.signal,
    body: JSON.stringify({
      model,
      stream: true,
      format: SCHEMA,
      ...(caps.includes('thinking') ? { think: false } : {}),
      options: { num_ctx: 16384, num_predict: 4096, temperature: 0.8 },
      messages: [
        { role: 'system', content: text },
        ...c.chat.slice(-8),
        { role: 'user', content: message, ...(images.length && caps.includes('vision') ? { images } : {}) }
      ]
    })
  })

  let buffer = '', json = '', shown = '', done = ''
  const decoder = new TextDecoder()
  const take = (line: string) => {
    if (!line.trim()) return
    const part = JSON.parse(line)
    if (part.error) throw new Error(`Ollama: ${part.error}`)
    if (part.done) done = part.done_reason ?? 'stop'
    json += part.message?.content ?? ''
    const reply = partialReply(json)
    if (reply !== shown) onReply((shown = reply))
  }
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop()!
    lines.forEach(take)
  }
  take(buffer)

  let parsed: any
  try {
    parsed = JSON.parse(json)
  } catch {
    if (!shown) throw new Error('The model did not return a usable answer. Try again or pick another model.')
    warnings.push(done === 'length' ? 'The answer was cut off, so no map changes were kept. Ask for something smaller.' : 'No map changes could be read from this answer.')
    parsed = { reply: shown }
  }
  const covered = Array.isArray(parsed.covered) ? parsed.covered.filter((x: unknown) => typeof x === 'string') : []
  return { reply: String(parsed.reply ?? shown), covered, proposal: cleanProposal(parsed), warning: warnings.join(' ') || undefined }
}
