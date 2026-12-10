import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { MISSING_GEMINI_MESSAGE } from '../src/config.js'
import { buildBriefPrompt, normalizeColor, parseBrief, polarizBrief } from '../src/brief.js'
import {
  fakeBrief,
  geminiEnvelope,
  jsonResponse,
  polarizFetchFake,
  writePolarizConfig,
} from './factories.js'

test('normalizeColor expands #RGB and lowercases #RRGGBB', () => {
  assert.equal(normalizeColor('#0e7'), '#00ee77')
  assert.equal(normalizeColor('#003B32'), '#003b32')
})

test('normalizeColor rejects a non-hex color with the received value', () => {
  assert.throws(
    () => normalizeColor('tomato'),
    (error) => error.message === 'cor inválida: tomato (esperado #RGB ou #RRGGBB)',
  )
})

test('parseBrief accepts 6 slides and trims fields', () => {
  const parsed = parseBrief({
    title: '  Protocolo  ',
    caption: '  legenda  ',
    slides: [1, 2, 3, 4, 5, 6].map((index) => ({
      index,
      kicker: ` k${index} `,
      title: ` t${index} `,
      body: ` b${index} `,
      imagePrompt: ` p${index} `,
    })),
  })
  assert.equal(parsed.title, 'Protocolo')
  assert.equal(parsed.slides.length, 6)
  assert.equal(parsed.slides[0].kicker, 'k1')
})

test('parseBrief rejects a short slides array', () => {
  assert.throws(
    () => parseBrief({ title: 'A', caption: 'B', slides: [{}, {}] }),
    (error) => error.message === 'slides deve ter 6 itens: 2',
  )
})

test('parseBrief rejects a slide missing imagePrompt', () => {
  const slides = [1, 2, 3, 4, 5, 6].map((index) => ({
    index,
    kicker: 'k',
    title: 't',
    body: 'b',
    imagePrompt: index === 3 ? '' : 'scene',
  }))
  assert.throws(
    () => parseBrief({ title: 'A', caption: 'B', slides }),
    (error) => error.message === 'slide 3 sem imagePrompt: ',
  )
})

test('polarizBrief strips json fences and returns compact slides', async () => {
  const brief = fakeBrief({ title: 'Na cabeça', caption: '#horasolar' })
  const fenced = `\`\`\`json\n${JSON.stringify(brief)}\n\`\`\``
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': () =>
      jsonResponse({ candidates: [{ content: { parts: [{ text: fenced }] } }] }),
  })
  const configPath = await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' })
  const result = await polarizBrief(
    { prompt: 'protocolo na cabeça', name: 'Hora Solar', color: '#003B32' },
    { fetchImpl, configPath, env: {} },
  )
  assert.equal(result.title, 'Na cabeça')
  assert.equal(result.caption, '#horasolar')
  assert.equal(result.slides.length, 6)
})

test('polarizBrief sends brand and prompt to Gemini', async () => {
  let captured
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': ({ init }) => {
      captured = JSON.parse(init.body).contents[0].parts[0].text
      return jsonResponse(geminiEnvelope(fakeBrief()))
    },
  })
  const configPath = await writePolarizConfig({ geminiKey: 'g', runwareKey: 'r' })
  await polarizBrief(
    { prompt: 'mito do memorial', name: 'Hora Solar', color: '#003B32' },
    { fetchImpl, configPath, env: {} },
  )
  assert.match(captured, /Hora Solar/)
  assert.match(captured, /#003b32|#003B32/)
  assert.match(captured, /mito do memorial/)
  assert.match(buildBriefPrompt({ prompt: 'x', name: 'N', color: '#000' }), /exactly 6/)
})

test('polarizBrief throws when geminiKey is missing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'polariz-'))
  await assert.rejects(
    () =>
      polarizBrief(
        { prompt: 'x', name: 'N', color: '#000' },
        { configPath: join(dir, 'missing.json'), env: {} },
      ),
    (error) => error.message === MISSING_GEMINI_MESSAGE,
  )
})
