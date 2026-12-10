import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  buildSlideHtml,
  escapeHtml,
  polarizCompose,
} from '../src/compose.js'
import { tinyJpeg } from './factories.js'

test('escapeHtml encodes tags in titles', () => {
  assert.equal(escapeHtml('<script>x</script>'), '&lt;script&gt;x&lt;/script&gt;')
})

test('buildSlideHtml includes brand chrome and the counter', () => {
  const html = buildSlideHtml({
    paintUri: 'data:image/jpeg;base64,xx',
    name: 'Hora Solar',
    color: '#003b32',
    kicker: 'Protocolo',
    title: 'Na cabeça',
    body: 'O memorial não é PDF.',
    index: 1,
    total: 6,
  })
  assert.match(html, /Hora Solar/)
  assert.match(html, /01 \/ 06/)
  assert.match(html, /#003b32/)
  assert.match(html, /Protocolo/)
  assert.match(html, /Na cabeça/)
  assert.match(html, /width:1080px/)
  assert.match(html, /height:1350px/)
})

test('buildSlideHtml escapes a title that looks like HTML', () => {
  const html = buildSlideHtml({
    paintUri: 'data:image/jpeg;base64,xx',
    name: 'N',
    color: '#000000',
    kicker: 'k',
    title: '<img src=x>',
    body: 'b',
    index: 2,
  })
  assert.match(html, /&lt;img src=x&gt;/)
  assert.equal(html.includes('<img src=x>'), false)
})

test('polarizCompose calls screenshotImpl at 1080×1350 and writes jpeg', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'polariz-compose-'))
  const image = join(dir, 'paint.jpg')
  const out = join(dir, '01.jpg')
  await writeFile(image, tinyJpeg())
  let captured
  const jpeg = tinyJpeg()
  const result = await polarizCompose(
    {
      image,
      name: 'Hora Solar',
      color: '#003B32',
      kicker: 'K',
      title: 'T',
      body: 'B',
      index: 1,
      out,
    },
    {
      screenshotImpl: async (args) => {
        captured = args
        return jpeg
      },
    },
  )
  assert.equal(result.width, SLIDE_WIDTH)
  assert.equal(result.height, SLIDE_HEIGHT)
  assert.equal(result.engine, 'css')
  assert.equal(captured.width, 1080)
  assert.equal(captured.height, 1350)
  assert.match(captured.html, /Hora Solar/)
  assert.match(captured.html, /01 \/ 06/)
  assert.deepEqual(await readFile(out), jpeg)
})
