# Polariz engines per step — Implementation Plan

> **For agentic workers:** Implement task-by-task with TDD (`node --test`). Do **not** git commit unless the user asks. Skip husky, GitHub, `/mcps r`, live Gemini/Runware, and echoing keys.

**Goal:** Each Polariz step (brief, paint, compose) selects `engine` + optional `model`. Default paint is Gemini image on the existing `geminiKey`; Runware stays an explicit paint engine.

**Architecture:** `src/engines.js` resolves engine/model and lazy-auth. `geminiImageHop` posts `responseModalities: ["IMAGE"]` + `aspectRatio: "4:5"`. Paint dispatches. Generate authenticates only the engines it will run.

**Tech Stack:** existing Polariz (Node 22 ESM, `node --test`, faker seed `20261210`).

**Spec:** `docs/superpowers/specs/2026-12-10-polariz-engines-design.md`

Cwd: `ferramentas/polariz`. No commit steps.

---

## File map

| File                          | Change                                                    |
| ----------------------------- | --------------------------------------------------------- |
| `src/engines.js`              | create: `resolveStep`, `requireStepAuth`, allowed engines |
| `src/config.js`               | brief/paint/compose engine+model fields                   |
| `src/client.js`               | `geminiHop({ model })`, `geminiImageHop`                  |
| `src/brief.js`                | resolve brief step, pass model                            |
| `src/paint.js`                | dispatch gemini / runware                                 |
| `src/compose.js`              | resolve css engine                                        |
| `src/generate.js`             | resolve three steps; drop `requirePolarizAuth`            |
| `src/index.js` / `src/cli.js` | optional fields / flags                                   |
| `test/engines.test.js`        | new                                                       |
| `test/factories.js`           | `geminiImageEnvelope`                                     |
| `test/*.test.js`              | default paint = Gemini image                              |

---

### Task 1: engines + config

- [ ] Failing tests in `test/engines.test.js` + extra cases in `test/config.test.js`
- [ ] `src/engines.js` + config fields
- [ ] `node --test test/engines.test.js test/config.test.js` green

### Task 2: geminiImageHop

- [ ] Failing tests in `test/client.test.js` for IMAGE body, 4:5, 401 pathname, empty parts
- [ ] Implement hop (90 s); `geminiHop` accepts `model`
- [ ] client tests green

### Task 3: paint dispatch

- [ ] Default paint Gemini writes inlineData; explicit runware keeps 1024×1280; missing runwareKey only when engine is runware
- [ ] `src/paint.js` dispatch
- [ ] paint tests green

### Task 4: brief / compose / generate / CLI / MCP

- [ ] Generate default: 1 brief + 6 Gemini image, no runwareKey
- [ ] Generate `paintEngine: 'runware'` requires runwareKey
- [ ] CLI flags; MCP optional schema; compact engines in generate result
- [ ] `npm test` then `npm run ci`

### Task 5: docs + skill + memory

- [ ] README, AGENTS.md, skill `/polariz`, topic `polariz.md`
- [ ] No `/mcps r`. No commit.
