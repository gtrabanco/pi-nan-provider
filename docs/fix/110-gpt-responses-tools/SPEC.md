# Issue #110 — terra loses tools at `reasoning_effort: none`, and the closed GPT (plus `glm5.4`) get a `/v1/responses` transport

Source: https://github.com/gtrabanco/pi-nan-provider/issues/110
(plus its comment https://github.com/gtrabanco/pi-nan-provider/issues/110#issuecomment-7746331303,
both by socramreysa, 2026-12-15). Baseline: `main` @ `7b6e8b9`, `package.json` 1.10.2,
resolved CLI pin `@gtrabanco/agentic-workflow@5.1.0-canary.20261215.1`. This unit
works locally on `main` (`docs/fix/110-gpt-responses-tools/`, aw-local-apply
portable projection — the owner skill's routing targets do not exist in this
repository).

## Objective

1. Terra's tool list survives on `/v1/chat/completions` exactly when the payload's
   effective `reasoning_effort` is `none`, instead of being dropped for every request
   (S1).
2. The `nan` provider exposes four twin entries — `gpt-6.1-terra-responses`,
   `gpt-6.1-sol-responses`, `gpt-6-astra-responses`, `glm5.4-responses` — carrying
   `api: "openai-responses"` (pi-ai's native Responses transport), streaming through
   an api map so a session can pick tools + reasoning on the closed GPT trio and
   glm5.4 (S2, S5).
3. The facts record terra's reasoning-mode condition: chat terra's `toolCalling`
   becomes `openai-tools-reasoning-only` (the union value that names the condition),
   twins carry a new `openai-responses` protocol value, all sourced (S3).

## Why

The 1.10.2 tool-endpoint precedence compiled the wire row's endpoint list into an
unconditional per-id drop. The wire list is measured per model but it is
_conditional_ by reasoning mode, and terra falls exactly into the condition the
2026-12-11 card described and the reporter re-measured. sol/astra have no chat tool
path at all, and pi-ai already ships the transport the issue asks for
(`openai-responses`), with `createProvider` dispatching per `model.api`. The
reporter's workaround proves the whole stack end to end against the same base URL
and key.

## User outcome

- `nan/gpt-6.1-terra` as an agent with `thinking: off` → its tools fire (HTTP 200,
  tool_calls) instead of the always-empty tool surface.
- `nan/gpt-6.1-terra-responses`, `nan/gpt-6.1-sol-responses`, `nan/gpt-6-astra-responses`,
  `nan/glm5.4-responses` as agents with reasoning on → tools fire through
  `/v1/responses`. Deletes the reporter's local `nan-responses` models.json workaround.
- No other model's chat behavior moves: the tool drop for sol/astra, glm5.3, and every
  uncatalogued responses-only id is unchanged.

## Acceptance criteria

| id  | Criterion                                                                                                                                                                                                                                                                                                                                    | Check                                                                                                                              |
| :-- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------- |
| C1  | A terra chat payload carrying `reasoning_effort: "none"` keeps `tools`/`tool_choice`; the same payload with `low`/`medium`/`high`/`xhigh` loses them; a payload with the field absent loses them (conservative reading; real pi-ai payloads always carry the field via `thinkingLevelMap.off`)                                               | the new `issue #110 — terra keeps function tools exactly at effort none` group exits 0                                             |
| C2  | sol/astra chat payloads drop tools under every effort value including `none`; `glm5.4` chat keeps tools; an uncatalogued placeholder id with a responses-only row keeps the unconditional drop; the pre-existing #101 tool-endpoints suite stays green                                                                                       | the `responses-only` group of the new suite exits 0; `bun test test/issue-101-tool-endpoints-precedence.test.ts` exits 0           |
| C3  | The catalog registers the four `-responses` twins (api `openai-responses`) with the base models' limits, `thinkingLevelMap`, `input`, `reasoning`, cost 0 and compat; `bun run generate-models` is idempotent over them (modulo the generated `fetchedAt`/header timestamps, which the generator rewrites on every run by design — D-110-05) | the new catalog group exits 0; two consecutive `bun run generate-models` runs diff identical on everything but the timestamp lines |
| C4  | The provider dispatches per `model.api`: chat models stream through the existing wrapped openai-completions chain, twins through openai-responses bound to the host-resolved pi-ai instance; one wrapper chain serves both transports and the chat sanitizer is a no-op on a responses-shaped payload                                        | the new dispatch/loader groups exit 0; `bun test test/issue-8-pi-ai-instance.test.ts test/extension-load.test.ts` exits 0          |
| C5  | Twins survive `filterModels` when the live fetch succeeds (kept through their base id) and are present in the baseline when it fails; `NON_CHAT_MODEL_IDS` classification is untouched                                                                                                                                                       | the new availability group exits 0                                                                                                 |
| C6  | Facts: terra chat `toolCalling` is `openai-tools-reasoning-only` citing the issue's probes; the four twins carry `toolCalling: "openai-responses"`; every cell sourced; the new union value is documented                                                                                                                                    | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                               |
| C7  | Docs ship in the same change: both READMEs (features row + models table + December note), CHANGELOG 1.10.3, `package.json` 1.10.3 with matching badges, AGENTS.md facts block updated; heading parity holds                                                                                                                                  | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0; badge/version rg checks exit 0                      |
| C8  | The full gate is green on the changed tree                                                                                                                                                                                                                                                                                                   | `bun test` exits 0; `bun run typecheck` exits 0                                                                                    |

## Impact

- `src/openai-compat-sanitizer.ts` — `dropToolsUnlessEffortNone` option reading the
  payload's `reasoning_effort`; `dropTools` keeps its exact contract (#101/#52/#89
  suites untouched).
- `src/fetch-models.ts` — `chatCompletionsToolPolicyFor()` (keep / drop /
  drop-unless-effort-none), `GeneratedModelEntry.api` + `toolsRequireEffortNone`,
  `NanChatApi`, twin emission in `mergeLiveWithGenerated`, twin-aware overlay match.
- `src/provider-factory.ts` — policy per model; api map (`openai-completions` →
  existing chain, `openai-responses` → same chain over the responses factory);
  twin-aware `filterModels`.
- `src/pi-ai-loader.ts` — `resolveOpenAIResponsesApi` (+ constants/helper), same
  host-anchor contract as the completions loader.
- `scripts/manual-overrides.ts`, `scripts/generate-models.ts`,
  `scripts/models.generated.ts` (regenerated), `src/model-facts-core.ts`,
  `scripts/model-facts.ts` — twins, pin field, `api` emission, facts union value +
  source id + declarations.
- `test/issue-110-gpt-tools-responses.test.ts` (new), `test/decisions.md` row, the
  protected test files whose count/api/wire pins moved with the new reality (all
  recorded in `docs/fix/110-gpt-responses-tools/decisions.md`).
- `README.md` / `README.es.md` (mirrored), `CHANGELOG.md`, `package.json` (1.10.3),
  `AGENTS.md`, this unit.

## Non-goals

- No live probes run from this session (S5). No quota spent.
- No glm5.4 chat behavior change (its wire row already lists `/v1/chat/completions`).
- No env kill-switch for the conditional drop; the `NAN_MIDCONVO_SYSTEM` pattern applies
  only when a repair reads of it actually exist.
- No change to `deepseek-v4-pro`'s collapse decision or any other model's compat.

## Future cost

Four catalog entries and one new facts union value; if NaN retires a base id its
twin disappears with it (one switch, `filterModels` + the merge), and if the gateway
re-measures `/v1/responses` (mid-convo, stream-cut marker, usage, cache, error
shapes) the twins' compat can be refined without touching the chat entries.

## Applicable tests

- `test/issue-110-gpt-tools-responses.test.ts` — the new corpus (20 cases).
- `test/issue-101-tool-endpoints-precedence.test.ts` — the #101 tool endpoints
  contract (three pins moved with the twins, subjects preserved).
- `test/issue-47-model-facts.test.ts` — the facts matrix (twins + terra cell).
- `test/issue-8-pi-ai-instance.test.ts`, `test/extension-load.test.ts` — the loader
  contract the new responses factory mirrors.
- `test/pi-ai-1-5-1-contract.test.ts` — the empty-tools contract, extended to the
  responses shape for twins.

## Known pre-existing issues

- **The `/v1/responses` surface was measured by the owner-approved 2026-12-15 probe**
  (PE-007; supersedes the earlier S5 no-probe rule): mid-conversation system accepted
  in place and kept the prefix cache; usage/`cached_tokens` reported; `prompt_cache_*`
  fields accepted; error envelopes captured; the reasoning-only cut arrives as
  `response.incomplete` with `response.nan_truncation.reason = reasoning_only_stream`
  and no usage object, so the guard now also reads the nested marker (D-110-08/O16).
  The reporter's real-session workaround (S4) remains the end-to-end tools+reasoning
  evidence; all measured cells are recorded in `planning-evidence.md` (PE-007).
- **Twins' live `/v1/models` caps — SUPERSEDED 2026-12-15 (correction batch 4, D-110-07):**
  the endpoint lists the base ids only, and twins now inherit that base row's live
  capabilities (limits, reasoning/input, mid-convo compat, thinking ladder) through
  `applyLiveCapabilities`/`mergeLiveWithGenerated`/`withLiveCaps`; a stale persisted
  twin is also overlaid from the generated catalog (`applyOverlay` accepts
  `openai-responses`). Pre-fix history: the twin kept its catalog limits and skipped
  the #19 overlay.
- `filterModels` keeps a twin when its base id is a live id; if NaN removes a base
  model the twin disappears with it (one switch, not two).

## Verbatim request (frozen)

- **S1** — «**1) Bug — `terra` pierde tools aunque el effort efectivo sea `none`.**»
  Issue body: the live `/v1/models` row for `gpt-6.1-terra` publishes
  `function_calling_endpoints: ["/v1/responses"]`, so `modelMustDropTools()`
  (`src/provider-factory.ts`, via `chatCompletionsToolsFor()` in `src/fetch-models.ts`)
  deletes `tools` on every request, 「incluso con `thinking: off` (que el propio catálogo
  mapea `off -> \"none\"`)」. Probes cited (2026-12-15, api.nan.builders): `none` →
  HTTP 200 `finish_reason: "tool_calls"` (streaming too); `low`/`medium`/`high`/`xhigh` →
  HTTP 400 with the gateway text "gpt-6.1-terra supports function tools on
  /v1/chat/completions only with reasoning_effort none. Use /v1/responses for tools with
  reasoning."
- **S2** — «**2) Feature — transporte `/v1/responses` para los tres GPT (y `glm5.4`).**`
«`sol`y`astra`no tienen tools en`/v1/chat/completions`**en ningún modo** (la doc y
los probes coinciden: 400 siempre), así que el único camino para usarlos como agentes en
Pi es que el plugin hable`/v1/responses»`.' Expected outcome: «`terra`usable por
chat/completions con`thinking: off`(bug fix 1) y los tres GPT —más`glm5.4`— usables
con tools y con reasoning vía `/v1/responses` (pedido 2)».
- **S3** — «Vale la pena mencionarlo en la precedencia del wire de #101:
  `function_calling_endpoints` se mide por modelo, pero terra demuestra que la lista de
  endpoints no es absoluta — está condicionada por el modo de razonamiento. Si el wire
  sigue reportando sólo `/v1/responses` para terra, conviene registrar esa condición en
  las facts (p. ej. `toolCalling` podría llevarla).»
- **S4** — comment 7746331303 (local workaround as evidence): «agregué un provider extra
  en `~/.pi/agent/models.json` que usa el api nativo `openai-responses` apuntando a
  `https://api.nan.builders/v1` (mismo `$NAN_API_KEY`), con los cuatro modelos afectados»,
  verified in real pi sessions with tools + reasoning (terra `high`, sol `medium`,
  astra `medium`, glm5.4 `medium` — all returned real tool output). Closing: «el fix en el
  plugin (bug de terra + transporte responses) sigue siendo el objetivo para dejar de
  mantener este workaround local.»
- **S5** — owner decisions (2026-12-15, this session): scope = **both** requests in one
  PR; **no live probes** by the maintainer — provenance cites the issue's probes and the
  docs, unmeasured cells ship as `unknown` with owners; catalog shape = **duplicate_four**
  (four `-responses` twin entries, incl. `glm5.4-responses`, exposed inside the `nan`
  provider).

## Scope notes

The unit scope is the owner's cut recorded in `decisions.md` (D-110-01): both
requests, one change, no live probes, four twins. `planning-evidence.md` and
`planning-obligations.md` live beside this file (L-size unit).

## Risk tier

Computed, never chosen (owner: `skills/execute-phase/references/risk-tiers.md`),
produced by the resolved pin `@gtrabanco/agentic-workflow@5.1.0-canary.20261215.1`:

```json
{
	"contract": "risk-tier-verdict@1",
	"tier": "standard",
	"reason": "7 path(s) carry executable content: scripts/manual-overrides.ts, scripts/model-facts.ts, src/fetch-models.ts, …",
	"reason_kind": "executable-content",
	"task_size": {
		"understood": true,
		"contained_risk": "contained",
		"resumable_from_diff": true,
		"ceremony": "unit-doc",
		"verification": "gates"
	},
	"signals": [],
	"paths": {
		"changed": [
			"src/provider-factory.ts",
			"src/fetch-models.ts",
			"src/pi-ai-loader.ts",
			"src/model-facts-core.ts",
			"scripts/model-facts.ts",
			"scripts/manual-overrides.ts",
			"src/openai-compat-sanitizer.ts"
		],
		"escalating": [],
		"inert": []
	}
}
```

## Tasks

- **P1** — RED corpus: `test/issue-110-gpt-tools-responses.test.ts` (terra conditional,
  responses-only invariants, twins, dispatch, availability) + path-protection records in
  the unit's `decisions.md` + a `test/decisions.md` new-corpus row (validator: new cases
  RED on the pre-fix tree; the pinned #101/#8/#90 suites still pass).
- **P2** — S1: `chatCompletionsToolPolicyFor()` in `src/fetch-models.ts` (keep / drop /
  drop-unless-effort-none), `toolsRequireEffortNone` on terra's manual override +
  `GeneratedModelEntry`, the sanitizer's `dropToolsUnlessEffortNone` reading the payload's
  `reasoning_effort`, `modelMustDropTools` → policy in `src/provider-factory.ts`
  (validator: new suite green; #101 suite green).
- **P3** — S2 catalog half + S3 facts: four twin entries in `scripts/manual-overrides.ts`
  (`api`, shared-value helpers), `GeneratedModelEntry.api` union, generator emission,
  regenerated `scripts/models.generated.ts`; facts: union value `openai-responses`, terra
  cell move with `issue-110` provenance, twin declarations, source citation
  (validator: C3 checks + `bun test test/issue-47-model-facts.test.ts` exits 0).
- **P4** — S2 transport half: `resolveOpenAIResponsesApi` in `src/pi-ai-loader.ts`
  (host-anchored, same contract), api map dispatch in `src/provider-factory.ts`, twin
  availability in `filterModels` (validator: new dispatch/availability groups + #8/#90
  suites).
- **P5** — docs + release: README.md/README.es.md, CHANGELOG 1.10.3, `package.json`,
  badges, AGENTS.md facts block (validator: C7 checks).
- **P6** — full gates + differential (validator: C8, plus the §6 differential note in
  `## Evidence`).

## Evidence

| date       | work                                                          | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | checks |
| :--------- | :------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-15 | P1 — RED corpus                                               | `test/issue-110-gpt-tools-responses.test.ts` written first on the pre-fix tree: the file cannot even link (`SyntaxError: Export named 'chatCompletionsToolPolicyFor' not found in module …/src/fetch-models.ts`) and the pre-fix probes fail on the requested behaviour — `sanitizeOpenAICompatPayload` with the conditional flag drops nothing (tools kept when field absent), the twins are absent from the generated catalog, terra's `toolCalling` is still `responses-only`, the twin facts are undefined (`0 pass / 4 fail` on the probe). Path-protection records in `decisions.md`                                                                                                                                                                                                                                                                                                | ok     |
| 2026-12-15 | P2 — S1 implemented                                           | `src/openai-compat-sanitizer.ts` gains `dropToolsUnlessEffortNone` (keeps `tools` only when `payload.reasoning_effort === "none"`); `src/fetch-models.ts` gains `chatCompletionsToolPolicyFor()` + `toolsRequireEffortNone`; `src/provider-factory.ts` feeds the policy (`modelToolDropOptions`). New suite green (20/20 in the final run); #101 tool-endpoints suite green                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | ok     |
| 2026-12-15 | P3 — twins + facts                                            | Four twin entries added to `scripts/manual-overrides.ts` (values copied from the base override, never restated; notes cite the issue, comment 7746331303 and the unmeasured surface); `scripts/generate-models.ts` emits `api` + `toolsRequireEffortNone`; `src/model-facts-core.ts` union gains `openai-responses` + `issue-110` source; `scripts/model-facts.ts` declarations; regenerated `scripts/models.generated.ts` (25 models, `generate-models: model-facts catalog validated (25 models)`, exit 0); `bun test test/issue-47-model-facts.test.ts` 77 pass                                                                                                                                                                                                                                                                                                                        | ok     |
| 2026-12-15 | P4 — transport                                                | `src/pi-ai-loader.ts` gains `resolveOpenAIResponsesApi` (same host-anchor contract, cached); `src/provider-factory.ts` api map (`openai-completions` + `openai-responses`) through one wrapper chain; `filterModels` keeps twins through the live base id; `mergeLiveWithGenerated` appends twins for live base ids. New dispatch/availability groups + `test/issue-8-pi-ai-instance.test.ts` + `test/extension-load.test.ts` green                                                                                                                                                                                                                                                                                                                                                                                                                                                       | ok     |
| 2026-12-15 | P5 — docs + release                                           | README.md and README.es.md updated in mirror (features rows incl. the twins, four model-table rows each, December note, reasoning table rows, notes), heading parity diff exit 0; CHANGELOG `## [1.10.3] - 2026-12-15`; `package.json` 1.10.3; badges 1.10.3; AGENTS.md #110 bullet; `test/decisions.md` new-corpus row                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | ok     |
| 2026-12-15 | P6 — gates + differential                                     | `bun test` (foreground, after all changes) → **1099 pass / 0 fail / 7257 expect / 75 files** in 4.21 s; `bun run typecheck` → exit 0. Differential: `git archive HEAD` copy in `mktemp -d` ran `generate-models` (exit 0) and the entry-by-entry comparison shows only the four added twin entries plus `gpt-6.1-terra`'s `toolsRequireEffortNone: true` + its notes text changed; every other catalog entry is byte-identical. Base-vs-head test counts: base tree pins that moved (8 files) are exactly the ones recorded in `decisions.md` — subjects preserved                                                                                                                                                                                                                                                                                                                        | ok     |
| 2026-12-15 | correction batch — PR #114 applied                            | Applied PR #114 (fix/110-twin-model-id-and-cached-tool-pins, commit `f6d18f6`) onto main after `b206376`: twin `twinBaseId` pins + `toolsNeverOnChat` on sol/astra in `scripts/manual-overrides.ts`, generator emission, regenerated catalog, `responsesTwinBaseId()` + `catalogFallbackToolPolicy()` in `src/fetch-models.ts`, payload `model` rewrite in `src/provider-factory.ts#wrapApiForStrictSanitization`; two moved #101 pins stay subject-preserving (the stale-cache `keep` probe now uses the unpinned `deepseek-v4-flash`). PR's doc/LOGS divergence excluded (its branch predated the 20:33Z log entry, not part of the change). Full gates on the applied tree: `bun test` 1107 pass / 0 fail / 7313 expect / 76 files, `bun run typecheck` exit 0, `bun run generate-models` idempotent modulo timestamps. Ledgers: O11–O13 added and verified, PE-012 appended           | ok     |
| 2026-12-15 | follow-up — responses models never take the chat tools policy | Owner asked to preclude a #114-like report. Latent route found: if NaN ever listed a `*-responses` id whose row omitted `/v1/chat/completions`, `chatCompletionsToolPolicyFor` would answer `drop` and the sanitizer would strip tools from a responses payload. Test-first reproduction (patched wire row + twin payload, tools must survive and the alias must still rewrite), then the api guard in `modelToolDropOptions` (`model.api === "openai-responses"` → keep, issue #114 follow-up). Gates: `bun test` 1108 pass / 0 fail / 7316 expect / 76 files, `bun run typecheck` exit 0. Ledger: O14 added and verified                                                                                                                                                                                                                                                                | ok     |
| 2026-12-15 | correction batch 2 — external verify blockers                 | O3's silent-row clause superseded in part and O12 amended to cover the present-but-silent row (D-110-06); silent-row pin test added and stale title renamed in `test/issue-110-gpt-tools-responses.test.ts`; old-truth surfaces synced (`src/fetch-models.ts` policy docstring, `src/provider-factory.ts` comment, `AGENTS.md` 2026-12-14 sentence + #114 facts); path-protection records appended for both moved tests. Gates: `bun test` 1109 pass / 0 fail / 7326 expect / 76 files, `bun run typecheck` exit 0, `unit-doc 110-gpt-responses-tools validate --json` → ok, `generate-models` idempotent modulo timestamps in a scratch copy                                                                                                                                                                                                                                             | ok     |
| 2026-12-15 | correction batch 3 — release 1.10.5 + docs                    | PATCH 1.10.5 documented per the repo README/CHANGELOG/version policy: both README badges and mirrored rows record the #114 twin-id rewrite and catalog-pin fallback; CHANGELOG `## [1.10.5] - 2026-12-15`; `package.json` 1.10.5; `AGENTS.md` #114 paragraph names the release. Gates: `bun test` 1109 pass / 0 fail / 7326 expect / 76 files, `bun run typecheck` exit 0, README heading-parity diff exits 0, badges match `package.json`                                                                                                                                                                                                                                                                                                                                                                                                                                                | ok     |
| 2026-12-15 | correction batch 4 — project findings #1/#3                   | RED first in `test/issue-110-gpt-tools-responses.test.ts` (3 new/updated assertions failed before the fix): stale persisted twin skipped by `applyOverlay`; twin live caps not inherited via `applyLiveCapabilities`/`mergeLiveWithGenerated`. Fix: `applyOverlay` accepts `openai-responses`; `applyLiveCapabilities`/`withLiveCaps`/merge resolve the base row (own row wins) and the measured pin by base id. Gates: `bun test` 1111 pass / 0 fail / 7337 expect / 76 files, `bun run typecheck` exit 0, `unit-doc validate` ok                                                                                                                                                                                                                                                                                                                                                        | ok     |
| 2026-12-15 | correction batch 5 — PE-007 live probe + guard fix            | Owner-approved live probe of `/v1/responses`: mid-convo system accepted in place (7,078/7,081 cached vs 0 collapse), usage/cached_tokens reported (7,026/7,049 warm2), `prompt_cache_key`/`retention`/`options` accepted, error envelopes captured (400 generic/message-specific, 403 auth_error); reasoning-only cut measured on qwen3.6 (~150,238 reasoning chars, 364.9 s) as `response.incomplete` with `response.nan_truncation.reason = reasoning_only_stream` and no usage object. RED first: nested marker cases failed before the fix in `test/issue-21-reasoning-only-stream.test.ts`; `isReasoningOnlyStreamChunk` now reads top-level and `response` markers. Gates: `bun test` 1113 pass / 0 fail / 7341 expect / 76 files, `bun run typecheck` exit 0, `unit-doc validate` ok, README heading parity exit 0, `generate-models` idempotent modulo timestamps; PE-007 updated | ok     |

## Progress log

2026-12-15 — issue fetched; scope/probe/entry-shape questions answered (both / no-probes / duplicate-four); comment 7746331303 folded as S4; planning ledgers cut (`5e6b88c` test corpus + ledgers), RED corpus proven; `3594ae5` implementation (S1 policy + twins + facts + responses transport); `835ee71` docs/version (1.10.3); P6 gates green on the committed tree: `bun test` 1099 pass / 0 fail / 7257 expect / 75 files, `bun run typecheck` exit 0, generator differential clean.

## Next

Hand the diff to the owner as the external verifier: three commits (`5e6b88c` corpus + ledgers, `3594ae5` implementation, `835ee71` docs + 1.10.3), gates green. The unmeasured `/v1/responses` surface is recorded with the maintainer as owner (PE-007); a #59-style battery can measure it later. Push/PR and commit strategy are the owner's call; nothing is pending inside the unit.

Correction batch (PR #114, applied 2026-12-15 21:20Z): O11–O13 verified (full suite 1107/0, typecheck 0, generator idempotent modulo timestamps), PE-012 records the reporter's measured 403/400 behaviours. The resolved CLI pin (`@gtrabanco/agentic-workflow@5.1.0-canary.20261215.1`) does not carry the `unit-doc` reader (ADDENSOR: `EDIT REFUSAL — Unknown service` on `editing unit-doc`), so the ledger edits above were applied as plain balanced-fence edits and hand-checked.

Correction batch 2 (2026-12-15, after the delta EXTERNAL VERIFY): the two blockers (O3 silent-row outcome vs the broader catalog-pin fallback; stale old-truth surfaces) were triaged with the precedence contract — an absent wire cell leaves the catalog value intact — so the broader fallback is kept, O3's silent-row clause is superseded in part (D-110-06), O12 is amended, the silent-row pin test and stale-surface syncs landed, and the advisory path-protection rows were appended.

Correction batch 3 (2026-12-15): release/docs compliance for the open #114 PR — `package.json` 1.10.5 (npm 1.10.4 already published), CHANGELOG entry, both README mirrors and badges, and the AGENTS release note; the delta EXTERNAL VERIFY blocker recheck remains the next external step.

Correction batch 4 (2026-12-15, project findings #1/#3): repaired twin stale-store overlay and live base-row capability inheritance (D-110-07 / O15); 3 RED assertions became green and the full gate is green.

Correction batch 5 (2026-12-15, project finding #2 PE-007): owner-approved live probe measured the `/v1/responses` surface and exposed a real guard bug — the reasoning-only marker nests under `response.nan_truncation`, which the top-level-only detector missed; detection fixed test-first (D-110-08 / O16 / PE-007).

## References

- Issue: https://github.com/gtrabanco/pi-nan-provider/issues/110
- Reporter's workaround comment: https://github.com/gtrabanco/pi-nan-provider/issues/110#issuecomment-7746331303
- Applied workflow: `docs/aw-local-apply/SKILL.md` in gtrabanco/agentic-workflow (train 5.0.1), portable projection; resolved CLI pin `@gtrabanco/agentic-workflow@5.1.0-canary.20261215.1`.
