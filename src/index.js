#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'

import { polarizBrief, polarizCompose, polarizGenerate, polarizPaint } from './tools.js'

/** Tool list for Polariz carousel jobs. Inject fetchImpl/screenshotImpl in tests.
 * @example buildTools({ fetchImpl, screenshotImpl, configPath, env: {} })
 */
export function buildTools(deps = {}) {
  const opts = () => ({
    fetchImpl: deps.fetchImpl,
    screenshotImpl: deps.screenshotImpl,
    configPath: deps.configPath,
    env: deps.env,
    homedirImpl: deps.homedirImpl,
    uuidImpl: deps.uuidImpl,
  })
  return [
    {
      name: 'polariz_brief',
      description:
        'Gemini texto: 6 slides + legenda a partir de prompt e marca. Só com pedido explícito (brief, gera, gerar, carrossel).',
      schema: {
        prompt: z.string(),
        name: z.string(),
        color: z.string(),
        engine: z.string().optional(),
        model: z.string().optional(),
      },
      run: async (args) => polarizBrief(args, opts()),
    },
    {
      name: 'polariz_paint',
      description:
        'Pinta um JPEG 4:5. Engine gemini (Nano Banana, default), runware (1024×1280) ou pollinations (GET anônimo, 1024×1280). Só com pedido explícito (pinta, gera, gerar).',
      schema: {
        prompt: z.string(),
        out: z.string(),
        engine: z.string().optional(),
        model: z.string().optional(),
      },
      run: async (args) => polarizPaint(args, opts()),
    },
    {
      name: 'polariz_compose',
      description:
        'HTML/CSS: overlay da marca no paint e JPEG 1080×1350. Só com pedido explícito (compose, gera, gerar).',
      schema: {
        image: z.string(),
        name: z.string(),
        color: z.string(),
        kicker: z.string(),
        title: z.string(),
        body: z.string(),
        index: z.number(),
        total: z.number().optional(),
        logo: z.string().optional(),
        out: z.string(),
        engine: z.string().optional(),
      },
      run: async (args) => polarizCompose(args, opts()),
    },
    {
      name: 'polariz_generate',
      description:
        'Carrossel completo: brief + 6 paints + overlay em pasta local. Paint default Gemini. Pollinations: paintEngine pollinations, ~45s entre slides. Só com pedido explícito (gera, gerar, carrossel). Sem S3.',
      schema: {
        prompt: z.string(),
        name: z.string(),
        color: z.string(),
        logo: z.string().optional(),
        out: z.string().optional(),
        briefEngine: z.string().optional(),
        briefModel: z.string().optional(),
        paintEngine: z.string().optional(),
        paintModel: z.string().optional(),
        composeEngine: z.string().optional(),
      },
      run: async (args) => polarizGenerate(args, opts()),
    },
  ]
}

export const TOOLS = buildTools()

function asToolResult(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
}

function asToolError(error) {
  return { content: [{ type: 'text', text: error.message }], isError: true }
}

function registerTool(server, tool) {
  server.tool(tool.name, tool.description, tool.schema, async (args) => {
    try {
      return asToolResult(await tool.run(args))
    } catch (error) {
      return asToolError(error)
    }
  })
}

/** Stdio MCP named polariz. Inject fetchImpl in tests.
 * @example createServer({ fetchImpl, configPath, env: {} })
 */
export function createServer(deps = {}) {
  const server = new McpServer({ name: 'polariz', version: '1.0.0' })
  for (const tool of buildTools(deps)) registerTool(server, tool)
  return server
}

async function main() {
  const server = createServer()
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error('polariz MCP Server running on stdio')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(console.error)
}
