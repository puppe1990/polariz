import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

import { polarizBrief, normalizeColor } from './brief.js'
import { polarizCompose } from './compose.js'
import { loadPolarizConfig } from './config.js'
import { requireStepAuth, resolveStep } from './engines.js'
import { polarizPaint } from './paint.js'

function requireText(label, value) {
  const text = String(value ?? '').trim()
  if (!text) throw new Error(`${label} obrigatório: ${value}`)
  return text
}

export function slugBrandName(name) {
  const slug = requireText('nome', name)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!slug) throw new Error(`nome obrigatório: ${name}`)
  return slug
}

export function defaultOutDir(name, homedirImpl = homedir) {
  return join(homedirImpl(), 'Downloads', `polariz-${slugBrandName(name)}`)
}

function slideFileName(index) {
  return `${String(index).padStart(2, '0')}.jpg`
}

export const POLLINATIONS_GAP_MS = 45_000

function sleepMs(ms, sleepImpl) {
  if (!ms) return Promise.resolve()
  if (sleepImpl) return sleepImpl(ms)
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Brief + six paints + six overlays into a local folder.
 * @example await polarizGenerate({ prompt, name, color, out }, { fetchImpl, screenshotImpl })
 */
export async function polarizGenerate(args = {}, opts = {}) {
  const prompt = requireText('prompt', args.prompt)
  const name = requireText('name', args.name)
  const color = normalizeColor(args.color)
  const loaded = await loadPolarizConfig(opts)
  const briefStep = resolveStep('brief', args, loaded)
  const paintStep = resolveStep('paint', args, loaded)
  const composeStep = resolveStep('compose', args, loaded)
  await requireStepAuth(briefStep.engine, opts)
  await requireStepAuth(paintStep.engine, opts)
  const out = args.out ? requireText('out', args.out) : defaultOutDir(name, opts.homedirImpl)
  await mkdir(out, { recursive: true })
  const workDir = await mkdtemp(join(tmpdir(), 'polariz-paint-'))
  const brief = await polarizBrief(
    { prompt, name, color, engine: briefStep.engine, model: briefStep.model },
    opts,
  )
  const files = []
  const gapMs =
    paintStep.engine === 'pollinations' ? (opts.pollinationsGapMs ?? POLLINATIONS_GAP_MS) : 0
  for (let i = 0; i < brief.slides.length; i += 1) {
    const slide = brief.slides[i]
    const paintPath = join(workDir, slideFileName(slide.index))
    const finalPath = join(out, slideFileName(slide.index))
    await polarizPaint(
      {
        prompt: slide.imagePrompt,
        out: paintPath,
        engine: paintStep.engine,
        model: paintStep.model,
      },
      opts,
    )
    await polarizCompose(
      {
        image: paintPath,
        name,
        color,
        kicker: slide.kicker,
        title: slide.title,
        body: slide.body,
        index: slide.index,
        total: 6,
        logo: args.logo,
        out: finalPath,
        engine: composeStep.engine,
      },
      opts,
    )
    files.push(slideFileName(slide.index))
    if (i < brief.slides.length - 1) await sleepMs(gapMs, opts.sleepImpl)
  }
  await writeFile(join(out, 'legenda.txt'), `${brief.caption}\n`)
  files.push('legenda.txt')
  return {
    dir: out,
    title: brief.title,
    caption: brief.caption,
    files,
    briefEngine: briefStep.engine,
    briefModel: briefStep.model,
    paintEngine: paintStep.engine,
    paintModel: paintStep.model,
    composeEngine: composeStep.engine,
  }
}
