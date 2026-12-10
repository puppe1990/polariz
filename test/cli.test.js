import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { parsePolarizArgv, runCli } from '../src/cli.js'
import {
  fakeBrief,
  geminiEnvelope,
  geminiImageEnvelope,
  jsonResponse,
  polarizFetchFake,
  tinyJpeg,
  writePolarizConfig,
} from './factories.js'

test('parsePolarizArgv collects kebab flags', () => {
  const parsed = parsePolarizArgv([
    'generate',
    '--prompt',
    'protocolo',
    '--name',
    'Hora Solar',
    '--color',
    '#003B32',
    '--out',
    '/tmp/out',
    '--paint-engine',
    'runware',
    '--paint-model',
    'bfl:flux@3-image-klein',
  ])
  assert.deepEqual(parsed.args, ['generate'])
  assert.equal(parsed.flags.prompt, 'protocolo')
  assert.equal(parsed.flags.name, 'Hora Solar')
  assert.equal(parsed.flags.color, '#003B32')
  assert.equal(parsed.flags.out, '/tmp/out')
  assert.equal(parsed.flags.paintEngine, 'runware')
  assert.equal(parsed.flags.paintModel, 'bfl:flux@3-image-klein')
})

test('runCli generate prints JSON with files on stdout', async () => {
  const out = await mkdtemp(join(tmpdir(), 'polariz-cli-'))
  const jpeg = tinyJpeg()
  const fetchImpl = polarizFetchFake({
    'POST /v1beta/models/gemini-2.0-flash:generateContent': () =>
      jsonResponse(geminiEnvelope(fakeBrief({ caption: 'cap' }))),
    'POST /v1beta/models/gemini-2.5-flash-image:generateContent': () =>
      jsonResponse(geminiImageEnvelope(jpeg.toString('base64'))),
  })
  const chunks = []
  const errors = []
  const code = await runCli(
    ['generate', '--prompt', 'x', '--name', 'Hora Solar', '--color', '#003B32', '--out', out],
    {
      fetchImpl,
      screenshotImpl: async () => jpeg,
      configPath: await writePolarizConfig({ geminiKey: 'g' }),
      env: {},
      stdout: { write: (chunk) => chunks.push(chunk) },
      stderr: { write: (chunk) => errors.push(chunk) },
    },
  )
  assert.equal(code, 0)
  const printed = JSON.parse(chunks.join(''))
  assert.equal(printed.dir, out)
  assert.equal(printed.files.length, 7)
  assert.equal(errors.join(''), '')
})

test('runCli unknown command exits 1 with help on stderr', async () => {
  const errors = []
  const code = await runCli(['nope'], {
    env: {},
    stdout: { write: () => {} },
    stderr: { write: (chunk) => errors.push(chunk) },
  })
  assert.equal(code, 1)
  assert.match(errors.join(''), /polariz generate/)
})

test('runCli --help exits 0', async () => {
  const errors = []
  const code = await runCli(['--help'], {
    env: {},
    stdout: { write: () => {} },
    stderr: { write: (chunk) => errors.push(chunk) },
  })
  assert.equal(code, 0)
  assert.match(errors.join(''), /POLARIZ_GEMINI_KEY/)
})
