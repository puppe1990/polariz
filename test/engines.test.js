import assert from 'node:assert/strict'
import test from 'node:test'

import { MISSING_GEMINI_MESSAGE, MISSING_RUNWARE_MESSAGE } from '../src/config.js'
import {
  DEFAULT_ENGINES,
  DEFAULT_GEMINI_IMAGE_MODEL,
  normalizeEngine,
  requireStepAuth,
  resolveStep,
} from '../src/engines.js'
import { writePolarizConfig } from './factories.js'

test('normalizeEngine defaults paint to gemini and lowercases', () => {
  assert.equal(normalizeEngine('paint'), DEFAULT_ENGINES.paint)
  assert.equal(normalizeEngine('paint', 'Runware'), 'runware')
  assert.equal(normalizeEngine('brief', '  GEMINI  '), 'gemini')
  assert.equal(normalizeEngine('compose', ''), 'css')
})

test('normalizeEngine throws with the received value and the step list', () => {
  assert.throws(
    () => normalizeEngine('paint', 'flux'),
    (error) => error.message === 'engine inválido: flux (esperado gemini|runware|pollinations)',
  )
  assert.throws(
    () => normalizeEngine('brief', 'runware'),
    (error) => error.message === 'engine inválido: runware (esperado gemini)',
  )
  assert.throws(
    () => normalizeEngine('compose', 'gemini'),
    (error) => error.message === 'engine inválido: gemini (esperado css)',
  )
})

test('resolveStep paint defaults to Nano Banana model', () => {
  const step = resolveStep('paint', {}, { geminiModel: 'gemini-2.0-flash' })
  assert.equal(step.engine, 'gemini')
  assert.equal(step.model, DEFAULT_GEMINI_IMAGE_MODEL)
})

test('normalizeEngine paint accepts pollinations', () => {
  assert.equal(normalizeEngine('paint', 'Pollinations'), 'pollinations')
})

test('resolveStep paint pollinations defaults to flux', () => {
  const step = resolveStep('paint', { engine: 'pollinations' }, {})
  assert.equal(step.engine, 'pollinations')
  assert.equal(step.model, 'flux')
})

test('resolveStep paint runware uses runwareModel when paintModel is empty', () => {
  const step = resolveStep('paint', { engine: 'runware' }, { runwareModel: 'bfl:custom' })
  assert.equal(step.engine, 'runware')
  assert.equal(step.model, 'bfl:custom')
})

test('resolveStep arg model wins over config', () => {
  const step = resolveStep(
    'paint',
    { paintEngine: 'gemini', paintModel: 'gemini-nano-banana-3' },
    { paintModel: 'gemini-2.5-flash-image' },
  )
  assert.equal(step.model, 'gemini-nano-banana-3')
})

test('resolveStep brief uses geminiModel when briefModel is empty', () => {
  const step = resolveStep('brief', {}, { geminiModel: 'gemini-2.0-flash' })
  assert.equal(step.engine, 'gemini')
  assert.equal(step.model, 'gemini-2.0-flash')
})

test('requireStepAuth gemini does not need runwareKey', async () => {
  const configPath = await writePolarizConfig({ geminiKey: 'g' })
  const loaded = await requireStepAuth('gemini', { configPath, env: {} })
  assert.equal(loaded.geminiKey, 'g')
})

test('requireStepAuth runware throws the configure message', async () => {
  const configPath = await writePolarizConfig({ geminiKey: 'g' })
  await assert.rejects(
    () => requireStepAuth('runware', { configPath, env: {} }),
    (error) => error.message === MISSING_RUNWARE_MESSAGE,
  )
})

test('requireStepAuth pollinations does not need keys', async () => {
  const configPath = await writePolarizConfig({})
  const loaded = await requireStepAuth('pollinations', { configPath, env: {} })
  assert.equal(loaded.path, configPath)
})

test('requireStepAuth gemini throws when geminiKey is missing', async () => {
  const configPath = await writePolarizConfig({})
  await assert.rejects(
    () => requireStepAuth('gemini', { configPath, env: {} }),
    (error) => error.message === MISSING_GEMINI_MESSAGE,
  )
})
