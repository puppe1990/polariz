import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { MISSING_RUNWARE_MESSAGE } from '../src/config.js'
import { DEFAULT_GEMINI_IMAGE_MODEL } from '../src/engines.js'
import { defaultOutDir, polarizGenerate, slugBrandName } from '../src/generate.js'
import {
  fakeBrief,
  geminiEnvelope,
  geminiImageEnvelope,
  jsonResponse,
  polarizFetchFake,
  runwareEnvelope,
  tinyJpeg,
  writePolarizConfig,
} from './factories.js'

function generateFetch() {
  const counts = { brief: 0, image: 0, runware: 0 }
  const jpeg = tinyJpeg()
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': () => {
      counts.brief += 1
      return jsonResponse(geminiEnvelope(fakeBrief({ caption: 'legenda do carrossel' })))
    },
    'POST /v1beta/models/gemini-2.5-flash-image:generateContent': () => {
      counts.image += 1
      return jsonResponse(geminiImageEnvelope(jpeg.toString('base64')))
    },
    'POST /v1': () => {
      counts.runware += 1
      return jsonResponse(runwareEnvelope({ imageURL: 'https://im.runware.ai/fake.jpg' }))
    },
    'GET /fake.jpg': () => new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }),
  })
  return { fetchImpl, counts, jpeg }
}

test('slugBrandName lowercases and hyphenates', () => {
  assert.equal(slugBrandName('Hora Solar'), 'hora-solar')
  assert.equal(slugBrandName('Selo Certo'), 'selo-certo')
})

test('defaultOutDir lives under Downloads/polariz-slug', () => {
  assert.equal(
    defaultOutDir('Hora Solar', () => '/home/matheus'),
    '/home/matheus/Downloads/polariz-hora-solar',
  )
})

test('polarizGenerate writes 01-06.jpg and legenda.txt', async () => {
  const out = await mkdtemp(join(tmpdir(), 'polariz-out-'))
  const { fetchImpl, counts, jpeg } = generateFetch()
  const configPath = await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' })
  const result = await polarizGenerate(
    { prompt: 'protocolo na cabeça', name: 'Hora Solar', color: '#003B32', out },
    {
      fetchImpl,
      configPath,
      env: {},
      screenshotImpl: async () => jpeg,
    },
  )
  assert.equal(result.dir, out)
  assert.equal(result.caption, 'legenda do carrossel')
  assert.deepEqual(result.files, [
    '01.jpg',
    '02.jpg',
    '03.jpg',
    '04.jpg',
    '05.jpg',
    '06.jpg',
    'legenda.txt',
  ])
  assert.equal(result.paintEngine, 'gemini')
  assert.equal(result.paintModel, DEFAULT_GEMINI_IMAGE_MODEL)
  assert.equal(result.briefEngine, 'gemini')
  assert.equal(result.composeEngine, 'css')
  assert.equal(counts.brief, 1)
  assert.equal(counts.image, 6)
  assert.equal(counts.runware, 0)
  assert.equal((await readFile(join(out, 'legenda.txt'), 'utf8')).trim(), 'legenda do carrossel')
  assert.deepEqual(await readFile(join(out, '01.jpg')), jpeg)
  const names = await readdir(out)
  assert.equal(names.includes('.paint'), false)
})

test('polarizGenerate uses Downloads slug when out is omitted', async () => {
  const home = await mkdtemp(join(tmpdir(), 'polariz-home-'))
  const { fetchImpl, jpeg } = generateFetch()
  const configPath = await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' })
  const result = await polarizGenerate(
    { prompt: 'x', name: 'Hora Solar', color: '#003B32' },
    {
      fetchImpl,
      configPath,
      env: {},
      screenshotImpl: async () => jpeg,
      homedirImpl: () => home,
    },
  )
  assert.equal(result.dir, join(home, 'Downloads', 'polariz-hora-solar'))
})

test('polarizGenerate default paint gemini does not require runwareKey', async () => {
  const out = await mkdtemp(join(tmpdir(), 'polariz-out-'))
  const { fetchImpl, jpeg } = generateFetch()
  const result = await polarizGenerate(
    { prompt: 'x', name: 'N', color: '#000', out },
    {
      fetchImpl,
      screenshotImpl: async () => jpeg,
      configPath: await writePolarizConfig({ geminiKey: 'g' }),
      env: {},
    },
  )
  assert.equal(result.paintEngine, 'gemini')
  assert.equal(result.files[0], '01.jpg')
})

test('polarizGenerate paintEngine runware requires runwareKey', async () => {
  const configPath = await writePolarizConfig({ geminiKey: 'g' })
  await assert.rejects(
    () =>
      polarizGenerate(
        { prompt: 'x', name: 'N', color: '#000', paintEngine: 'runware' },
        { configPath, env: {} },
      ),
    (error) => error.message === MISSING_RUNWARE_MESSAGE,
  )
})

test('polarizGenerate paintEngine pollinations hits GET /prompt six times', async () => {
  const out = await mkdtemp(join(tmpdir(), 'polariz-out-'))
  const jpeg = tinyJpeg()
  const counts = { brief: 0, pollinations: 0, runware: 0, image: 0 }
  const sleeps = []
  const inner = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': () => {
      counts.brief += 1
      return jsonResponse(geminiEnvelope(fakeBrief({ caption: 'legenda pollinations' })))
    },
    'POST /v1beta/models/gemini-2.5-flash-image:generateContent': () => {
      counts.image += 1
      return jsonResponse(geminiImageEnvelope(jpeg.toString('base64')))
    },
    'POST /v1': () => {
      counts.runware += 1
      return jsonResponse(runwareEnvelope({ imageURL: 'https://im.runware.ai/fake.jpg' }))
    },
  })
  const fetchImpl = async (url, init) => {
    const parsed = new URL(String(url))
    if ((init.method || 'GET').toUpperCase() === 'GET' && parsed.pathname.startsWith('/prompt/')) {
      counts.pollinations += 1
      return new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } })
    }
    return inner(url, init)
  }
  const result = await polarizGenerate(
    { prompt: 'x', name: 'N', color: '#111111', out, paintEngine: 'pollinations' },
    {
      fetchImpl,
      screenshotImpl: async () => jpeg,
      configPath: await writePolarizConfig({ geminiKey: 'g' }),
      env: {},
      pollinationsGapMs: 0,
      sleepImpl: async (ms) => {
        sleeps.push(ms)
      },
    },
  )
  assert.equal(result.paintEngine, 'pollinations')
  assert.equal(result.paintModel, 'flux')
  assert.equal(counts.brief, 1)
  assert.equal(counts.pollinations, 6)
  assert.equal(counts.runware, 0)
  assert.equal(counts.image, 0)
  assert.deepEqual(sleeps, [])
})

test('polarizGenerate pollinations sleeps between paints', async () => {
  const out = await mkdtemp(join(tmpdir(), 'polariz-out-'))
  const jpeg = tinyJpeg()
  const sleeps = []
  const inner = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': () =>
      jsonResponse(geminiEnvelope(fakeBrief())),
  })
  const fetchImpl = async (url, init) => {
    const parsed = new URL(String(url))
    if ((init.method || 'GET').toUpperCase() === 'GET' && parsed.pathname.startsWith('/prompt/')) {
      return new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } })
    }
    return inner(url, init)
  }
  await polarizGenerate(
    { prompt: 'x', name: 'N', color: '#111111', out, paintEngine: 'pollinations' },
    {
      fetchImpl,
      screenshotImpl: async () => jpeg,
      configPath: await writePolarizConfig({ geminiKey: 'g' }),
      env: {},
      sleepImpl: async (ms) => {
        sleeps.push(ms)
      },
    },
  )
  assert.deepEqual(sleeps, [45000, 45000, 45000, 45000, 45000])
})

test('polarizGenerate paintEngine runware hits Runware six times', async () => {
  const out = await mkdtemp(join(tmpdir(), 'polariz-out-'))
  const { fetchImpl, counts, jpeg } = generateFetch()
  const result = await polarizGenerate(
    { prompt: 'x', name: 'N', color: '#111111', out, paintEngine: 'runware' },
    {
      fetchImpl,
      screenshotImpl: async () => jpeg,
      configPath: await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' }),
      env: {},
    },
  )
  assert.equal(result.paintEngine, 'runware')
  assert.equal(counts.brief, 1)
  assert.equal(counts.runware, 6)
  assert.equal(counts.image, 0)
})
