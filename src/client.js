import { randomUUID } from 'node:crypto'

import { loadPolarizConfig, requireGeminiAuth, requireRunwareAuth } from './config.js'

export const GEMINI_TIMEOUT_MS = 45_000
export const GEMINI_IMAGE_TIMEOUT_MS = 90_000
export const RUNWARE_TIMEOUT_MS = 90_000
export const POLLINATIONS_TIMEOUT_MS = 90_000
export const DOWNLOAD_TIMEOUT_MS = 30_000
export const POLLINATIONS_WIDTH = 1024
export const POLLINATIONS_HEIGHT = 1280

export class PolarizHttpError extends Error {
  constructor(status, path) {
    super(`HTTP ${status} ${path}`)
    this.name = 'PolarizHttpError'
    this.status = status
    this.path = path
  }
}

export function timeoutForVendor(vendor) {
  if (vendor === 'gemini') return GEMINI_TIMEOUT_MS
  if (vendor === 'gemini-image') return GEMINI_IMAGE_TIMEOUT_MS
  if (vendor === 'runware') return RUNWARE_TIMEOUT_MS
  if (vendor === 'pollinations') return POLLINATIONS_TIMEOUT_MS
  return DOWNLOAD_TIMEOUT_MS
}

function requestPath(url) {
  try {
    return new URL(String(url)).pathname
  } catch {
    return String(url)
  }
}

function hostOf(url) {
  try {
    return new URL(url).host
  } catch {
    return String(url)
  }
}

function isNetworkError(error) {
  if (error?.name === 'AbortError') return true
  if (error instanceof TypeError) return true
  return /fetch failed|ECONNREFUSED|ENOTFOUND/i.test(String(error?.message || ''))
}

async function timedFetch(fetchImpl, url, init, timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function geminiText(payload) {
  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text || !String(text).trim()) throw new Error('resposta Gemini vazia')
  return String(text)
}

export function geminiInlineImage(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts
  if (!Array.isArray(parts)) throw new Error('resposta Gemini sem imagem')
  for (const part of parts) {
    const inline = part?.inlineData || part?.inline_data
    const data = inline?.data
    if (data) {
      const raw = String(data).replace(/^data:[^;]+;base64,/, '')
      return Buffer.from(raw, 'base64')
    }
  }
  throw new Error('resposta Gemini sem imagem')
}

function geminiGenerateUrl(auth, model) {
  const id = model || auth.geminiModel
  return `${auth.geminiUrl}/v1beta/models/${id}:generateContent?key=${auth.geminiKey}`
}

async function postGemini({ auth, model, body, fetchImpl, timeoutMs }) {
  const url = geminiGenerateUrl(auth, model)
  try {
    const response = await timedFetch(
      fetchImpl,
      url,
      {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      timeoutMs,
    )
    if (response.status === 401 || response.status === 403) {
      throw new Error('chave Gemini inválida')
    }
    const payload = await response.json().catch(() => null)
    if (!response.ok) {
      throw new PolarizHttpError(response.status, requestPath(url))
    }
    return payload
  } catch (error) {
    if (error instanceof PolarizHttpError) throw error
    if (error?.message === 'chave Gemini inválida') throw error
    if (error instanceof Error && error.message && !isNetworkError(error)) throw error
    if (isNetworkError(error)) {
      throw new Error(`Gemini indisponível em ${hostOf(auth.geminiUrl)}`, { cause: error })
    }
    throw error
  }
}

function firstRunwareError(payload) {
  const err = payload?.errors?.[0]
  if (!err) return null
  return err.message || 'erro Runware'
}

function firstRunwareImage(payload) {
  const row = Array.isArray(payload?.data) ? payload.data[0] : null
  if (!row) return null
  return { imageURL: row.imageURL || null, imageBase64: row.imageBase64 || null }
}

/** POST Gemini generateContent. Returns the model text. Key stays in the query, never in errors.
 * @example await geminiHop({ prompt: '…', fetchImpl, configPath, env: {} })
 */
export async function geminiHop({
  prompt,
  model,
  fetchImpl = fetch,
  env,
  configPath,
  timeoutMs,
  config,
} = {}) {
  const auth = config ?? (await requireGeminiAuth({ configPath, env }))
  const payload = await postGemini({
    auth,
    model,
    fetchImpl,
    timeoutMs: timeoutMs ?? GEMINI_TIMEOUT_MS,
    body: {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    },
  })
  return geminiText(payload)
}

/** POST Gemini generateContent for a 4:5 image. Returns JPEG/PNG bytes.
 * @example await geminiImageHop({ prompt: 'dusk roof', model: 'gemini-2.5-flash-image', fetchImpl })
 */
export async function geminiImageHop({
  prompt,
  model,
  fetchImpl = fetch,
  env,
  configPath,
  timeoutMs,
  config,
} = {}) {
  const auth = config ?? (await requireGeminiAuth({ configPath, env }))
  const payload = await postGemini({
    auth,
    model,
    fetchImpl,
    timeoutMs: timeoutMs ?? GEMINI_IMAGE_TIMEOUT_MS,
    body: {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: { aspectRatio: '4:5' },
      },
    },
  })
  return geminiInlineImage(payload)
}

/** POST Runware imageInference. Returns { imageURL, imageBase64 }.
 * @example await runwareHop({ prompt: '…', fetchImpl, configPath, env: {} })
 */
export async function runwareHop({
  prompt,
  model,
  fetchImpl = fetch,
  env,
  configPath,
  timeoutMs,
  config,
  uuidImpl = randomUUID,
  width,
  height,
} = {}) {
  const auth = config ?? (await requireRunwareAuth({ configPath, env }))
  const body = [
    {
      taskType: 'imageInference',
      taskUUID: uuidImpl(),
      positivePrompt: prompt,
      width,
      height,
      model: model || auth.runwareModel,
      numberResults: 1,
      outputFormat: 'JPEG',
    },
  ]
  try {
    const response = await timedFetch(
      fetchImpl,
      auth.runwareUrl,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.runwareKey}`,
        },
        body: JSON.stringify(body),
      },
      timeoutMs ?? RUNWARE_TIMEOUT_MS,
    )
    if (response.status === 401 || response.status === 403) {
      throw new Error('chave Runware inválida')
    }
    const payload = await response.json().catch(() => null)
    if (!response.ok) {
      throw new PolarizHttpError(response.status, requestPath(auth.runwareUrl))
    }
    const vendorError = firstRunwareError(payload)
    if (vendorError) throw new Error(vendorError)
    const image = firstRunwareImage(payload)
    if (!image || (!image.imageURL && !image.imageBase64)) {
      throw new Error('resposta Runware sem imagem')
    }
    return image
  } catch (error) {
    if (error instanceof PolarizHttpError) throw error
    if (error?.message === 'chave Runware inválida') throw error
    if (error instanceof Error && error.message && !isNetworkError(error)) throw error
    if (isNetworkError(error)) {
      throw new Error(`Runware indisponível em ${hostOf(auth.runwareUrl)}`, { cause: error })
    }
    throw error
  }
}

/** Build the anonymous Pollinations GET URL (prompt in the path).
 * @example pollinationsImageUrl({ pollinationsUrl, prompt: 'dusk roof', model: 'flux' })
 */
export function pollinationsImageUrl({ pollinationsUrl, prompt, model } = {}) {
  const base = String(pollinationsUrl || '').replace(/\/+$/, '')
  const params = new URLSearchParams({
    width: String(POLLINATIONS_WIDTH),
    height: String(POLLINATIONS_HEIGHT),
    nologo: 'true',
  })
  if (model) params.set('model', model)
  return `${base}/prompt/${encodeURIComponent(prompt)}?${params}`
}

/** GET Pollinations JPEG bytes. No key. Pathname-only HTTP errors.
 * @example await pollinationsHop({ prompt: 'dusk roof', fetchImpl, config })
 */
export async function pollinationsHop({
  prompt,
  model,
  fetchImpl = fetch,
  env,
  configPath,
  timeoutMs,
  config,
} = {}) {
  const auth = config ?? (await loadPolarizConfig({ configPath, env }))
  const url = pollinationsImageUrl({
    pollinationsUrl: auth.pollinationsUrl,
    prompt,
    model: model || auth.pollinationsModel,
  })
  try {
    const response = await timedFetch(
      fetchImpl,
      url,
      { method: 'GET' },
      timeoutMs ?? POLLINATIONS_TIMEOUT_MS,
    )
    if (!response.ok) throw new PolarizHttpError(response.status, requestPath(url))
    const bytes = Buffer.from(await response.arrayBuffer())
    if (!bytes.length) throw new Error('resposta Pollinations sem imagem')
    return bytes
  } catch (error) {
    if (error instanceof PolarizHttpError) throw error
    if (error instanceof Error && error.message && !isNetworkError(error)) throw error
    if (isNetworkError(error)) {
      throw new Error(`Pollinations indisponível em ${hostOf(auth.pollinationsUrl)}`, {
        cause: error,
      })
    }
    throw error
  }
}

/** GET binary from a painted image URL.
 * @example await downloadBinary(imageURL, { fetchImpl })
 */
export async function downloadBinary(
  url,
  { fetchImpl = fetch, timeoutMs = DOWNLOAD_TIMEOUT_MS } = {},
) {
  try {
    const response = await timedFetch(fetchImpl, url, { method: 'GET' }, timeoutMs)
    if (!response.ok) throw new PolarizHttpError(response.status, requestPath(url))
    return Buffer.from(await response.arrayBuffer())
  } catch (error) {
    if (error instanceof PolarizHttpError) throw error
    if (error instanceof Error && error.message && !isNetworkError(error)) throw error
    if (isNetworkError(error)) {
      throw new Error(`Runware indisponível em ${hostOf(url)}`, { cause: error })
    }
    throw error
  }
}
