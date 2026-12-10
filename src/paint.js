import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import { downloadBinary, geminiImageHop, pollinationsHop, runwareHop } from './client.js'
import { loadPolarizConfig } from './config.js'
import { requireStepAuth, resolveStep } from './engines.js'

export const RUNWARE_WIDTH = 1024
export const RUNWARE_HEIGHT = 1280

function requireText(label, value) {
  const text = String(value ?? '').trim()
  if (!text) throw new Error(`${label} obrigatório: ${value}`)
  return text
}

function bufferFromBase64(imageBase64) {
  const raw = String(imageBase64).replace(/^data:[^;]+;base64,/, '')
  return Buffer.from(raw, 'base64')
}

async function bytesFromHop(image, fetchImpl) {
  if (image.imageBase64) return bufferFromBase64(image.imageBase64)
  return downloadBinary(image.imageURL, { fetchImpl })
}

async function writePaint(out, bytes) {
  await mkdir(dirname(out), { recursive: true })
  await writeFile(out, bytes)
}

/** Paint one 4:5 image (Gemini, Runware or Pollinations 1024×1280) and write it.
 * @example await polarizPaint({ prompt, out, engine: 'gemini' }, { fetchImpl, env: {} })
 */
export async function polarizPaint(args = {}, opts = {}) {
  const prompt = requireText('prompt', args.prompt)
  const out = requireText('out', args.out)
  const loaded = await loadPolarizConfig(opts)
  const step = resolveStep('paint', args, loaded)
  const auth = await requireStepAuth(step.engine, opts)
  const hopOpts = {
    prompt,
    model: step.model,
    fetchImpl: opts.fetchImpl,
    env: opts.env,
    configPath: opts.configPath,
    config: auth,
    uuidImpl: opts.uuidImpl,
  }
  if (step.engine === 'gemini') {
    const bytes = await geminiImageHop(hopOpts)
    await writePaint(out, bytes)
    return { path: out, engine: step.engine, model: step.model }
  }
  if (step.engine === 'pollinations') {
    const bytes = await pollinationsHop(hopOpts)
    await writePaint(out, bytes)
    return {
      path: out,
      engine: step.engine,
      model: step.model,
      width: RUNWARE_WIDTH,
      height: RUNWARE_HEIGHT,
    }
  }
  const image = await runwareHop({
    ...hopOpts,
    width: RUNWARE_WIDTH,
    height: RUNWARE_HEIGHT,
  })
  await writePaint(out, await bytesFromHop(image, opts.fetchImpl))
  return {
    path: out,
    engine: step.engine,
    model: step.model,
    width: RUNWARE_WIDTH,
    height: RUNWARE_HEIGHT,
  }
}
