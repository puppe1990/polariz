import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { polarizBrief, polarizGenerate } from '../src/tools.js'
import {
  fakeBrief,
  geminiEnvelope,
  geminiImageEnvelope,
  jsonResponse,
  polarizFetchFake,
  tinyJpeg,
  writePolarizConfig,
} from './factories.js'

test('polarizBrief is the Gemini job exported from tools', async () => {
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': () =>
      jsonResponse(geminiEnvelope(fakeBrief({ title: 'Título' }))),
  })
  const result = await polarizBrief(
    { prompt: 'x', name: 'N', color: '#111111' },
    {
      fetchImpl,
      configPath: await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' }),
      env: {},
    },
  )
  assert.equal(result.title, 'Título')
  assert.equal(result.slides.length, 6)
})

test('polarizGenerate is the one-shot job exported from tools', async () => {
  const out = await mkdtemp(join(tmpdir(), 'polariz-tools-'))
  const jpeg = tinyJpeg()
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': () =>
      jsonResponse(geminiEnvelope(fakeBrief())),
    'POST /v1beta/models/gemini-2.5-flash-image:generateContent': () =>
      jsonResponse(geminiImageEnvelope(jpeg.toString('base64'))),
  })
  const result = await polarizGenerate(
    { prompt: 'x', name: 'N', color: '#111', out },
    {
      fetchImpl,
      screenshotImpl: async () => jpeg,
      configPath: await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' }),
      env: {},
    },
  )
  assert.equal(result.files[0], '01.jpg')
  assert.equal(result.files.at(-1), 'legenda.txt')
})
