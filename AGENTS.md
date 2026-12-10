# polariz — regras pra agentes

CLI + MCP stdio do Polariz. Gera carrossel 4:5 local (Gemini copy + paint
Gemini Nano Banana ou Runware + overlay CSS). Spec
`docs/superpowers/specs/2026-12-10-polariz-design.md` e engines
`docs/superpowers/specs/2026-12-10-polariz-engines-design.md`.
Skill `/polariz`. Bins `polariz` (CLI) e `polariz-mcp` (stdio). Repo
público `puppe1990/polariz`. Sem husky.

Não é o `posttar-mcp`. Polariz recebe `--prompt`. Posttar guest não recebe.

## Comandos

```bash
npm ci
npm test            # node --test + @faker-js/faker
npm run lint
npm run format:check
npm run ci          # prettier + lint + test
npm start           # stdio MCP
```

CI = `npm run ci`. Sem husky.

## Code style

- Functions: 4–20 lines. Files: alvo 200–300, teto 500.
- One thing per function, one responsibility per module.
- Names greppable. Evite `data`, `handler`, `Manager`, `util`.
- JS sem TypeScript. JSDoc nos exports públicos: intent + um exemplo.
- Sem duplicação. Early returns. Max 2 níveis de indentação no fluxo.
- Erro inclui valor recebido e forma esperada.

## Comments

- WHY / proveniência. Não apague intent comments no refactor.
- Sem comentário que restabelece o óbvio.

## Tests

- Um comando: `npm test`. TDD com faker. Sem Gemini, Runware ou Chromium ao vivo.
- Factories em `test/factories.js` (`faker.seed(20261210)`).
- Espelho: `src/foo.js` ↔ `test/foo.test.js`.
- Cada função nova ganha teste. Bugfix ganha regressão.
- `fetchImpl` e `screenshotImpl` injetados. `writePolarizConfig` grava tmp 0600.

## Dependencies

- `fetchImpl` injetado em client/tools. Default: `fetch`.
- `screenshotImpl` injetado em compose/generate. Default: Playwright.
- Chaves só em `src/config.js`. Arquivo `~/.config/polariz/config.json`.
- Não logar `geminiKey` / `runwareKey`. HTTP error usa pathname (Gemini key vai na query).
- Runware width/height divisíveis por 64: **1024×1280**, nunca 1080×1350.
- Paint default `gemini` (`gemini-2.5-flash-image`, 4:5). Runware só com `engine: 'runware'`. Auth preguiçosa por engine.
- `polariz_paint` / `polariz_compose` / `polariz_generate` / `polariz_brief` só com pedido explícito.
- Reel, S3, Instagram, claim, Stripe ficam fora.

## Structure

```
src/config.js     POLARIZ_* / ~/.config/polariz/config.json
src/engines.js    resolveStep, requireStepAuth
src/client.js     geminiHop, geminiImageHop, runwareHop; 45s / 90s
src/brief.js      parseBrief, polarizBrief
src/paint.js      polarizPaint gemini | runware
src/compose.js    HTML chrome 1080×1350
src/generate.js   pasta 01.jpg–06.jpg + legenda.txt
src/tools.js      4 tools
src/index.js      stdio MCP name polariz
src/cli.js        bin polariz
test/             node:test
```

## Formatting

- Prettier + ESLint. Não discuta estilo. `npm run format` / `npm run lint:fix`.

## Logging

- Stdio MCP: JSON nas tools. `console.error` só no boot. Sem chaves no log.

## Defensive

- Timeout 45s Gemini texto; 90s Gemini imagem e Runware; 30s download.
- 401/403 → `chave Gemini inválida` / `chave Runware inválida`.
- Outro HTTP → `HTTP {status} {pathname}` sem body.
- Rede → `Gemini indisponível em {host}` / `Runware indisponível em {host}`.
- Sem retry loop. Sem circuit breaker.
