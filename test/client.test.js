import assert from 'node:assert/strict'
import test from 'node:test'

import {
  PolarizHttpError,
  downloadBinary,
  geminiHop,
  geminiImageHop,
  geminiInlineImage,
  runwareHop,
  timeoutForVendor,
} from '../src/client.js'
import {
  geminiEnvelope,
  geminiImageEnvelope,
  jsonResponse,
  polarizFetchFake,
  runwareEnvelope,
  tinyJpeg,
  writePolarizConfig,
} from './factories.js'

async function authOpts(fetchImpl) {
  const configPath = await writePolarizConfig({
    geminiKey: 'gemini-test',
    runwareKey: 'runware-test',
  })
  return { fetchImpl, configPath, env: {} }
}

test('timeoutForVendor is 45s gemini and 90s image hops', () => {
  assert.equal(timeoutForVendor('gemini'), 45000)
  assert.equal(timeoutForVendor('gemini-image'), 90000)
  assert.equal(timeoutForVendor('runware'), 90000)
})

test('geminiHop posts JSON mime and reads candidate text', async () => {
  let captured
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': ({ init, url }) => {
      captured = { body: JSON.parse(init.body), key: url.searchParams.get('key') }
      return jsonResponse(geminiEnvelope({ ok: true }))
    },
  })
  const text = await geminiHop({ prompt: 'olá', ...(await authOpts(fetchImpl)) })
  assert.equal(JSON.parse(text).ok, true)
  assert.equal(captured.key, 'gemini-test')
  assert.equal(captured.body.generationConfig.responseMimeType, 'application/json')
  assert.equal(captured.body.contents[0].parts[0].text, 'olá')
})

test('geminiHop maps 401 to chave Gemini inválida', async () => {
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': () => jsonResponse({}, 401),
  })
  const opts = await authOpts(fetchImpl)
  await assert.rejects(
    () => geminiHop({ prompt: 'x', ...opts }),
    (error) => error.message === 'chave Gemini inválida',
  )
})

test('geminiHop throws HTTP status pathname without the key or body', async () => {
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': () =>
      jsonResponse({ error: { message: 'secret-key-leak' } }, 503),
  })
  const opts = await authOpts(fetchImpl)
  await assert.rejects(
    () => geminiHop({ prompt: 'x', ...opts }),
    (error) =>
      error instanceof PolarizHttpError &&
      error.message === 'HTTP 503 /v1beta/models/gemini-2.0-flash:generateContent' &&
      !error.message.includes('key') &&
      !error.message.includes('secret'),
  )
})

test('geminiHop maps a network error to the host message', async () => {
  const fetchImpl = async () => {
    throw new TypeError('fetch failed')
  }
  const opts = await authOpts(fetchImpl)
  await assert.rejects(
    () => geminiHop({ prompt: 'x', ...opts }),
    (error) => error.message === 'Gemini indisponível em generativelanguage.googleapis.com',
  )
})

test('runwareHop posts 1024×1280 inference with Bearer', async () => {
  let captured
  const fetchImpl = polarizFetchFake({
    'POST /v1': ({ init }) => {
      captured = { body: JSON.parse(init.body), auth: init.headers.Authorization }
      return jsonResponse(runwareEnvelope({ imageURL: 'https://im.runware.ai/a.jpg' }))
    },
  })
  const image = await runwareHop({
    prompt: 'solar roof dusk',
    width: 1024,
    height: 1280,
    uuidImpl: () => 'task-uuid',
    ...(await authOpts(fetchImpl)),
  })
  assert.equal(image.imageURL, 'https://im.runware.ai/a.jpg')
  assert.equal(captured.auth, 'Bearer runware-test')
  assert.equal(captured.body[0].taskType, 'imageInference')
  assert.equal(captured.body[0].width, 1024)
  assert.equal(captured.body[0].height, 1280)
  assert.equal(captured.body[0].taskUUID, 'task-uuid')
})

test('runwareHop maps 401 to chave Runware inválida', async () => {
  const fetchImpl = polarizFetchFake({
    'POST /v1': () => jsonResponse({}, 401),
  })
  const opts = await authOpts(fetchImpl)
  await assert.rejects(
    () => runwareHop({ prompt: 'x', width: 1024, height: 1280, ...opts }),
    (error) => error.message === 'chave Runware inválida',
  )
})

test('runwareHop surfaces vendor errors[0].message', async () => {
  const fetchImpl = polarizFetchFake({
    'POST /v1': () =>
      jsonResponse(runwareEnvelope({ errors: [{ message: 'invalidWidthOrHeight' }] })),
  })
  const opts = await authOpts(fetchImpl)
  await assert.rejects(
    () => runwareHop({ prompt: 'x', width: 1080, height: 1350, ...opts }),
    (error) => error.message === 'invalidWidthOrHeight',
  )
})

test('geminiImageHop posts IMAGE 4:5 and returns inline bytes', async () => {
  const jpeg = tinyJpeg()
  let captured
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.5-flash-image:generateContent': ({ init, url }) => {
      captured = { body: JSON.parse(init.body), key: url.searchParams.get('key') }
      return jsonResponse(geminiImageEnvelope(jpeg.toString('base64')))
    },
  })
  const bytes = await geminiImageHop({
    prompt: 'dusk roof',
    model: 'gemini-2.5-flash-image',
    ...(await authOpts(fetchImpl)),
  })
  assert.deepEqual(bytes, jpeg)
  assert.equal(captured.key, 'gemini-test')
  assert.deepEqual(captured.body.generationConfig.responseModalities, ['IMAGE'])
  assert.equal(captured.body.generationConfig.imageConfig.aspectRatio, '4:5')
})

test('geminiImageHop throws HTTP pathname without the key', async () => {
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.5-flash-image:generateContent': () =>
      jsonResponse({ error: { message: 'secret-key-leak' } }, 503),
  })
  const opts = await authOpts(fetchImpl)
  await assert.rejects(
    () => geminiImageHop({ prompt: 'x', model: 'gemini-2.5-flash-image', ...opts }),
    (error) =>
      error instanceof PolarizHttpError &&
      error.message === 'HTTP 503 /v1beta/models/gemini-2.5-flash-image:generateContent' &&
      !error.message.includes('key') &&
      !error.message.includes('secret'),
  )
})

test('geminiInlineImage reads inline_data snake case', () => {
  const jpeg = tinyJpeg()
  const bytes = geminiInlineImage({
    candidates: [
      {
        content: {
          parts: [{ inline_data: { mime_type: 'image/jpeg', data: jpeg.toString('base64') } }],
        },
      },
    ],
  })
  assert.deepEqual(bytes, jpeg)
})

test('geminiInlineImage throws when parts have no image', () => {
  assert.throws(
    () => geminiInlineImage({ candidates: [{ content: { parts: [{ text: 'hi' }] } }] }),
    (error) => error.message === 'resposta Gemini sem imagem',
  )
})

test('downloadBinary returns the jpeg buffer', async () => {
  const jpeg = tinyJpeg()
  const fetchImpl = polarizFetchFake({
    'GET /fake.jpg': () => new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }),
  })
  const bytes = await downloadBinary('https://im.runware.ai/fake.jpg', { fetchImpl })
  assert.deepEqual(bytes, jpeg)
})
