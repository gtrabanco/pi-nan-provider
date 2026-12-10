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
