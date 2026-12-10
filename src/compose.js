import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname } from 'node:path'

import { normalizeColor } from './brief.js'
import { loadPolarizConfig } from './config.js'
import { resolveStep } from './engines.js'

export const SLIDE_WIDTH = 1080
export const SLIDE_HEIGHT = 1350

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
}

function requireText(label, value) {
  const text = String(value ?? '').trim()
  if (!text) throw new Error(`${label} obrigatório: ${value}`)
  return text
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function fileToDataUri(path) {
  const bytes = await readFile(path)
  const mime = MIME[extname(path).toLowerCase()] || 'image/jpeg'
  return `data:${mime};base64,${bytes.toString('base64')}`
}

export function padSlideIndex(index, total = 6) {
  const n = Number(index)
  const max = Number(total) || 6
  return `${String(n).padStart(2, '0')} / ${String(max).padStart(2, '0')}`
}

/** Overlay HTML: paint + brand chrome. Text is escaped; color is already hex.
 * @example buildSlideHtml({ paintUri, name, color, kicker, title, body, index: 1 })
 */
export function buildSlideHtml({
  paintUri,
  name,
  color,
  kicker,
  title,
  body,
  index,
  total = 6,
  logoUri,
}) {
  const logo = logoUri ? `<img src="${escapeHtml(logoUri)}" alt="" width="56" height="56">` : ''
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${SLIDE_WIDTH}px;height:${SLIDE_HEIGHT}px;overflow:hidden;background:#111}
  .slide{width:${SLIDE_WIDTH}px;height:${SLIDE_HEIGHT}px;position:relative}
  .paint{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .veil{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.28) 0%,transparent 30%,transparent 46%,color-mix(in srgb, ${color} 84%, #000) 100%)}
  .top{position:absolute;top:48px;left:52px;right:52px;display:flex;align-items:center;justify-content:space-between;color:#fff;z-index:2}
  .who{display:flex;align-items:center;gap:16px}
  .who img{width:56px;height:56px;border-radius:14px;object-fit:cover}
  .who .name{font:600 22px/1.1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.04em}
  .step{font:500 20px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:rgba(255,255,255,.86)}
  .copy{position:absolute;left:52px;right:52px;bottom:64px;color:#fff;z-index:2}
  .kicker{font:600 18px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.18em;text-transform:uppercase;opacity:.92}
  .title{font:700 64px/1.05 ui-serif,Georgia,serif;margin-top:12px}
  .body{font:400 28px/1.35 ui-sans-serif,system-ui,sans-serif;margin-top:18px;max-width:18ch;opacity:.95}
</style>
</head>
<body>
<article class="slide">
  <img class="paint" src="${escapeHtml(paintUri)}" alt="">
  <div class="veil"></div>
  <header class="top">
    <div class="who">${logo}<span class="name">${escapeHtml(name)}</span></div>
    <span class="step">${padSlideIndex(index, total)}</span>
  </header>
  <div class="copy">
    <p class="kicker">${escapeHtml(kicker)}</p>
    <h1 class="title">${escapeHtml(title)}</h1>
    <p class="body">${escapeHtml(body)}</p>
  </div>
</article>
</body>
</html>`
}

async function playwrightScreenshot({ html, width, height }) {
  let chromium
  try {
    ;({ chromium } = await import('playwright'))
  } catch {
    throw new Error('Playwright ausente — npm i playwright && npx playwright install chromium')
  }
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage({ viewport: { width, height } })
    await page.setContent(html, { waitUntil: 'load' })
    return await page.screenshot({ type: 'jpeg', quality: 88 })
  } finally {
    await browser.close()
  }
}

/** Screenshot one slide to JPEG. Tests inject screenshotImpl.
 * @example await polarizCompose({ image, name, color, kicker, title, body, index, out }, { screenshotImpl })
 */
export async function polarizCompose(args = {}, opts = {}) {
  const image = requireText('image', args.image)
  const name = requireText('name', args.name)
  const color = normalizeColor(args.color)
  const kicker = requireText('kicker', args.kicker)
  const title = requireText('title', args.title)
  const body = requireText('body', args.body)
  const index = Number(args.index)
  if (!Number.isInteger(index) || index < 1) {
    throw new Error(`index inválido: ${args.index} (esperado inteiro >= 1)`)
  }
  const total = args.total == null ? 6 : Number(args.total)
  const out = requireText('out', args.out)
  const loaded = await loadPolarizConfig(opts)
  const step = resolveStep('compose', args, loaded)
  const paintUri = await fileToDataUri(image)
  const logoUri = args.logo ? await fileToDataUri(args.logo) : null
  const html = buildSlideHtml({
    paintUri,
    logoUri,
    name,
    color,
    kicker,
    title,
    body,
    index,
    total,
  })
  const screenshot = opts.screenshotImpl || playwrightScreenshot
  const bytes = await screenshot({ html, width: SLIDE_WIDTH, height: SLIDE_HEIGHT })
  await mkdir(dirname(out), { recursive: true })
  await writeFile(out, bytes)
  return { path: out, width: SLIDE_WIDTH, height: SLIDE_HEIGHT, engine: step.engine }
}
