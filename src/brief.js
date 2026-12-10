import { geminiHop } from './client.js'
import { loadPolarizConfig } from './config.js'
import { requireStepAuth, resolveStep } from './engines.js'

const SLIDE_FIELDS = ['kicker', 'title', 'body', 'imagePrompt']

export function normalizeColor(value) {
  const raw = String(value ?? '').trim()
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw)
  if (!match) {
    throw new Error(`cor inválida: ${value} (esperado #RGB ou #RRGGBB)`)
  }
  const hex = match[1]
  if (hex.length === 3) {
    return `#${hex
      .split('')
      .map((ch) => `${ch}${ch}`)
      .join('')}`.toLowerCase()
  }
  return `#${hex.toLowerCase()}`
}

function requireText(label, value) {
  const text = String(value ?? '').trim()
  if (!text) throw new Error(`${label} obrigatório: ${value}`)
  return text
}

function parseJsonPayload(text) {
  const trimmed = String(text).trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const raw = fenced ? fenced[1].trim() : trimmed
  try {
    return JSON.parse(raw)
  } catch {
    throw new Error(`JSON Gemini inválido: ${raw.slice(0, 80)}`)
  }
}

function compactSlide(raw, fallbackIndex) {
  const index = Number(raw?.index) || fallbackIndex
  const slide = { index }
  for (const field of SLIDE_FIELDS) {
    const text = String(raw?.[field] ?? '').trim()
    if (!text) throw new Error(`slide ${index} sem ${field}: ${raw?.[field]}`)
    slide[field] = text
  }
  return slide
}

/** Validate Gemini JSON into 6 slides.
 * @example parseBrief({ title: 'A', caption: 'B', slides: […] })
 */
export function parseBrief(payload) {
  const source = payload && typeof payload === 'object' ? payload : {}
  const slidesIn = Array.isArray(source.slides) ? source.slides : []
  if (slidesIn.length !== 6) {
    throw new Error(`slides deve ter 6 itens: ${slidesIn.length}`)
  }
  const slides = slidesIn.map((slide, i) => compactSlide(slide, i + 1))
  slides.sort((a, b) => a.index - b.index)
  return {
    title: requireText('title', source.title),
    caption: requireText('caption', source.caption),
    slides,
  }
}

/** Prompt that forces PT-BR copy and English scene-only imagePrompt.
 * @example buildBriefPrompt({ prompt: '…', name: 'Hora Solar', color: '#003B32' })
 */
export function buildBriefPrompt({ prompt, name, color }) {
  return [
    'You write Instagram carousel copy for a Brazilian brand.',
    `Brand name: ${name}. Brand color: ${color}.`,
    'Return JSON only with keys title, caption, slides.',
    'slides must have exactly 6 items.',
    'Each slide: index (1-6), kicker, title, body, imagePrompt.',
    'kicker, title, body, caption, title: Portuguese (pt-BR).',
    'imagePrompt: English, photographic/illustrated scene only.',
    'Do not ask the image model to paint UI chrome, logos, or legible poster text.',
    'caption is the Instagram caption (hashtags allowed).',
    `Brief from the user:\n${prompt}`,
  ].join('\n')
}

/** Call Gemini and compact a 6-slide brief.
 * @example await polarizBrief({ prompt, name, color }, { fetchImpl, configPath, env: {} })
 */
export async function polarizBrief(args = {}, opts = {}) {
  const prompt = requireText('prompt', args.prompt)
  const name = requireText('name', args.name)
  const color = normalizeColor(args.color)
  const loaded = await loadPolarizConfig(opts)
  const step = resolveStep('brief', args, loaded)
  const auth = await requireStepAuth(step.engine, opts)
  const text = await geminiHop({
    prompt: buildBriefPrompt({ prompt, name, color }),
    model: step.model,
    fetchImpl: opts.fetchImpl,
    env: opts.env,
    configPath: opts.configPath,
    config: auth,
  })
  return { ...parseBrief(parseJsonPayload(text)), engine: step.engine, model: step.model }
}
