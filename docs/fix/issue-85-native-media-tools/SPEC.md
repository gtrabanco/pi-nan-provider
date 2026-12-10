# Issue #85 — Media tools nativas: sustituir el bridge MCP `nan-mcp-server` por `pi.registerTool()`

https://github.com/gtrabanco/pi-nan-provider/issues/85

Baseline: `main` @ `9a137d4` (árbol limpio), `package.json` **1.9.1** (S3: no
bump en esta unidad; la línea de release se aplicará en la versión 1.9.0
conforme a la instrucción del owner — el CHANGELOG de esta unidad registra el
trabajo sin mover la versión), `devDependencies` pi-ai/pi-coding-agent 1.9.0.
Rama: `feat/85-native-media-tools`.

## Verbatim request (frozen)

- **S1** (instrucción del owner, 2026-12-10): "Apply to this repository: issue #85 toda la issue #85 irá en la versión 1.9.0, así que no actualices el package.json crea una rama para esta issue".
  - S1a: aplicar TODA la issue #85.
  - S1b: NO actualizar `package.json` (versión) en esta unidad.
  - S1c: crear una rama para esta issue.
- **S2** (instrucción del owner): "continue" — continuar la secuencia §0–§9 desde el principio (estado: nada aplicado aún).

## Acceptance criteria

| id | S# | Criterion | Check |
| :--- | :--- | :--- | :--- |
| C1 | S1a, issue | The five ported tools (`nan_tts`, `nan_stt`, `nan_embed`, `nan_rerank`, `nan_voices`) are registered as native extension tools with TypeBox param schemas and execute without the MCP connector (host without the extension-`mcp` builtin, e.g. PI WEB). | `bun test test/issue-85-native-media-tools.test.ts` exits 0 (registration + execution groups, fetch injected) |
| C2 | S1a, issue | The media bridge MCP and its weekly check are deleted: no `registerMcpServer("nan-media")`, no `scripts/check-nan-mcp-server.ts`, no `check-nan-mcp-server-update.yml`, no `check-nan-mcp-server` npm script. | `bun test test/issue-85-native-media-tools.test.ts` exits 0 (removal group); `test -e scripts/check-nan-mcp-server.ts` exits 1; `test -e .github/workflows/check-nan-mcp-server-update.yml` exits 1; `rg -c "nan-media" src/` prints nothing |
| C3 | S1a, issue | `get_quota` is not ported (justified in this unit doc); images / usage / models stay on their native surfaces (images.ts, /nan-usage, fetch-models). | `rg -c "get_quota|\/api\/usage\/quota" src/nan-tools.ts src/tools/ -UU 2>/dev/null` prints nothing; `/nan-usage` command still registered (existing `test/nan-usage*` suite green) |
| C4 | S1a, issue | Audio writes land in `NAN_OUTPUT_DIR` (default `~/nan-mcp-output`), never overwrite an existing file (`-2`, `-3`, …, `wx` flag), and sanitized names cannot path-traverse. | `bun test test/issue-85-native-media-tools.test.ts` exits 0 (write-safety group: traversal rejection, collision suffixing, sanitization) |
| C5 | S1b | `package.json` version is unchanged: still `1.9.1`. | `bun -e 'console.log(require("./package.json").version)'` prints `1.9.1` |
| C6 | S1c | All unit work lives on branch `feat/85-native-media-tools`; `main` is untouched. | `git branch --show-current` prints `feat/85-native-media-tools`; `git log --oneline main..HEAD` is non-empty; work is committed there |
| C7 | S1a | Env surface: `NAN_MEDIA_MCP` kill-switch and the persisted toggle now gate the NATIVE tools (`mediaToolsEnabled()`), `/nan-mcp` toggles the native tools, and the stale `NAN_MEDIA_MCP_VERSION`/`NAN_MEDIA_MCP_COMMAND` vars are gone. | `bun test test/issue-85-native-media-tools.test.ts` exits 0 (gate group); `rg -c "NAN_MEDIA_MCP_VERSION|NAN_MEDIA_MCP_COMMAND" src/` prints nothing |
| C8 | issue | Tests never touch the network (network-guard intact) and the declared gates pass: `bun test` ≤ 5 s budget respected, typecheck clean. | `bun test` exits 0 with 0 fail; `bun run typecheck` exits 0; README EN↔ES heading parity diff exits 0 |
| C9 | S1a, issue | Docs ship in the same change: both READMEs describe the native tools (Features row, no bridge section, `/nan-mcp` retargeted, env vars updated), AGENTS.md MCP-facts block updated, CHANGELOG records the unit without a version bump. | `rg -c "nan_tts" README.md README.es.md` prints two matches; `rg -c "nan-mcp-server" README.md README.es.md` prints nothing; heading parity diff exits 0 |

## Scope notes

- El server original lista `list_voices` con un bug de copy-paste (config y
  handler de `generate_image` registrados DOS veces bajo `list_voices`; el
  segundo registro gana). El port NO replica el bug: `nan_voices` lleva su
  schema propio (sin argumentos) y su descripción correcta.
- El server original soporta `NAN_BASE_URL`/`NAN_CLOUD_URL` overrides usando
  `process.env` capturado al arrancar. El port lee los overrides en cada
  request (igual que `mediaMcpEnabled` lee en vivo) y no añade `NAN_CLOUD_URL`
  porque `get_quota` no se porta y el resto de endpoints vive en la inference
  API. `NAN_BASE_URL` y `NAN_TIMEOUT_MS` se mantienen como en el server.
- `NAN_OUTPUT_DIR` (default `~/nan-mcp-output`) se mantiene — es la superficie
  que la skill de scheduled-tasks y los humanos ya conocen.
- El bridge MCP NO tiene fallback opt-in: upstream muerto, superficie extra
  sin mantenimiento (recomendación de la propia issue: "borrar").
- El chequeo semanal `(check-nan-mcp-server.ts` + workflow + npm script) se
  elimina: no hay versiones nuevas que comparar.
- `/nan-mcp` sobrevive como toggle de las tools nativas (persisted toggle en
  `nan-provider.json`, clave `mediaMcp` — misma clave, sin migración).
- `src/mcp/api-key.ts` SOBREVIVE (uso compartido con usage/debug) pero deja de
  vivir bajo `mcp/`: se mueve a `src/api-key.ts` y el directorio `src/mcp/`
  desaparece.
- No live probes: los tests inyectan `fetchImpl`; diagnóstico contra la API
  real requiere aprobación del maintainer (AGENTS.md).

## Log

- 2026-12-10 — Unidad abierta en `main` @ `9a137d4` (árbol limpio, 1.9.1).
  Resolución de intención del estado: issue #85 OPEN sin aplicar, sin unidad ni
  rama → `proceed`. Ledgers congelados antes de la primera línea de código.
  Rama `feat/85-native-media-tools` creada (S1c).

## Evidence

| date | work | proof | checks |
| :--- | :--- | :--- | :--- |
| 2026-12-10 | baseline (pre-change) | `main` @ `9a137d4`, tree clean, `package.json` 1.9.1; `bun test` → 818 pass / 0 fail / 4559 expect / 64 files; `bun run typecheck` → exit 0 (run on a `git archive` scratch copy, removed after) | ok |
| 2026-12-10 | O8 RED corpus | `bun test test/issue-85-native-media-tools.test.ts` on the unmodified tree → **0 pass / 1 file error** (`Cannot find module '../src/nan-tools.ts'` — every group's imports absent); after implementation → **22 pass / 0 fail / 92 expect** | ok |
| 2026-12-10 | O1 registration | `bun test test/issue-85-native-media-tools.test.ts` → 22 pass / 0 fail; registration group: 5 tools via `registerTool` with `label`/`description`/TypeBox `parameters`/`execute`; exposure group: tts/voices `direct`, stt/embed/rerank `deferred`; `compat.test.ts` retargeted cases green | ok |
| 2026-12-10 | O2 wire contracts | fetch-spied cases: `/v1/audio/speech` body `{model:"kokoro", input, voice?, response_format?, speed?}` + bytes saved (path + byte-count in text); `/v1/audio/transcriptions` multipart (`model=whisper`, `language`, `response_format` json/verbose_json); `/v1/embeddings` (`model:"qwen3-embedding"`, string|input array; summary items/dims/tokens); `/v1/rerank` (`model:"rerank"`, top_n; lines `[score] (orig index n) text`) | ok |
| 2026-12-10 | O3 voices + no-quota | `nan_voices` static catalog grouped by language, 0 fetch calls, no image-schema text (upstream bug not forked); `rg -n "usage/quota\|get_quota" src/` → no output | ok |
| 2026-12-10 | O4 write safety | collision `clip.mp3` → `clip-2.mp3` → `clip-3.mp3`; `safeName("../../etc/passwd")` → `etc-passwd`, `""`/`"---"` → `output`; traversal names sanitized inside the output dir (upstream contract — `safeName` strips everything non-`[a-z0-9-]`, so escape cannot survive; recorded, not silently changed); output dir created on demand | ok |
| 2026-12-10 | O5 bridge removal | removal group green: no `nan-media` MCP registration, `rg -l "NAN_MEDIA_MCP_VERSION\|NAN_MEDIA_MCP_COMMAND" src/ scripts/` → nothing, `scripts/check-nan-mcp-server.ts` / `.github/workflows/check-nan-mcp-server-update.yml` / `src/mcp/host-support.ts` gone; full `bun test` → 788 pass / 0 fail (usage/debug/extension-load/attribution suites untouched-green) | ok |
| 2026-12-10 | O6 native gate + /nan-mcp | gate group: `NAN_MEDIA_MCP=0` hides all five tools, persisted `mediaMcp:false` hides them, `/nan-mcp disable` writes the toggle, `/nan-mcp enable` flips + registers on next run, `/nan-mcp status` reports the gate | ok |
| 2026-12-10 | O7 version + branch | `bun -e 'console.log(require("./package.json").version)'` → `1.9.1`; `git branch --show-current` → `feat/85-native-media-tools`; `git log --oneline main..HEAD` → 7 unit commits | ok |
| 2026-12-10 | O9 gates + docs | `bun test` → 788 pass / 0 fail / 4524 expect / 61 files, suite wall ~3.0 s (base copy ~5.0–6.1 s: the removed bridge suites shrink the budget); `bun run typecheck` → exit 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0; `rg -c "nan_tts"` → 6 both READMEs; `runner docs-generate --check` → PASS (3 files, 0 stale) | ok |
| 2026-12-10 | O10 network guard | every network case injects `fetchImpl`; `test/network-guard.ts` (bunfig preload) makes any live call fail loudly; full suite green with it in place | ok |

- 2026-12-10 — P1: RED corpus written before any `src/` file (22 cases, groups:
  registration / wire / voices / write-safety / gate / removal / no-quota) and
  validated on the unmodified tree (file-error on missing module).
- 2026-12-10 — P2: `src/nan-tools.ts` + `src/nan-tool-defs.ts` + gate; P3: bridge
  removal + `/nan-mcp` retarget + bridge-suite deletion; P4: READMEs EN/ES
  mirrored, AGENTS.md facts block, CHANGELOG `[Unreleased]` (no version bump),
  gates green, ledgers closed.
## Correction batch — P5 (2026-12-10)

| date | work | proof | checks |
| :--- | :--- | :--- | :--- |
| 2026-12-10 | O11 RED corpus | `bun test test/issue-85-native-media-tools.test.ts` before the fix → **26 pass / 3 fail** — exactly the findings: `stored /login nan credential wins…` (Received "Bearer sk-env"), `tools executing through the wrapper keep stored-credential auth` (same), `compat suite names the retargeted surface (A3)` (stale label); the 4 pass-through cases (env fallback, no-key error, bad-shape guard, voices) already green — they pin the preserved behavior | ok |
| 2026-12-10 | O11 fix | `nanRequest` composes `resolveStoredNanApiKey() ?? (env?.trim() || undefined)` (src/nan-tools.ts:81, read live per request); E2E on a local Bun server: stored-only agent dir → `Bearer sk-stored-e2e`; empty auth.json without env → explicit `NAN_API_KEY is required…`. A3: compat test renamed to `native provider + the five native media tools by default`, cleanup drops `NAN_MEDIA_MCP_COMMAND`. A2: `test/fixtures/mock-nan-media-mcp.mjs` deleted (zero importers, verified `rg -rn "mock-nan-media"` → only doc receipts) | ok |
| 2026-12-10 | O11 post-fix | `bun test test/issue-85-native-media-tools.test.ts test/compat.test.ts` → 36 pass / 0 fail / 152 expect; full `bun test` → **795 pass / 0 fail / 4535 expect / 61 files** (base 818/64 files; pre-correction 788); `bun run typecheck` → exit 0; README EN↔ES parity → exit 0; differential: pre-correction head (eca3bd7, git-archive scratch) runs the same suites 22 pass + 7 pass — no output change beyond the fix | ok |
| 2026-12-10 | Out-of-scope advisory | `/nan-usage` resolves registry → env without a stored layer — identical at base (`git show 9a137d4:src/usage.ts:454`), normally covered by the registry path in command contexts; NOT part of this batch (§9: new findings go to the owner) | noted |

- 2026-12-10 — P5 (correction batch per EV receipt): B1 fixed test-first (RED 3 fail → fix → green), A2 fixture deleted, A3 label/cleanup corrected, A1 deferral honored (D-85-02). Gates green; O11 verified. /nan-usage stored-layer gap reported to the owner as an out-of-scope observation (unchanged from base).

## Decision batch — P6 (2026-12-10, owner S3)

| date | work | proof | checks |
| :--- | :--- | :--- | :--- |
| 2026-12-10 | O12 RED corpus | `bun test test/issue-85-native-media-tools.test.ts` before the revert → **27 pass / 4 fail** — exactly the S3 surface: stored-IGNORED (received `Bearer sk-stored`), wrapper env-only, implementation pin (nanRequest with stored present + no env answered instead of erroring), docs pin (the 3 claims still present) | ok |
| 2026-12-10 | O12 revert | `nanRequest` reads only `process.env[NAN_API_KEY_ENV]?.trim()` (stored layer removed; error text now "Export it in the environment."); README.md:226 / README.es.md:226 / CHANGELOG.md:23 corrected to env-only; P5 test group rewritten to the env-only invariant (stored-present → env wins; stored-present + no env → explicit error, 0 fetch calls). E2E on a local Bun server: stored-only agent dir, no env → `NAN_API_KEY is required…` with 0 requests; stored + env → `Bearer sk-env-e2e` | ok |
| 2026-12-10 | O12 post | `bun test` → **797 pass / 0 fail / 4547 expect / 61 files**; `bun run typecheck` → exit 0; README EN↔ES parity → exit 0; sibling sweep: zero `resolveStoredNanApiKey` references in the tool path; CHANGELOG.md:1370 left as-is (historical issue-#14 bridge entry, not a live claim) | ok |

- 2026-12-10 — P6 (owner decision S3/D-85-11): env-only auth for the media tools; P5's stored layer reverted by the owner. The provider keeps pi's `envApiKeyAuth` (pi's own mechanism); `/nan-usage`/`/nan-debug` untouched. O11 recorded as superseded (history kept in-row).
