# Polariz engines per step — spec

Date: 2026-12-10
Status: approved (approach 1: `engine` + `model` per step)
Amends: `2026-12-10-polariz-design.md`

## Goal

Each Polariz hop (brief, paint, compose) accepts an **engine** and an
optional **model**. Paint can use the same Gemini API key as the brief
(Nano Banana image), Runware, or anonymous Pollinations. Compose stays local CSS.

Arg/flag wins over config, which wins over defaults. Auth is lazy: only
the engines that will run need keys. Default generate needs only
`geminiKey`.

## Non-goals

- Variant grids (N candidates per slide).
- Automatic fallback (Gemini fail → Runware).
- Extra brief vendors (Grok, Claude).
- Extra compose engines (Figma, baked-in Runware chrome).
- Reel, S3, Instagram, claim, Stripe.
- Live Gemini/Runware/Pollinations in `npm test`.
- Git commit / GitHub until asked.

## 1. Engines

| Step    | Engines v1                          | Default engine | Default model                                                                             |
| ------- | ----------------------------------- | -------------- | ----------------------------------------------------------------------------------------- |
| brief   | `gemini`                            | `gemini`       | `gemini-2.0-flash` (`POLARIZ_GEMINI_MODEL` / `geminiModel`)                               |
| paint   | `gemini`, `runware`, `pollinations` | `gemini`       | Gemini: `gemini-2.5-flash-image`. Runware: `bfl:flux@3-image-klein`. Pollinations: `flux` |
| compose | `css`                               | `css`          | —                                                                                         |

Unknown engine (after trim + lowercase):

```
engine inválido: {value} (esperado gemini|runware|pollinations)
```

The `esperado` list is the engines for **that** step (`gemini` for brief,
`gemini|runware|pollinations` for paint, `css` for compose). Empty/omitted engine uses
the default. Do not throw on omit.

`--paint-model gemini-nano-banana-3` (or MCP `paintModel`) only changes
the Gemini image model id. Same hop.

## 2. Resolution order

For each step:

1. Explicit arg (`engine` / `briefEngine` / `paintEngine` / `composeEngine`
   and `model` / `briefModel` / `paintModel`).
2. Config/env for that step.
3. Default engine, then default model for that engine.

`POLARIZ_GEMINI_MODEL` / file `geminiModel` remains the **brief** model.
`POLARIZ_RUNWARE_MODEL` / file `runwareModel` is the paint model when
paint engine is `runware` and `paintModel` is empty.

## 3. Config and env

`~/.config/polariz/config.json` 0600, env wins per field when non-empty.

```json
{
  "geminiKey": "…",
  "runwareKey": "…",
  "briefEngine": "gemini",
  "briefModel": "gemini-2.0-flash",
  "paintEngine": "gemini",
  "paintModel": "gemini-2.5-flash-image",
  "composeEngine": "css",
  "geminiModel": "gemini-2.0-flash",
  "runwareModel": "bfl:flux@3-image-klein",
  "geminiUrl": "https://generativelanguage.googleapis.com",
  "runwareUrl": "https://api.runware.ai/v1"
}
```

| Env                          | File field          | Role                                    |
| ---------------------------- | ------------------- | --------------------------------------- |
| `POLARIZ_BRIEF_ENGINE`       | `briefEngine`       | brief engine                            |
| `POLARIZ_BRIEF_MODEL`        | `briefModel`        | brief model; else `geminiModel`         |
| `POLARIZ_PAINT_ENGINE`       | `paintEngine`       | paint engine (default `gemini`)         |
| `POLARIZ_PAINT_MODEL`        | `paintModel`        | paint model for the chosen engine       |
| `POLARIZ_COMPOSE_ENGINE`     | `composeEngine`     | compose engine (default `css`)          |
| `POLARIZ_GEMINI_MODEL`       | `geminiModel`       | brief model fallback                    |
| `POLARIZ_RUNWARE_MODEL`      | `runwareModel`      | runware paint model fallback            |
| `POLARIZ_POLLINATIONS_MODEL` | `pollinationsModel` | pollinations paint model (`flux`)       |
| `POLARIZ_POLLINATIONS_URL`   | `pollinationsUrl`   | default `https://image.pollinations.ai` |
| existing key/url envs        | existing            | unchanged                               |

Never put keys in `config.toml`.

## 4. Auth

| Engine         | Key required         |
| -------------- | -------------------- |
| `gemini`       | `requireGeminiAuth`  |
| `runware`      | `requireRunwareAuth` |
| `pollinations` | none                 |
| `css`          | none                 |

`polariz_generate` authenticates brief engine + paint engine. It does
**not** call `requirePolarizAuth` (both keys). Default generate with
paint `gemini` works with only `geminiKey`.

Paint `runware` without `runwareKey` still throws
`configure POLARIZ_RUNWARE_KEY ou ~/.config/polariz/config.json (runwareKey)`.

Keep `requirePolarizAuth` as a helper that requires both keys; generate
stops using it.

## 5. Gemini image hop (paint engine `gemini`)

Same host and query-key pattern as the brief hop.

`POST {geminiUrl}/v1beta/models/{model}:generateContent?key={geminiKey}`

Body:

```json
{
  "contents": [{ "parts": [{ "text": "<scene prompt>" }] }],
  "generationConfig": {
    "responseModalities": ["IMAGE"],
    "imageConfig": { "aspectRatio": "4:5" }
  }
}
```

Timeout **90 s**. Parse `candidates[0].content.parts[]` for
`inlineData` / `inline_data` `{ mimeType, data }` base64. Write those
bytes to `out`. Scene-only prompt (no UI chrome). Compose CSS still
adds logo/name/color/`01 / 06` and screenshots to 1080×1350.

401/403 → `chave Gemini inválida`. Network →
`Gemini indisponível em {host}`. Other HTTP → `HTTP {status} {pathname}`
with no query/key/body. Empty parts → `resposta Gemini sem imagem`.

Do not send 1080×1350 to Runware. Gemini 4:5 1K is whatever the model
returns (~928×1152); compose `object-fit: cover` handles it. Paint
result includes `engine` and `model`. Runware still returns
`width` 1024 `height` 1280.

## 5b. Pollinations hop (paint engine `pollinations`)

Anonymous GET. No key.

`GET {pollinationsUrl}/prompt/{encodeURIComponent(prompt)}?width=1024&height=1280&nologo=true&model={model}`

Default URL `https://image.pollinations.ai`. Default model `flux`.
Timeout **90 s**. Bytes are the JPEG body. Empty body →
`resposta Pollinations sem imagem`. Network →
`Pollinations indisponível em {host}`. Other HTTP →
`HTTP {status} {pathname}` (pathname includes the encoded prompt; not a
secret). No 402 retry in the hop. Generate waits **45 s** between the
six paints (`pollinationsGapMs` / `sleepImpl` injectable; tests use `0`).

## 6. MCP and CLI

Optional fields:

| Surface            | Fields                                                                         |
| ------------------ | ------------------------------------------------------------------------------ |
| `polariz_brief`    | `engine?`, `model?`                                                            |
| `polariz_paint`    | `engine?`, `model?` (+ existing `prompt`, `out`)                               |
| `polariz_compose`  | `engine?`                                                                      |
| `polariz_generate` | `briefEngine?`, `briefModel?`, `paintEngine?`, `paintModel?`, `composeEngine?` |

CLI flags: `--brief-engine` `--brief-model` `--paint-engine`
`--paint-model` `--compose-engine`.

Compact generate JSON also returns the resolved engines/models:

```
{
  dir, title, caption, files,
  briefEngine, briefModel,
  paintEngine, paintModel,
  composeEngine
}
```

No keys, no image bytes.

Explicit verbs unchanged (`gera`, `gerar`, `pinta`, `compose`, `brief`,
`carrossel`).

## 7. Files

```
src/engines.js    STEP_ENGINES, resolveStep, requireStepAuth
src/config.js     new engine/model fields; requirePolarizAuth kept
src/client.js     geminiHop accepts model; geminiImageHop
src/brief.js      pass engine/model into resolve + hop
src/paint.js      dispatch gemini | runware | pollinations
src/compose.js    reject non-css engine
src/generate.js   resolve three steps; lazy auth
src/index.js      optional schema fields
src/cli.js        flags + help
test/engines.test.js
test/*            default paint is Gemini image; runware is explicit
```

## 8. Tests

`npm test`. `fetchImpl` injected. Never hit live vendors.

Cover:

- `resolveStep` defaults, lowercase, invalid engine message with received value
- env `POLARIZ_PAINT_ENGINE` / `POLARIZ_PAINT_MODEL`
- `geminiImageHop` posts IMAGE + aspectRatio 4:5; 401 pathname without key
- `polarizPaint` default writes Gemini inlineData jpeg
- `polarizPaint` `engine: 'runware'` still 1024×1280 and requires runwareKey
- `polarizGenerate` default: 1 brief + 6 Gemini image hops; **no** runwareKey
- `polarizGenerate` `paintEngine: 'runware'` requires runwareKey and hits `/v1`
- `polarizPaint` `engine: 'pollinations'` GET `/prompt/…` without keys
- `polarizGenerate` `paintEngine: 'pollinations'` six GETs, gap 0 in tests
- CLI `--paint-engine runware` / `--paint-model gemini-nano-banana-3`
- MCP schema optional engine fields

## 9. Skill

`/polariz`: paint default Gemini Nano Banana (`gemini-2.5-flash-image`)
on `geminiKey`. Runware is `--paint-engine runware`. Pollinations is
`--paint-engine pollinations` (no key, 45s between slides). Do not echo
keys. Do not `/mcps r`.
