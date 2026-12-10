# Polariz CLI + MCP — spec

Date: 2026-12-10
Status: approved (architecture 1: staged job tools + CLI one-shot)
Amended: `2026-12-10-polariz-engines-design.md` (engine + model per step; default paint Gemini)

## Goal

An agent (and a human in the terminal) can generate a 6-slide Instagram
carousel from a **prompt + brand** (name, hex color, optional logo) and
write JPEG files to a local folder.

Pipeline (same vendors Posttar uses for carousel, without Posttar):

1. Gemini writes 6 slide texts + caption + image prompts.
2. Runware paints each slide at 4:5 (1024×1280).
3. Local CSS chrome (logo, name, color, `01 / 06`) overlays the paint and
   screenshots to 1080×1350 JPEG.

Polariz is a new product at `ferramentas/polariz`. It is not an extension of
`posttar-mcp`. Guest Posttar cannot take a custom prompt; Polariz exists so
Matheus can pass `--prompt`.

## Non-goals

- Reel / Remotion Lambda / TTS / S3 / Supabase.
- Instagram scrape, DNA, or publish (skill `/instagram` / `/posttar`).
- Claim, WhatsApp, Stripe, Meta CAPI.
- Saving generated files to object storage.
- Live Gemini or Runware inside `npm test`.
- GitHub repo until asked.
- Husky / LICENSE until asked.
- Echo `POLARIZ_GEMINI_KEY`, `POLARIZ_RUNWARE_KEY`, or the JSON file.

## Approach

Chosen: **1** — four job tools (`brief`, `paint`, `compose`, `generate`) plus
CLI `polariz generate`. Agent can stage; human one-shots.

Rejected: **2** (MCP-only, no CLI). Rejected: **3** (HTML-only, no Runware).

Name: **Polariz**. CLI bin `polariz`. MCP name `polariz`. MCP bin
`polariz-mcp`. Folder `ferramentas/polariz`.

## 1. Repo

| Piece     | Path                  | GitHub           |
| --------- | --------------------- | ---------------- |
| CLI + MCP | `ferramentas/polariz` | none until asked |

Skill `/polariz` at `~/.agents/skills/polariz/` with the usual Grok /
Command Code / Codex / Claude symlinks. Grok stdio server name `polariz`.

Stack: Node 22 ESM, `@modelcontextprotocol/sdk` + zod, `node --test` +
`@faker-js/faker` seed `20261210`. No TypeScript. Prettier + ESLint like
`posttar-mcp`. Skip husky.

## 2. Auth and config

File `~/.config/polariz/config.json` mode `0600`:

```json
{
  "geminiKey": "…",
  "runwareKey": "…",
  "geminiModel": "gemini-2.0-flash",
  "runwareModel": "bfl:flux@3-image-klein",
  "geminiUrl": "https://generativelanguage.googleapis.com",
  "runwareUrl": "https://api.runware.ai/v1"
}
```

Env wins per field when non-empty:

| Env                     | File field     | Default                                     |
| ----------------------- | -------------- | ------------------------------------------- |
| `POLARIZ_GEMINI_KEY`    | `geminiKey`    | —                                           |
| `POLARIZ_RUNWARE_KEY`   | `runwareKey`   | —                                           |
| `POLARIZ_GEMINI_MODEL`  | `geminiModel`  | `gemini-2.0-flash`                          |
| `POLARIZ_RUNWARE_MODEL` | `runwareModel` | `bfl:flux@3-image-klein`                    |
| `POLARIZ_GEMINI_URL`    | `geminiUrl`    | `https://generativelanguage.googleapis.com` |
| `POLARIZ_RUNWARE_URL`   | `runwareUrl`   | `https://api.runware.ai/v1`                 |
| `POLARIZ_CONFIG_PATH`   | —              | `~/.config/polariz/config.json`             |

Never put keys in `config.toml` / `mcp.json`.

`requireGeminiAuth` / `requireRunwareAuth` / `requirePolarizAuth` (both).
Missing:

- `configure POLARIZ_GEMINI_KEY ou ~/.config/polariz/config.json (geminiKey)`
- `configure POLARIZ_RUNWARE_KEY ou ~/.config/polariz/config.json (runwareKey)`

`polariz_compose` needs no keys (local HTML + screenshot).

## 3. Vendors

### Gemini (brief)

`POST {geminiUrl}/v1beta/models/{model}:generateContent?key={geminiKey}`

Body: `contents[0].parts[0].text` = the brief prompt.
`generationConfig.responseMimeType` = `application/json`.

Timeout 45 s. Parse `candidates[0].content.parts[0].text`. Strip optional

````json fences. Validate compact brief.

401 → `chave Gemini inválida`. Network → `Gemini indisponível em {host}`.
Other HTTP → `HTTP {status} {pathname}` (pathname only — the key is in the
query). Never dump the body.

### Runware (paint)

`POST {runwareUrl}` JSON array, `Authorization: Bearer {runwareKey}`.

```json
[
  {
    "taskType": "imageInference",
    "taskUUID": "<uuid>",
    "positivePrompt": "…",
    "width": 1024,
    "height": 1280,
    "model": "bfl:flux@3-image-klein",
    "numberResults": 1,
    "outputFormat": "JPEG"
  }
]
````

Width and height **must be divisible by 64**. 1080×1350 is invalid. Paint
at **1024×1280** (exact 4:5), then compose/screenshot to 1080×1350.

Timeout 90 s per image. Response `data[].imageURL` (download) or
`data[].imageBase64`. `errors[0].message` if present.

401 → `chave Runware inválida`. Network → `Runware indisponível em {host}`.
Other HTTP → `HTTP {status} {pathname}` without body.

Do not send 1080×1350 to Runware. Do not bake slide text into the image
prompt as the only chrome — models garble glyphs. Chrome is CSS.

### Compose (local)

HTML overlay + injected `screenshotImpl`. Default implementation uses
Playwright (`chromium`, viewport 1080×1350, JPEG quality 88). Tests inject
a fake that returns a JPEG buffer. Playwright is an optional dependency;
tests never launch a browser.

Chrome (CSS, not AI):

- full-bleed painted image (`object-fit: cover`)
- bottom veil mixed with brand color
- top: optional logo + brand name | `01 / 06`
- lower third: kicker, title, body (escaped HTML)

Escape user text. Hex color only after `normalizeColor`.

## 4. Brief JSON

Always **6** slides.

```json
{
  "title": "…",
  "caption": "…",
  "slides": [
    {
      "index": 1,
      "kicker": "…",
      "title": "…",
      "body": "…",
      "imagePrompt": "…"
    }
  ]
}
```

Copy in PT-BR. `imagePrompt` in English, scene-only (no UI chrome, no
legible poster text). Caption is the Instagram caption (hashtags ok).

`parseBrief` errors include the received value:

- `slides deve ter 6 itens: {length}`
- `slide {n} sem {field}: {value}`
- `JSON Gemini inválido: {prefix}`

`normalizeColor`: `#RGB` or `#RRGGBB` (case-insensitive) → `#RRGGBB`.
Else `cor inválida: {value} (esperado #RGB ou #RRGGBB)`.

## 5. MCP tools

Stdio `@modelcontextprotocol/sdk` + Zod. Prefix `polariz_`. Result is
pretty-printed JSON text. `fetchImpl` and `screenshotImpl` injectable.

All four tools cost money or write files except `polariz_compose` (local).
Skill: call them only with an explicit verb (`gera`, `gerar`, `pinta`,
`compose`, `brief`, `carrossel`). Smoke without a verb does not generate.

| Tool               | Args                                                                                                | Explicit |
| ------------------ | --------------------------------------------------------------------------------------------------- | -------- |
| `polariz_brief`    | `prompt`, `name`, `color`                                                                           | yes      |
| `polariz_paint`    | `prompt`; `out?` (file path)                                                                        | yes      |
| `polariz_compose`  | `image`, `name`, `color`, `kicker`, `title`, `body`, `index`; `total?` (default 6), `logo?`, `out?` | yes      |
| `polariz_generate` | `prompt`, `name`, `color`; `logo?`, `out?`                                                          | yes      |

`polariz_generate` runs brief → six sequential paints → six compose →
writes the folder. Sequential paint avoids Runware rate limits.

MCP timeout for generate: the hop is long (six × 90 s + 45 s + compose).
Skill: use timeout ≥ 180 s; agent may still need to wait.

Compact generate result:

```
{
  dir,
  title,
  caption,
  files: ["01.jpg", "02.jpg", "03.jpg", "04.jpg", "05.jpg", "06.jpg", "legenda.txt"]
}
```

No keys, no raw Gemini, no image bytes in the JSON.

## 6. CLI

Bins:

- `polariz` → `src/cli.js`
- `polariz-mcp` → `src/index.js` (stdio)

JSON on stdout. Errors on stderr, exit 1. `--help` in pt-BR.

```
polariz generate --prompt "…" --name "Hora Solar" --color "#003B32" [--logo logo.png] [--out ~/Downloads/polariz-hora-solar]
polariz brief --prompt "…" --name "…" --color "#003B32"
polariz paint --prompt "…" [--out paint.jpg]
polariz compose --image paint.jpg --name "…" --color "#003B32" --kicker "…" --title "…" --body "…" --index 1 [--total 6] [--logo logo.png] [--out 01.jpg]
```

Default `--out` for generate: `~/Downloads/polariz-{slug}` where slug is
the brand name lowercased with non-alphanumerics as `-`.

Writes `01.jpg`…`06.jpg` (1080×1350 JPEG) and `legenda.txt` (caption +
trailing newline). Does not write `brief.json` in v1.

## 7. Files

```
src/config.js     POLARIZ_* / ~/.config/polariz/config.json
src/client.js     geminiHop, runwareHop, downloadBinary; timeouts 45s / 90s
src/brief.js      parseBrief, buildBriefPrompt, polarizBrief
src/paint.js      polarizPaint (1024×1280)
src/compose.js    buildSlideHtml, polarizCompose, screenshotImpl
src/generate.js   polarizGenerate
src/tools.js      four tools (re-export)
src/index.js      stdio MCP name polariz
src/cli.js        bin polariz
test/             node:test + factories (faker.seed 20261210)
```

Functions 4–20 lines. Files alvo 200–300, teto 500. JSDoc on public
exports: intent + one example.

## 8. Tests

One command: `npm test`. `fetchImpl` injected. `screenshotImpl` injected.
`writePolarizConfig` writes tmp 0600. Never hit Gemini, Runware, or
Playwright Chromium in CI.

Cover: env vs file, missing keys, color parse, brief 6 slides, Gemini
fence strip, Runware 1024×1280 body, HTTP pathname-only errors, compose
HTML contains escaped name/counter, generate writes 6 jpg + legenda,
CLI parse/help/generate JSON.

## 9. Skill and Grok

Skill `/polariz`: generate carousel from prompt+brand. Do not use for the
Posttar guest funnel, Instagram publish, or reels.

Grok:

```toml
[mcp_servers.polariz]
command = "node"
args = ["/Users/matheuspuppe/Desktop/Projetos/ferramentas/polariz/src/index.js"]
enabled = true
```

The agent does **not** `/mcps r`. The user reloads MCP.

## 10. Workspace

Update `Agents.md` and `PROJETOS.md` under `ferramentas/`. Memory topic
`polariz.md`. Note on `posttar-mcp.md` that Polariz is a separate product.
