# polariz

CLI `polariz` e MCP stdio `polariz` para gerar um carrossel Instagram 4:5 no disco. Brief Gemini texto, paint Gemini (Nano Banana, default), Runware ou Pollinations, overlay CSS. Sem S3, sem reel, sem Instagram.

## Rodar

```bash
npm ci
npm test
npm run ci
npm start
```

```bash
polariz generate --prompt 'protocolo na cabeça' --name 'Hora Solar' --color '#003B32' [--logo logo.png] [--out ~/Downloads/polariz-hora-solar]
polariz generate --paint-engine runware --prompt '…' --name 'Hora Solar' --color '#003B32'
polariz generate --paint-engine pollinations --prompt '…' --name 'Hora Solar' --color '#003B32'
```

Escreve `01.jpg`–`06.jpg` (1080×1350) e `legenda.txt`. Paint default: `gemini` (`gemini-2.5-flash-image`) na mesma `geminiKey`. Pollinations não pede chave; ~45s entre os 6 paints.

## Auth

- env `POLARIZ_GEMINI_KEY` / `POLARIZ_RUNWARE_KEY`, ou
- `~/.config/polariz/config.json` (`geminiKey`, `runwareKey`, modo 0600)

Env vence por campo quando não está vazio. Brief default `gemini-2.0-flash`. Paint default `gemini-2.5-flash-image`. Runware `bfl:flux@3-image-klein` só com `--paint-engine runware`. Pollinations `flux` em `image.pollinations.ai` com `--paint-engine pollinations`. Não commite. Não coloque no `config.toml`.

Compose no CLI real precisa de Playwright (`npm i playwright && npx playwright install chromium`). Os testes injetam `screenshotImpl` e não abrem browser.

## Ferramentas

| Tool               | Mutação | Args                                                                                              |
| ------------------ | ------- | ------------------------------------------------------------------------------------------------- |
| `polariz_brief`    | sim     | `prompt`, `name`, `color`; `engine?`, `model?`                                                    |
| `polariz_paint`    | sim     | `prompt`, `out`; `engine?` (`gemini`\|`runware`\|`pollinations`), `model?`                        |
| `polariz_compose`  | sim     | `image`, `name`, `color`, `kicker`, `title`, `body`, `index`, `out`; `logo?`, `total?`, `engine?` |
| `polariz_generate` | sim     | `prompt`, `name`, `color`; `logo?`, `out?`; `briefEngine?`, `paintEngine?`, `paintModel?`         |

No MCP, só com verbo explícito (`gera`, `gerar`, `pinta`, `compose`, `brief`, `carrossel`). No CLI, o humano já digitou o comando.

## Grok

```toml
[mcp_servers.polariz]
command = "node"
args = ["/Users/matheuspuppe/Desktop/Projetos/ferramentas/polariz/src/index.js"]
enabled = true
```

O agente não recarrega `/mcps r`.

Repo público: https://github.com/puppe1990/polariz
