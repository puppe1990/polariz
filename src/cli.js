#!/usr/bin/env node

import { pathToFileURL } from 'node:url'

import { polarizBrief, polarizCompose, polarizGenerate, polarizPaint } from './tools.js'

const HELP = `polariz — carrossel local (Gemini + overlay CSS; paint Gemini, Runware ou Pollinations)

Uso:
  polariz generate --prompt '…' --name 'Hora Solar' --color '#003B32' [--logo logo.png] [--out pasta]
               [--brief-engine gemini] [--brief-model gemini-2.0-flash]
               [--paint-engine gemini|runware|pollinations] [--paint-model gemini-2.5-flash-image]
               [--compose-engine css]
  polariz brief --prompt '…' --name '…' --color '#003B32' [--engine gemini] [--model gemini-2.0-flash]
  polariz paint --prompt '…' --out paint.jpg [--engine gemini|runware|pollinations] [--model …]
  polariz compose --image paint.jpg --name '…' --color '#003B32' --kicker '…' --title '…' --body '…' --index 1 [--total 6] [--logo logo.png] --out 01.jpg [--engine css]

Auth: POLARIZ_GEMINI_KEY / POLARIZ_RUNWARE_KEY ou ~/.config/polariz/config.json (0600).
Paint default: gemini (Nano Banana, mesma geminiKey). Runware: --paint-engine runware.
Pollinations: --paint-engine pollinations (sem chave; ~45s entre slides).
Saída: 01.jpg–06.jpg (1080×1350) + legenda.txt. Sem S3.
`

function camelFlag(key) {
  return key.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
}

export function parsePolarizArgv(argv) {
  const args = []
  const flags = {}
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--help' || token === '-h') {
      flags.help = true
      continue
    }
    if (token.startsWith('--')) {
      const key = token.slice(2)
      const value = argv[i + 1]
      i += 1
      flags[camelFlag(key)] = value
      continue
    }
    args.push(token)
  }
  return { args, flags }
}

function toIndex(value) {
  const n = Number(value)
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`index inválido: ${value} (esperado inteiro >= 1)`)
  }
  return n
}

async function dispatch(args, flags, opts) {
  const [cmd] = args
  if (!cmd || flags.help) return { help: true }
  if (cmd === 'generate' || cmd === 'gerar') {
    return polarizGenerate(
      {
        prompt: flags.prompt,
        name: flags.name,
        color: flags.color,
        logo: flags.logo,
        out: flags.out,
        briefEngine: flags.briefEngine,
        briefModel: flags.briefModel,
        paintEngine: flags.paintEngine,
        paintModel: flags.paintModel,
        composeEngine: flags.composeEngine,
      },
      opts,
    )
  }
  if (cmd === 'brief') {
    return polarizBrief(
      {
        prompt: flags.prompt,
        name: flags.name,
        color: flags.color,
        engine: flags.engine || flags.briefEngine,
        model: flags.model || flags.briefModel,
      },
      opts,
    )
  }
  if (cmd === 'paint' || cmd === 'pinta') {
    return polarizPaint(
      {
        prompt: flags.prompt,
        out: flags.out,
        engine: flags.engine || flags.paintEngine,
        model: flags.model || flags.paintModel,
      },
      opts,
    )
  }
  if (cmd === 'compose') {
    return polarizCompose(
      {
        image: flags.image,
        name: flags.name,
        color: flags.color,
        kicker: flags.kicker,
        title: flags.title,
        body: flags.body,
        index: toIndex(flags.index),
        total: flags.total == null ? undefined : Number(flags.total),
        logo: flags.logo,
        out: flags.out,
        engine: flags.engine || flags.composeEngine,
      },
      opts,
    )
  }
  throw new Error('comando desconhecido')
}

export async function runCli(
  argv,
  {
    fetchImpl,
    screenshotImpl,
    env = process.env,
    configPath,
    stdout = process.stdout,
    stderr = process.stderr,
    homedirImpl,
    uuidImpl,
  } = {},
) {
  const { args, flags } = parsePolarizArgv(argv)
  const opts = { fetchImpl, screenshotImpl, env, configPath, homedirImpl, uuidImpl }
  try {
    const result = await dispatch(args, flags, opts)
    if (result?.help) {
      stderr.write(HELP)
      return args.length === 0 || flags.help ? 0 : 1
    }
    stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    return 0
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message === 'comando desconhecido') {
      stderr.write(`${message}\n${HELP}`)
    } else {
      stderr.write(`${message}\n`)
    }
    return 1
  }
}

async function main() {
  const code = await runCli(process.argv.slice(2))
  process.exit(code)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
