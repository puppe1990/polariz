import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'

export const DEFAULT_GEMINI_URL = 'https://generativelanguage.googleapis.com'
export const DEFAULT_RUNWARE_URL = 'https://api.runware.ai/v1'
export const DEFAULT_POLLINATIONS_URL = 'https://image.pollinations.ai'
export const DEFAULT_GEMINI_MODEL = 'gemini-2.0-flash'
export const DEFAULT_RUNWARE_MODEL = 'bfl:flux@3-image-klein'
export const DEFAULT_POLLINATIONS_MODEL = 'flux'

export const MISSING_GEMINI_MESSAGE =
  'configure POLARIZ_GEMINI_KEY ou ~/.config/polariz/config.json (geminiKey)'
export const MISSING_RUNWARE_MESSAGE =
  'configure POLARIZ_RUNWARE_KEY ou ~/.config/polariz/config.json (runwareKey)'

export function defaultConfigPath() {
  return `${homedir()}/.config/polariz/config.json`
}

function pick(envVal, fileVal) {
  const fromEnv = envVal == null ? '' : String(envVal).trim()
  if (fromEnv) return fromEnv
  const fromFile = fileVal == null ? '' : String(fileVal).trim()
  return fromFile || null
}

function stripSlash(url) {
  return String(url).replace(/\/+$/, '')
}

/** Load Polariz keys and vendor defaults. Env wins per field when non-empty.
 * @example await loadPolarizConfig({ configPath, env: {} })
 */
export async function loadPolarizConfig({ configPath, env = process.env } = {}) {
  const path = configPath || env.POLARIZ_CONFIG_PATH || defaultConfigPath()
  let file = {}
  try {
    file = JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (error && error.code !== 'ENOENT') throw error
  }
  return {
    geminiKey: pick(env.POLARIZ_GEMINI_KEY, file.geminiKey),
    runwareKey: pick(env.POLARIZ_RUNWARE_KEY, file.runwareKey),
    briefEngine: pick(env.POLARIZ_BRIEF_ENGINE, file.briefEngine),
    briefModel: pick(env.POLARIZ_BRIEF_MODEL, file.briefModel),
    paintEngine: pick(env.POLARIZ_PAINT_ENGINE, file.paintEngine),
    paintModel: pick(env.POLARIZ_PAINT_MODEL, file.paintModel),
    composeEngine: pick(env.POLARIZ_COMPOSE_ENGINE, file.composeEngine),
    geminiModel: pick(env.POLARIZ_GEMINI_MODEL, file.geminiModel) || DEFAULT_GEMINI_MODEL,
    runwareModel: pick(env.POLARIZ_RUNWARE_MODEL, file.runwareModel) || DEFAULT_RUNWARE_MODEL,
    pollinationsModel:
      pick(env.POLARIZ_POLLINATIONS_MODEL, file.pollinationsModel) || DEFAULT_POLLINATIONS_MODEL,
    geminiUrl: stripSlash(pick(env.POLARIZ_GEMINI_URL, file.geminiUrl) || DEFAULT_GEMINI_URL),
    runwareUrl: stripSlash(pick(env.POLARIZ_RUNWARE_URL, file.runwareUrl) || DEFAULT_RUNWARE_URL),
    pollinationsUrl: stripSlash(
      pick(env.POLARIZ_POLLINATIONS_URL, file.pollinationsUrl) || DEFAULT_POLLINATIONS_URL,
    ),
    path,
  }
}

export async function requireGeminiAuth(opts = {}) {
  const loaded = await loadPolarizConfig(opts)
  if (!loaded.geminiKey) throw new Error(MISSING_GEMINI_MESSAGE)
  return loaded
}

export async function requireRunwareAuth(opts = {}) {
  const loaded = await loadPolarizConfig(opts)
  if (!loaded.runwareKey) throw new Error(MISSING_RUNWARE_MESSAGE)
  return loaded
}

export async function requirePolarizAuth(opts = {}) {
  const loaded = await requireGeminiAuth(opts)
  if (!loaded.runwareKey) throw new Error(MISSING_RUNWARE_MESSAGE)
  return loaded
}
