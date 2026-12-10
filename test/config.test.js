import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_URL,
  DEFAULT_POLLINATIONS_MODEL,
  DEFAULT_POLLINATIONS_URL,
  DEFAULT_RUNWARE_MODEL,
  DEFAULT_RUNWARE_URL,
  MISSING_GEMINI_MESSAGE,
  MISSING_RUNWARE_MESSAGE,
  loadPolarizConfig,
  requireGeminiAuth,
  requirePolarizAuth,
  requireRunwareAuth,
} from '../src/config.js'
import { writePolarizConfig } from './factories.js'

test('loadPolarizConfig prefers non-empty env over the file per field', async () => {
  const configPath = await writePolarizConfig({
    geminiKey: 'file-gemini',
    runwareKey: 'file-runware',
    geminiModel: 'file-model',
  })
  const loaded = await loadPolarizConfig({
    configPath,
    env: {
      POLARIZ_GEMINI_KEY: 'env-gemini',
      POLARIZ_RUNWARE_KEY: 'env-runware',
      POLARIZ_GEMINI_MODEL: 'env-model',
    },
  })
  assert.equal(loaded.geminiKey, 'env-gemini')
  assert.equal(loaded.runwareKey, 'env-runware')
  assert.equal(loaded.geminiModel, 'env-model')
})

test('loadPolarizConfig mixes env gemini key with file runware key when the other env is empty', async () => {
  const configPath = await writePolarizConfig({
    geminiKey: 'file-gemini',
    runwareKey: 'file-runware',
  })
  const loaded = await loadPolarizConfig({
    configPath,
    env: { POLARIZ_GEMINI_KEY: 'env-gemini', POLARIZ_RUNWARE_KEY: '' },
  })
  assert.equal(loaded.geminiKey, 'env-gemini')
  assert.equal(loaded.runwareKey, 'file-runware')
})

test('loadPolarizConfig defaults urls and models', async () => {
  const configPath = await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' })
  const loaded = await loadPolarizConfig({ configPath, env: {} })
  assert.equal(loaded.geminiUrl, DEFAULT_GEMINI_URL)
  assert.equal(loaded.runwareUrl, DEFAULT_RUNWARE_URL)
  assert.equal(loaded.pollinationsUrl, DEFAULT_POLLINATIONS_URL)
  assert.equal(loaded.geminiModel, DEFAULT_GEMINI_MODEL)
  assert.equal(loaded.runwareModel, DEFAULT_RUNWARE_MODEL)
  assert.equal(loaded.pollinationsModel, DEFAULT_POLLINATIONS_MODEL)
})

test('loadPolarizConfig reads POLARIZ_CONFIG_PATH when configPath is omitted', async () => {
  const configPath = await writePolarizConfig({
    geminiKey: 'path-gemini',
    runwareKey: 'path-runware',
  })
  const loaded = await loadPolarizConfig({ env: { POLARIZ_CONFIG_PATH: configPath } })
  assert.equal(loaded.geminiKey, 'path-gemini')
  assert.equal(loaded.path, configPath)
})

test('requireGeminiAuth throws the configure message when geminiKey is missing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'polariz-'))
  await assert.rejects(
    () => requireGeminiAuth({ configPath: join(dir, 'missing.json'), env: {} }),
    (error) => error.message === MISSING_GEMINI_MESSAGE,
  )
})

test('requireRunwareAuth throws the configure message when runwareKey is missing', async () => {
  const configPath = await writePolarizConfig({ geminiKey: 'g' })
  await assert.rejects(
    () => requireRunwareAuth({ configPath, env: {} }),
    (error) => error.message === MISSING_RUNWARE_MESSAGE,
  )
})

test('requirePolarizAuth requires both keys', async () => {
  const configPath = await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' })
  const loaded = await requirePolarizAuth({ configPath, env: {} })
  assert.equal(loaded.geminiKey, 'g')
  assert.equal(loaded.runwareKey, 'r')
})

test('loadPolarizConfig reads paint engine and model from env', async () => {
  const configPath = await writePolarizConfig({
    geminiKey: 'g',
    paintEngine: 'runware',
    paintModel: 'file-paint',
  })
  const loaded = await loadPolarizConfig({
    configPath,
    env: { POLARIZ_PAINT_ENGINE: 'gemini', POLARIZ_PAINT_MODEL: 'gemini-nano-banana-3' },
  })
  assert.equal(loaded.paintEngine, 'gemini')
  assert.equal(loaded.paintModel, 'gemini-nano-banana-3')
})

test('loadPolarizConfig reads Pollinations url and model from env', async () => {
  const configPath = await writePolarizConfig({
    pollinationsUrl: 'https://file.pollinations.example',
    pollinationsModel: 'file-flux',
  })
  const loaded = await loadPolarizConfig({
    configPath,
    env: {
      POLARIZ_POLLINATIONS_URL: 'https://image.pollinations.ai/',
      POLARIZ_POLLINATIONS_MODEL: 'sana',
    },
  })
  assert.equal(loaded.pollinationsUrl, 'https://image.pollinations.ai')
  assert.equal(loaded.pollinationsModel, 'sana')
})
