import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { PolarizHttpError } from '../src/client.js'
import { MISSING_RUNWARE_MESSAGE } from '../src/config.js'
import { DEFAULT_GEMINI_IMAGE_MODEL } from '../src/engines.js'
import { RUNWARE_HEIGHT, RUNWARE_WIDTH, polarizPaint } from '../src/paint.js'
import {
  binaryResponse,
  geminiImageEnvelope,
  jsonResponse,
  polarizFetchFake,
  runwareEnvelope,
  tinyJpeg,
  writePolarizConfig,
} from './factories.js'

test('RUNWARE size is 1024×1280', () => {
  assert.equal(RUNWARE_WIDTH, 1024)
  assert.equal(RUNWARE_HEIGHT, 1280)
})

test('polarizPaint default engine writes Gemini inlineData jpeg', async () => {
  const jpeg = tinyJpeg()
  const dir = await mkdtemp(join(tmpdir(), 'polariz-paint-'))
  const out = join(dir, 'paint.jpg')
  let captured
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.5-flash-image:generateContent': ({ init }) => {
      captured = JSON.parse(init.body)
      return jsonResponse(geminiImageEnvelope(jpeg.toString('base64')))
    },
  })
  const result = await polarizPaint(
    { prompt: 'dusk roof', out },
    {
      fetchImpl,
      configPath: await writePolarizConfig({ geminiKey: 'g' }),
      env: {},
    },
  )
  assert.equal(result.path, out)
  assert.equal(result.engine, 'gemini')
  assert.equal(result.model, DEFAULT_GEMINI_IMAGE_MODEL)
  assert.deepEqual(captured.generationConfig.responseModalities, ['IMAGE'])
  assert.deepEqual(await readFile(out), jpeg)
})

test('polarizPaint runware downloads imageURL and writes the jpeg', async () => {
  const jpeg = tinyJpeg()
  const dir = await mkdtemp(join(tmpdir(), 'polariz-paint-'))
  const out = join(dir, 'paint.jpg')
  const fetchImpl = polarizFetchFake({
    'POST /v1': () => jsonResponse(runwareEnvelope({ imageURL: 'https://im.runware.ai/fake.jpg' })),
    'GET /fake.jpg': () => new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }),
  })
  const configPath = await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' })
  const result = await polarizPaint(
    { prompt: 'dusk roof', out, engine: 'runware' },
    { fetchImpl, configPath, env: {}, uuidImpl: () => 'u1' },
  )
  assert.equal(result.path, out)
  assert.equal(result.engine, 'runware')
  assert.equal(result.width, 1024)
  assert.deepEqual(await readFile(out), jpeg)
})

test('polarizPaint runware prefers imageBase64 when URL is missing', async () => {
  const jpeg = tinyJpeg()
  const dir = await mkdtemp(join(tmpdir(), 'polariz-paint-'))
  const out = join(dir, 'paint.jpg')
  const fetchImpl = polarizFetchFake({
    'POST /v1': () =>
      jsonResponse(runwareEnvelope({ imageURL: null, imageBase64: jpeg.toString('base64') })),
  })
  const configPath = await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' })
  await polarizPaint(
    { prompt: 'dusk roof', out, engine: 'runware' },
    { fetchImpl, configPath, env: {} },
  )
  assert.deepEqual(await readFile(out), jpeg)
})

test('polarizPaint default gemini does not require runwareKey', async () => {
  const jpeg = tinyJpeg()
  const dir = await mkdtemp(join(tmpdir(), 'polariz-paint-'))
  const out = join(dir, 'paint.jpg')
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.5-flash-image:generateContent': () =>
      jsonResponse(geminiImageEnvelope(jpeg.toString('base64'))),
  })
  const result = await polarizPaint(
    { prompt: 'x', out },
    { fetchImpl, configPath: await writePolarizConfig({ geminiKey: 'g' }), env: {} },
  )
  assert.equal(result.engine, 'gemini')
})

test('polarizPaint throws when runware engine is missing runwareKey', async () => {
  const configPath = await writePolarizConfig({ geminiKey: 'g' })
  await assert.rejects(
    () =>
      polarizPaint({ prompt: 'x', out: '/tmp/x.jpg', engine: 'runware' }, { configPath, env: {} }),
    (error) => error.message === MISSING_RUNWARE_MESSAGE,
  )
})

test('polarizPaint pollinations GETs encoded prompt jpeg without keys', async () => {
  const jpeg = tinyJpeg()
  const dir = await mkdtemp(join(tmpdir(), 'polariz-paint-'))
  const out = join(dir, 'paint.jpg')
  let captured
  const fetchImpl = polarizFetchFake({
    'GET /prompt/dusk%20roof': ({ url, init }) => {
      captured = { url, method: init.method || 'GET' }
      return binaryResponse(jpeg)
    },
  })
  const configPath = await writePolarizConfig({})
  const result = await polarizPaint(
    { prompt: 'dusk roof', out, engine: 'pollinations' },
    { fetchImpl, configPath, env: {} },
  )
  assert.equal(result.path, out)
  assert.equal(result.engine, 'pollinations')
  assert.equal(result.model, 'flux')
  assert.equal(result.width, 1024)
  assert.equal(result.height, 1280)
  assert.equal(captured.method, 'GET')
  assert.equal(captured.url.searchParams.get('width'), '1024')
  assert.equal(captured.url.searchParams.get('height'), '1280')
  assert.equal(captured.url.searchParams.get('nologo'), 'true')
  assert.equal(captured.url.searchParams.get('model'), 'flux')
  assert.deepEqual(await readFile(out), jpeg)
})

test('polarizPaint pollinations maps 402 to PolarizHttpError pathname', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'polariz-paint-'))
  const out = join(dir, 'paint.jpg')
  const fetchImpl = polarizFetchFake({
    'GET /prompt/dusk%20roof': () => new Response('', { status: 402 }),
  })
  const configPath = await writePolarizConfig({})
  await assert.rejects(
    () =>
      polarizPaint(
        { prompt: 'dusk roof', out, engine: 'pollinations' },
        { fetchImpl, configPath, env: {} },
      ),
    (error) =>
      error instanceof PolarizHttpError && error.message === 'HTTP 402 /prompt/dusk%20roof',
  )
})
