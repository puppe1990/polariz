# Handoff — qual IA de imagem o Polariz usa

Data: 2026-12-10. Pasta: `ferramentas/polariz`. Skill `/polariz`. Não faça `/mcps r`. Não ecoe chaves. Não faça git commit até o Matheus pedir. Não publique no Instagram. TDD: teste vermelho antes do hop.

**Pedido:** decidir o melhor motor de paint (cena 4:5, overlay CSS por cima).

## Veredito

| Uso                | Engine                                                | Por quê                                                                       |
| ------------------ | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| Default do Polariz | `gemini` (`gemini-2.5-flash-image`)                   | 4:5 nativo, mesma `geminiKey` do brief, sem marca d’água, hop já no ar        |
| Próximo a plugar   | `cloudflare` (`@cf/black-forest-labs/flux-1-schnell`) | 10 mil neurons/dia 00:00 UTC, REST estável, sem marca, cabe vários carrosséis |
| Pago explícito     | `runware` (`bfl:flux@3-image-klein`)                  | já no código; 1024×1280 ÷64; só com `runwareKey`                              |
| Último recurso     | `pollinations` (`flux` em `image.pollinations.ai`)    | hop uncommitted; 402/503; marca `pollinations.ai`; `nologo=true` morto        |

Gemini image nesta `geminiKey` está **429 Free Tier** (retryDelay ~32 mil s no teste). Enquanto a cota não volta, o caminho de gerar 6 slides é Cloudflare (plug) ou Runware (chave). Pollinations já mostrou 6,5/10 no 01 e quebrou no 02/03.

Não mude o default para Pollinations. Não use treg image-gen (cobra do saldo do time mesmo com `no_key_needed`). Não use `gen.pollinations.ai` sem `sk_` — a API nova exige chave.

## Critério (Polariz)

O overlay CSS já escreve logo, kicker, título, body e `01 / 06`. O motor só pinta a **cena**. Precisa:

1. JPEG/PNG bytes, 4:5 ou 1024×1280 (compose cobre 1080×1350).
2. Seis hops sequenciais no generate, sem 402/503 no meio.
3. Sem marca d’água no JPEG (o Polariz publica 4:5).
4. Auth preguiçosa, pathname no HTTP error, `fetchImpl` injetado, sem live no `npm test`.
5. Sem retry no hop (AGENTS). Pace, se precisar, fica no generate.

## Placar (evidência desta máquina, 10/12/2026)

| Engine                  | No Polariz               | Key                  | 4:5             | Marca      | 6 slides                   | Nota live                |
| ----------------------- | ------------------------ | -------------------- | --------------- | ---------- | -------------------------- | ------------------------ |
| Gemini Nano Banana      | default, committed       | `geminiKey` (len 39) | nativo          | não        | 429 hoje                   | hop ok, 0 JPEG           |
| Runware                 | `--paint-engine runware` | `runwareKey` ausente | 1024×1280       | não        | não testado live           | —                        |
| Pollinations GET legado | uncommitted              | nenhuma              | query 1024×1280 | **sim**    | 503/402 no 2º–3º           | 01 = **6,5**; 02 = **5** |
| Cloudflare FLUX schnell | falta                    | Account ID + token   | tiles 512       | não (docs) | ~67 neurons/img → ~150/dia | não plugado              |
| treg / Together         | fora                     | saldo do time        | varia           | não        | pago ~US$ 0,003            | recusar                  |
| Agnes / Horde / Bing UI | fora                     | web                  | varia           | varia      | sem hop                    | recusar                  |

Live Hora Solar (`~/Downloads/polariz-hora-solar/`): só `01.jpg` do brief atual + `02.jpg` de outro brief. Overlay Polariz ~8/10. Paint Pollinations ~6. Carrossel **4/10**. Detalhe das notas: `~/Downloads/polariz-hora-solar/HANDOFF.md`.

## Gemini (fica default)

`POST {geminiUrl}/v1beta/models/{model}:generateContent?key=` com `responseModalities: ["IMAGE"]` e `imageConfig.aspectRatio: "4:5"`. Modelo `gemini-2.5-flash-image`. Brief default no código ainda é `gemini-2.0-flash` (**404** nesta key) — live de texto usa `--brief-model gemini-2.5-flash`.

Quando a cota image voltar, `polariz generate` default pinta de novo. Não precisa de engine novo.

## Cloudflare (próximo plug)

Docs: [flux-1-schnell](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell), [pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) (checado 10/12/2026).

- 10 000 neurons/dia no Free e no Paid, reset 00:00 UTC. Excedente US$ 0,011 / 1 000 neurons (Paid).
- FLUX.1 schnell: **4,80** neurons / tile 512×512 + **9,60** / step. Default 4 steps, max 8.
- Polariz 1024×1280 ≈ 2×3 tiles: `6×4,80 + 4×9,60 ≈ 67` neurons/slide → **~400** / carrossel de 6 → dezenas de carrosséis/dia.
- REST: `POST https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell` Bearer. Body `{ prompt, steps }`. Resposta `image` base64 JPEG.
- Auth Polariz: `cloudflareAccountId` + `cloudflareToken` em `~/.config/polariz/config.json` (0600) / `POLARIZ_CLOUDFLARE_ACCOUNT_ID` / `POLARIZ_CLOUDFLARE_TOKEN`. Skill `cf-cli` no Mac; não ecoar.

Hop novo espelha `geminiImageHop`: timeout 90s, `PolarizHttpError` pathname (`/client/v4/accounts/.../ai/run/@cf/black-forest-labs/flux-1-schnell`), rede `Cloudflare indisponível em {host}`, vazio `resposta Cloudflare sem imagem`. Engine `cloudflare`. Default model o id `@cf/black-forest-labs/flux-1-schnell`.

TDD: `normalizeEngine('paint', 'cloudflare')`; `requireStepAuth` exige account+token; fake POST devolve base64; generate `paintEngine: 'cloudflare'` seis POSTs, zero Runware/Pollinations. Sem `cf` live no `npm test`.

## Pollinations (já no disco, último recurso)

Uncommitted: `src/{config,engines,client,paint,generate,cli,index}.js` + testes. `npm run ci` 80/0 depois do plug.

GET `https://image.pollinations.ai/prompt/{encodeURIComponent}?width=1024&height=1280&nologo=true&model=flux`. Generate gap 45s (`pollinationsGapMs: 0` nos testes). Live: 45s curto; 90s + retry 402/503 no runner `/tmp/polariz-hora-solar-resume.mjs`. `nologo=true` **não** tira a marca — o param foi removido no repo Pollinations (issue 9929, jun/2026). API canônica agora é `gen.pollinations.ai` com `sk_`.

Fica no Polariz como engine explícita. Default nunca.

## Runware (já committed)

`POST api.runware.ai/v1` `imageInference` 1024×1280 JPEG. Sem `runwareKey` no config. Use quando o Matheus gravar a chave: `--paint-engine runware`.

## Como plugar Cloudflare (ordem TDD)

1. Vermelho: engines / config / client hop / paint / generate (mesmo padrão do Pollinations).
2. Verde: `STEP_ENGINES.paint` += `cloudflare`; `requireStepAuth` + hop REST; paint branch; generate sem gap (quota neurons, não 1/IP).
3. HELP / MCP description / skill / AGENTS / spec engines §5c.
4. Smoke live **só** com pedido: um `polariz paint --engine cloudflare` depois um generate Hora Solar no `brief.json` atual (`~/Downloads/polariz-hora-solar/brief.json`). Corrija kicker slide 3 `ARRANO` → `ARRANJO`.
5. Commit só se o Matheus pedir. Pollinations uncommitted entra no mesmo commit ou fica de fora — pergunte.

## Não faça

- `/mcps r`
- Default paint = Pollinations
- Retry 402 no hop
- treg / Together / Agnes / Horde / Bing como engine Polariz
- Live Cloudflare/Gemini/Pollinations no `npm test`
- Ecoar token CF / `geminiKey`
- `polariz generate` de novo no Hora Solar se o objetivo for terminar 02–06 do brief atual (generate re-briefa)

## Estado do repo

Público `puppe1990/polariz`, commit `ad19718` = Gemini default + Runware. Working tree: Pollinations + este handoff. Playwright em `node_modules` (`--no-save`), fora do `package.json`. MCP polariz no `config.toml`; nesta sessão Grok as tools polariz não aparecem — use CLI `node src/cli.js`.
