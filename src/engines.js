import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_POLLINATIONS_MODEL,
  DEFAULT_RUNWARE_MODEL,
  loadPolarizConfig,
  requireGeminiAuth,
  requireRunwareAuth,
} from './config.js'

export const STEP_ENGINES = {
  brief: ['gemini'],
  paint: ['gemini', 'runware', 'pollinations'],
  compose: ['css'],
}

export const DEFAULT_ENGINES = {
  brief: 'gemini',
  paint: 'gemini',
  compose: 'css',
}

export const DEFAULT_GEMINI_IMAGE_MODEL = 'gemini-2.5-flash-image'

export function expectedEngines(step) {
  const list = STEP_ENGINES[step]
  if (!list) throw new Error(`step inválido: ${step}`)
  return list
}

/** Lowercase engine or the step default. Throws with the received value.
 * @example normalizeEngine('paint', 'Runware')
 */
export function normalizeEngine(step, value) {
  const allowed = expectedEngines(step)
  const raw = value == null ? '' : String(value).trim()
  const engine = raw ? raw.toLowerCase() : DEFAULT_ENGINES[step]
  if (!allowed.includes(engine)) {
    throw new Error(`engine inválido: ${value} (esperado ${allowed.join('|')})`)
  }
  return engine
}

function trimModel(value) {
  const text = value == null ? '' : String(value).trim()
  return text || null
}

function defaultModel(step, engine, config) {
  if (step === 'compose') return null
  if (step === 'brief') return config.briefModel || config.geminiModel || DEFAULT_GEMINI_MODEL
  if (engine === 'runware') return config.paintModel || config.runwareModel || DEFAULT_RUNWARE_MODEL
  if (engine === 'pollinations') {
    return config.paintModel || config.pollinationsModel || DEFAULT_POLLINATIONS_MODEL
  }
  return config.paintModel || DEFAULT_GEMINI_IMAGE_MODEL
}

/** Resolve engine + model. Arg wins over config, then defaults.
 * @example resolveStep('paint', { engine: 'gemini' }, config)
 */
export function resolveStep(step, input = {}, config = {}) {
  const engine = normalizeEngine(
    step,
    input.engine ?? input[`${step}Engine`] ?? config[`${step}Engine`],
  )
  const explicit = trimModel(input.model ?? input[`${step}Model`])
  return { engine, model: explicit || defaultModel(step, engine, config) }
}

/** Load keys only for the engine that will run.
 * @example await requireStepAuth('gemini', { configPath, env: {} })
 */
export async function requireStepAuth(engine, opts = {}) {
  if (engine === 'css' || engine === 'pollinations') return loadPolarizConfig(opts)
  if (engine === 'gemini') return requireGeminiAuth(opts)
  if (engine === 'runware') return requireRunwareAuth(opts)
  throw new Error(`engine inválido: ${engine} (esperado gemini|runware|pollinations|css)`)
}
