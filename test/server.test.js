import assert from 'node:assert/strict'
import test from 'node:test'

import { TOOLS, buildTools, createServer } from '../src/index.js'

const TOOL_NAMES = ['polariz_brief', 'polariz_paint', 'polariz_compose', 'polariz_generate']

test('buildTools names the four polariz jobs', () => {
  assert.deepEqual(
    buildTools().map((tool) => tool.name),
    TOOL_NAMES,
  )
  assert.deepEqual(
    TOOLS.map((tool) => tool.name),
    TOOL_NAMES,
  )
})

test('createServer is a function', () => {
  assert.equal(typeof createServer, 'function')
  const server = createServer({ env: {} })
  assert.equal(server instanceof Object, true)
})

test('polariz_generate schema requires prompt name color', () => {
  const tool = TOOLS.find((item) => item.name === 'polariz_generate')
  assert.equal(tool.schema.prompt.isOptional(), false)
  assert.equal(tool.schema.name.isOptional(), false)
  assert.equal(tool.schema.color.isOptional(), false)
  assert.equal(tool.schema.logo.isOptional(), true)
  assert.equal(tool.schema.out.isOptional(), true)
  assert.equal(tool.schema.paintEngine.isOptional(), true)
  assert.equal(tool.schema.paintModel.isOptional(), true)
  assert.equal(tool.schema.briefEngine.isOptional(), true)
})

test('polariz_compose schema requires image and index', () => {
  const tool = TOOLS.find((item) => item.name === 'polariz_compose')
  assert.equal(tool.schema.image.isOptional(), false)
  assert.equal(tool.schema.index.isOptional(), false)
  assert.equal(tool.schema.total.isOptional(), true)
})

test('write tools mention explicit PT-BR verbs and skip claim/s3', () => {
  const byName = Object.fromEntries(TOOLS.map((tool) => [tool.name, tool.description]))
  assert.match(byName.polariz_brief, /gera|brief/)
  assert.match(byName.polariz_paint, /pinta/)
  assert.match(byName.polariz_compose, /compose/)
  assert.match(byName.polariz_generate, /gera|gerar/)
  assert.match(byName.polariz_generate, /S3/)
  assert.equal(
    TOOLS.some((tool) => /claim|publicar|s3_/i.test(tool.name)),
    false,
  )
})
