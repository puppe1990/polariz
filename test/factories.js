import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { faker } from '@faker-js/faker'

faker.seed(20261210)

export async function writePolarizConfig(payload) {
  const dir = await mkdtemp(join(tmpdir(), 'polariz-'))
  const configPath = join(dir, 'config.json')
  await writeFile(configPath, `${JSON.stringify(payload)}\n`, { mode: 0o600 })
  return configPath
}

export function tinyJpeg() {
  return Buffer.from([0xff, 0xd8, 0xff, 0xd9])
}

export function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

export function binaryResponse(buffer, status = 200, contentType = 'image/jpeg') {
  return new Response(buffer, {
    status,
    headers: { 'content-type': contentType },
  })
}

export function polarizFetchFake(routes) {
  return async (url, init = {}) => {
    const parsed = new URL(String(url))
    const method = (init.method || 'GET').toUpperCase()
    const keys = [
      `${method} ${parsed.pathname}`,
      `${method} ${parsed.origin}${parsed.pathname}`,
      String(url),
    ]
    for (const key of keys) {
      const handler = routes[key]
      if (!handler) continue
      return typeof handler === 'function' ? handler({ url: parsed, init }) : handler
    }
    return jsonResponse({ error: `unexpected ${method} ${parsed.pathname}` }, 599)
  }
}

export function fakeSlide(index, overrides = {}) {
  return {
    index,
    kicker: overrides.kicker ?? faker.lorem.words(2),
    title: overrides.title ?? faker.lorem.words(4),
    body: overrides.body ?? faker.lorem.sentence(),
    imagePrompt: overrides.imagePrompt ?? faker.lorem.sentence(),
    ...overrides,
  }
}

export function fakeBrief(overrides = {}) {
  const slides = overrides.slides ?? [1, 2, 3, 4, 5, 6].map((index) => fakeSlide(index))
  return {
    title: overrides.title ?? faker.lorem.words(5),
    caption: overrides.caption ?? faker.lorem.paragraph(),
    slides,
  }
}

export function geminiEnvelope(brief) {
  return {
    candidates: [{ content: { parts: [{ text: JSON.stringify(brief) }] } }],
  }
}

export function geminiImageEnvelope(base64, mimeType = 'image/jpeg') {
  return {
    candidates: [{ content: { parts: [{ inlineData: { mimeType, data: base64 } }] } }],
  }
}

export function runwareEnvelope({ imageURL, imageBase64, errors } = {}) {
  if (errors) return { errors, data: [] }
  return {
    data: [
      {
        taskType: 'imageInference',
        imageURL: imageURL ?? 'https://im.runware.ai/fake.jpg',
        imageBase64: imageBase64,
      },
    ],
  }
}
