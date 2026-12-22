---
type: feature
scope: standard
ac-hash: pending-design
roadmap_summary: Dedicated endpoints surface as pi chat models via GET /dedicated/v1/models + dedicated-mode sanitizer
---

# feature/NN-dedicated-endpoint-models

> One-line: active NaN Dedicated GPU endpoints surface as pi chat models
> automatically (personal `sk-` key), with a dedicated-mode sanitizer for a
> route that rejects tools, reasoning controls and remote URLs.

<!-- The fenced block below is the document provenance stamp. Its optional line
     after `grammars:` is the thinking-provenance placeholder: the lane replaces
     it with the host's own stamp when the unit doc is drafted (omit any key the
     host did not report — an absent key degrades like an unset frontmatter
     key). The field set and its shape are owned by
     `packages/agentic-workflow-schema/src/doc-provenance.ts` (`doc-provenance@1`);
     cite that owner, never restate the shape here. -->

```text
doc-provenance@1
written_by: agentic-workflow@5.0.3
schema: @gtrabanco/agentic-workflow-schema@5.0.3
format: unit-doc@2
grammars: {"findings-table":1,"log-kind":1,"obligations":1,"unit-doc":1}
created_by: {"tool":"pi (agent)","model":{"name":"GLM 5.3 Flash","version":"unlimited:z.ai/glm-5.3-flash"},"reasoning_effort":"high"}
```

```text
retention-declaration@1
path | disposition
SPEC.md | kept
decisions.md | kept
external-verify.md | trimmable
planning-evidence.md | kept
planning-obligations.md | kept
research.md | kept
```

## Specs

**S1 — auto-expose dedicated endpoints as chat models.**

> "Hay que añadir también soporte para este endpoint para que automaticamente te salga "tu modelo" https://nan.builders/es/docs/api#tag/dedicated-gpu"

**S2 — chat must work through pi's normal flow.**

> (owner follow-up in the same conversation: the model must be usable, not
> merely listed — chat rides the usual `/v1/chat/completions` URL with
> `model: "dedicated/<endpoint_uuid>"` per the linked API docs; the dedicated
> route rejects tools, custom JSON schemas, reasoning controls and remote
> URLs, so the requests pi builds must conform.)

```text
spec-requirement@1
kind | shape | what it orders
requirement | **S<n>[a-z]? — <title>.** | one requirement; the id is what a task links and a finding cites
quote | > <the requester's words, verbatim> | the requirement's own text, unedited apart from a marked elision
correction | **S<n><letter> — <title>.** | an appended amendment to requirement S<n>; never an edit of it
```

## Objective

When `GET /dedicated/v1/models` (documented 2026-12-21, `openapi.json`
`listDedicatedModels`) answers with the account's active endpoints, each
`dedicated/<endpoint_uuid>` id becomes a select-able pi chat model — named
after its `base_model` Hugging Face repository where present — refreshed
alongside the shared catalog by the same `fetchModels` flow. Chat with a
dedicated model goes through the existing openai-completions machinery to the
regular `/v1/chat/completions` URL with the personal key (verified in the
docs: "Para el chat mantén tu URL habitual, /v1/chat/completions"), and the
payload is shaped for the dedicated route's restrictions (no tools, no
reasoning controls, no remote image URLs, strict message schema) by the
sanitizer's new dedicated mode — the future work issue #120 S10.3 registered
and the owner has now requested.

## Why

The owner contracts Dedicated GPU endpoints and asked for them to appear
automatically as "tu modelo" in pi (S1). Issue #120 verified the REST surface
(S10): the endpoints stay out of `GET /v1/models`, so the shared catalog
refresh never shows them; `GET /dedicated/v1/models` with the personal
`sk-` key lists them (`id` stable `dedicated/<endpoint_uuid>`, `base_model`
HF repository). The chat shape is verified against the OpenAPI
`DedicatedChatRequest`/`DedicatedMessage` schemas (2026-12-21): no `tools`/
`tool_choice`, `response_format` only `text`/`json_object`, no reasoning
controls, image parts only as base64 data URLs (pattern
`^data:image/(jpeg|png);base64,`), messages 1–256 with strict roles.

## User outcome

- The user's dedicated endpoints appear in the pi model selector automatically
  (after a models refresh), named from their HF repository, without any manual
  `models.json` entry.
- Sending a chat turn to a dedicated model just works: pi sends the usual
  `/v1/chat/completions` request with `model: "dedicated/<uuid>"`, billed to
  the GPU balance, with the payload conformed to the dedicated route's restrictions.
- When the account has no endpoints (or no active subscription), nothing
  changes: no phantom models, no startup dependency on the dedicated route.

## Acceptance criteria

| id  | S#     | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                                          | Check                                                                                      |
| :-- | :----- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| AC1 | S1     | A successful `GET /dedicated/v1/models` read (personal key) surfaces one chat model per active endpoint, id `dedicated/<uuid>`, name from `base_model` (fallback: the id), refreshed with the same `fetchModels` flow; empty/401/403/failed reads add nothing and never block startup.                                                                                                                                                             | `bun test test/issue-121-dedicated-models.test.ts` (fetch/merge + provider refresh groups) |
| AC2 | S2     | Dedicated ids keep working across the read-time overlay and `filterModels` (a persisted store entry or a live refresh never drops them); they are excluded from live `/v1/models`-based filtering and carry attribution like every other model.                                                                                                                                                                                                    | same suite (overlay + filter groups)                                                       |
| AC3 | S2     | With a dedicated model selected, the outgoing payload is dedicated-mode sanitized: `tools`/`tool_choice` dropped, reasoning fields unfolded (no `reasoning_effort` / thinking text replay), image parts only base64 data URLs and non-base64/remote-image parts dropped, tool-call/tool results and system replays conformed, response_format restricted to text/json_object. Shared-catalog payloads are byte-identical to the previous behavior. | same suite (sanitizer groups); base-vs-change differential                                 |
| AC4 | S2     | The dedicated chat error table classifies deterministically (400 ambiguous_model → send full id, 409 endpoint_paused → resume instruction, 410 → terminal, 413/429/502/503 with Retry-After) without breaking the existing #3/#18 overflow and #63/#73 guard behavior for shared models.                                                                                                                                                           | same suite (errors group)                                                                  |
| AC5 | S1, S2 | `/nan-usage`, `/nan-mcp gpu` and the CLI-tool surface keep working unchanged (the dedicated reader is shared, no duplicate fetch contract), READMEs EN/ES synchronized, one changeset fragment citing the work, no version bump.                                                                                                                                                                                                                   | `bun test` full; README parity diff; `rg` checks                                           |

## Impact

- `src/fetch-models.ts` — new dedicated-merge layer keyed by the #19/#101
  overlay machinery (`applyLiveCapabilities` consumers must keep working).
- `src/openai-compat-sanitizer.ts` — new dedicated mode (opt-in by model id).
- `src/provider-factory.ts` — fetchModels merges shared + dedicated lists;
  filterModels keeps dedicated ids; `modelToolDropOptions` gains the
  dedicated branch.
- `src/gpu/dedicated.ts` — already exports the reader (`fetchDedicatedEndpoints`);
  reused, no second transport.
- Tests: new `test/issue-121-dedicated-models.test.ts`; affected exact-list
  suites get decision rows.
- Docs: README.md, README.es.md, AGENTS.md, `.changesets/`, unit doc.

## Surfaces

- provider-models
- provider-sanitizer
- nan-usage
- gpu-tools

## Integration surfaces

| Surface or consumer                                         | Wiring this unit delivers                                          | Status                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------- |
| `fetchModels` refresh flow (pi-coding-agent Models runtime) | merges dedicated endpoint list into the returned model set         | src/provider-factory.ts                                 |
| `filterModels` availability guard                           | dedicated ids pass the live-set filter                             | src/provider-factory.ts                                 |
| `withStaleCatalogOverlay` read paths                        | dedicated models survive stale-store restore and live-caps overlay | src/provider-factory.ts, src/fetch-models.ts            |
| sanitizer wrapper (`wrapApiForStrictSanitization`)          | dedicated-mode options selected per model id                       | src/provider-factory.ts, src/openai-compat-sanitizer.ts |
| `/nan-usage` dedicated section                              | unchanged reader, shared by status/usage/refresh                   | src/gpu/dedicated.ts (reused)                           |
| pi model selector ("tu modelo")                             | models surfaced with `name` from `base_model`                      | src/fetch-models.ts                                     |

## Non-functional requirements

| Requirement         | Applies to                  | Status                                                                                           |
| ------------------- | --------------------------- | ------------------------------------------------------------------------------------------------ |
| security-by-default | dedicated fetch + sanitizer | personal key never logged; payloads never contain credentials; offline tests with injected fetch |
| error states        | dedicated fetch failures    | empty/401/403/transport degrade to no-dedicated-models, never block startup                      |
| observability       | sanitizer mode              | no new sidecars; existing attempt/anomaly taps cover dedicated traffic as-is                     |
| performance         | refresh path                | ≤1 extra bounded fetch per refresh, 10 s timeout reuse, no serial dependency on the shared fetch |

## Retirements

Strictly additive: no surface is removed. Added surfaces have named consumers
in `## Integration surfaces` (the residual-promise rows live in decisions.md).

## Non-goals

- No dedicated keys (`/dedicated/v1/chat/completions`) as a separate pi
  provider or credential type: the chat route supported here is the personal
  key over the usual URL (what this package already resolves). A dedicated
  key would need a second credential flow — future work.
- No image/audio/file endpooints as pi image models; chat only.
- No change to the `nan_gpu_*` tools, gates, or `/nan-gpu`.
- No live API call in tests (network-guard intact).

## Risk tier

```json
{
	"contract": "risk-tier-verdict@1",
	"tier": "high",
	"reason": "1 path(s) touch a named high-risk surface: destructive (test/issue-85-native-media-tools.test.ts · writeStoredKey)",
	"reason_kind": "named-high-risk",
	"task_size": {
		"understood": true,
		"contained_risk": "named",
		"resumable_from_diff": true,
		"ceremony": "unit-doc+review-change",
		"verification": "review-change"
	},
	"signals": [
		{
			"path": "test/issue-85-native-media-tools.test.ts",
			"signal": "destructive"
		}
	]
}
```

**Named high-risk item** — `test/issue-85-native-media-tools.test.ts`
(`writeStoredKey` destructive signal; the suite is touched only to keep its
registration expectations intact; no assertion is relaxed).

## Future

- `open` (2026-12-21) — dedicated-key support (second credential flow for
  `/dedicated/v1/chat/completions`); owner has not requested it.

## Future cost

Each refresh pays one bounded extra GET (same timeout contract as /nan-usage's
dedicated read). A NaN change to the dedicated list shape (unlikely: OpenAPI
schema pinned) touches `src/gpu/dedicated.ts` parsing + tests together.

## Applicable tests

- `test/issue-121-dedicated-models.test.ts` — new acceptance corpus (RED first).
- `test/issue-19-stale-catalog-overlay.test.ts`,
  `test/issue-32-stale-nonchat-overlay.test.ts` — overlay/refresh invariants.
- `test/issue-101-tool-endpoints-precedence.test.ts`,
  `test/openai-compat-sanitizer.test.ts` — sanitizer byte-identity for shared models.
- `test/nan-usage-command.test.ts` — usage section unchanged.

## Known pre-existing issues

- `docs/ROADMAP.md`, `.agentic-workflow/journal/` and the substrate census do
  not exist in this clone — affects session-log routing only (append to
  `docs/LOGS.md`), does-not-affect code.
- A parallel session is folding issue #120's two review advisories into
  `src/gpu/*` and `test/issue-120-nan-gpu.test.ts` — does-not-affect this
  unit's files (no shared surface); both sessions coordinate via commits on
  the same branch.

## Tasks

- P1 — RED corpus `test/issue-121-dedicated-models.test.ts` (fetch/merge,
  provider refresh/filter/overlay, dedicated-mode sanitizer, error classes,
  differential guard) proven failing before implementation; test-decision row. (validator: `bun test test/issue-121-dedicated-models.test.ts` fails on base with missing module)
  (Implements: AC1, AC2, AC3, AC4)
  - Relevant files: test/issue-121-dedicated-models.test.ts, test/decisions.md
- P2 — implement dedicated discovery and merge in `src/fetch-models.ts`
  (`listDedicatedModelIds`-shaped reader reuse, merge filter, attribution) and
  provider wiring in `src/provider-factory.ts` (fetchModels, filterModels). (validator: `bun test test/issue-121-dedicated-models.test.ts test/issue-19-stale-catalog-overlay.test.ts test/issue-32-stale-nonchat-overlay.test.ts` exits 0)
  (Implements: AC1, AC2)
  - Relevant files: src/fetch-models.ts, src/provider-factory.ts, src/gpu/dedicated.ts
- P3 — dedicated-mode sanitizer in `src/openai-compat-sanitizer.ts` +
  `modelToolDropOptions` wiring; payload conformance (tools, reasoning,
  image parts, response_format). (validator: `bun test test/issue-121-dedicated-models.test.ts test/openai-compat-sanitizer.test.ts test/issue-101-tool-endpoints-precedence.test.ts` exits 0)
  (Implements: AC3)
  - Relevant files: src/openai-compat-sanitizer.ts, src/provider-factory.ts
- P4 — dedicated chat error classification reuse + docs (README EN/ES, AGENTS
  facts, changeset fragment citing #120's S10.3 follow-up, decisions/progress). (validator: `bun test test/issue-121-dedicated-models.test.ts` exits 0; README parity diff clean)
  (Implements: AC4, AC5)
  - Relevant files: src/gpu/policy.ts, README.md, README.es.md, AGENTS.md, .changesets/
- P5 — full gates: `bun test` (suite ≤5 s), `bun run typecheck`, README
  parity, differential on shared-model payloads, commit + PR. (validator: `bun test` exits 0; `bun run typecheck` exits 0)
  (Implements: AC5)
  - Relevant files: test/, docs/features/dedicated-endpoint-models/

### Planning evidence

| claim                             | evidence                                                                                                                                                                                                    |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Red corpus proven failing on base | pre-P2 run: `SyntaxError: Export named 'modelToolDropOptions' not found` (the merge and sanitizer seams were the failures; existing-surface rows passed)                                                    |
| AC1                               | suite “dedicated endpoints surface as chat models” — resolve/merge/degradation/limits rows green                                                                                                            |
| AC2                               | suite “filter/overlay survival” — dedicated id kept through refresh+filter; stale dedicated entry dropped when its authority empties                                                                        |
| AC3                               | suite “dedicated-mode sanitizer” — tools/effort drop, thinking fold, remote-image drop, base64 survival, shared-identity differential, prefix-keyed options                                                 |
| AC4                               | `classifyDedicatedChatError` re-used from #120 (policy.ts covers 400/404/409/410/413/429/502/503) — suite rows green                                                                                        |
| Differential (shared ids)         | 4 shared ids × 6 payload shapes × (pass off vs on) → DIFF_CLEAN, 24 checks identical (probe scratch removed)                                                                                                |
| E2E wrapped stream                | dedicated id through refresh → filter → stream → onPayload: assistant text returned; payload arrived without `tools`/`tool_choice`/`reasoning_effort`, `model: "dedicated/e1"` kept (probe scratch removed) |

### Obligations

| obligation-id | authority-source | affected-use-case-or-invariant                   | phase | task | implementation-owner   | validator                                                | required-evidence  | status   |
| ------------- | ---------------- | ------------------------------------------------ | ----- | ---- | ---------------------- | -------------------------------------------------------- | ------------------ | -------- |
| O1            | S1               | dedicated endpoints surface as chat models       | P2    | P2   | fetch-models merge     | `bun test test/issue-121-dedicated-models.test.ts`       | refresh group rows | verified |
| O2            | S2               | dedicated payload conformance                    | P3    | P3   | sanitizer mode         | same suite, sanitizer group                              | sanitizer rows     | verified |
| O3            | S2               | shared models untouched (byte-identical)         | P3    | P3   | sanitizer differential | differential probe (24 checks)                           | DIFF_CLEAN         | verified |
| O4            | S1/S2            | no startup dependency / silent degradation       | P2    | P2   | fetch degradation      | same suite, degradation rows                             | rows               | verified |
| O5            | AC5              | docs/READMEs/changeset parity                    | P4–P5 | P4   | docs                   | parity diff + rg checks                                  | parity output      | verified |
| O6            | S2               | tools never reach the dedicated route end-to-end | P5    | P3   | provider e2e           | wrapped-stream probe (payload without tools/tool_choice) | E2E OK line        | verified |
| O7            | AC5              | suite budget + typecheck at head                 | P5    | P5   | gate                   | `bun test` ≤5 s; `bun run typecheck`                     | counts             | verified |

## Triaged steps

> Paste the `## Triaged steps` block from `runner unit-route --triage <slug>`
> here verbatim. This block is the machine's authoritative step list; the lane
> never re-derives or reorders it (owner: `skills/unit-lane/SKILL.md` §Turn contract).

`runner unit-route --triage dedicated-endpoint-models` is unavailable in this
clone (workflow substrate absent — the same recorded degradation as the #120
unit's SPEC): the router prints `TRIAGE ERROR — unit not found`. The unit-doc
was created with `ceremony unit create` at the resolved pin
(`agentic-workflow@5.0.3`); triage runs once the substrate exists. Steps are
the template's compressed-lane set, executed in order (P1→P5).

## Findings

| id  | S# / file:line | axis | severity | impact | class | route |
| --- | -------------- | ---- | -------- | ------ | ----- | ----- |

## Log

- **F1** — 2026-12-21, fold of review finding F1 (security · CRITICAL · blocking · source): `shell-guard.ts` catches double-quoted `$(…)` substitution (payload becomes its own segment) and treats a `$`-bearing command word (`nan$IFS`, `nan${IFS}`, unset-variable spacers) as a match, because a static lexer cannot resolve whether the expansion word-splits into `nan gpu`. RED corpus added first (3 new detector rows); repair in `src/gpu/shell-guard.ts#splitSegments`/`segmentInvokesNanGpu`. Evidence: `bun test test/issue-120-nan-gpu.test.ts test/issue-121-dedicated-models.test.ts` 51 pass / 0 fail; full gates at the fold commit 0cdd1ad: 1276 pass / 0 fail, typecheck clean, README parity clean.

- **R5** — 2026-12-21, review-change cycle 2 (fresh context) at PR head `5eca362` (mid-review foreign move `039ede7`→`5eca362` was log-only in `docs/LOGS.md`, affecting-path delta empty). Axes code/security/verify/perf ran report-only inline per `resolve-passes@1` (`spawn: "inline"` degradation recorded; isolated subagent spawns time out on this host); skipped design/a11y/seo/brand (no UI/web surface) and the dependency advisory pass (package.json untouched; pre-existing `ws` GHSA-37g9-w4hg-h9qr stays a report-note). The folded F1 fix re-verified at source at the reviewed head (`isNanGpuShellInvocation("nan$IFS gpu status")` and `'echo "$(nan gpu status)"'` both true; RED corpus rows green). `ceremony review cite` (gate-citation step) crashed upstream (`ReferenceError: citeMain is not defined` — mis-run cited check, recorded); structural sibling checks ran: frozen-acceptance blob `8dbab566` exact-match at `00af4dd`, workspace clean + in-sync, self-supervising-diff finding covered by the owner warranty (AGENTS.md delta = facts-ledger bullets only; lane message `.agentic-workflow/ledger/messages/2026-12-21-r4-review-report-only.md`), receipt state `absent` at the legacy head (verify exit 3). 0 material findings; 3 SUGGESTION · report-only counters, each refuted. → REVIEW-PASS; SHA-bound receipt posted by the emitter and refreshed at each settle (5eca362→27f1cc9).
- **G5** — 2026-12-21, review gate run, no handshake gate — there is no handshake gate to run: `scripts/local-gate.mjs` does not exist in this repo, the probe receipt answered `degraded` and was removed rather than fabricated (`gate-producer@1` absent). The declared gate ran directly at the audited head `ad56ec4`: `bun test` | 1,276 pass / 0 fail, `bun run typecheck` | 147 files no type errors, README EN/ES heading parity | diff exit 0.

- **L1** — 2026-12-21, the request, verbatim:
  ```
  Hay que añadir también soporte para este endpoint para que automaticamente te salga "tu modelo" https://nan.builders/es/docs/api#tag/dedicated-gpu
  ```
- **L2** — 2026-12-21, surface verified: `GET /dedicated/v1/models` +
  `/dedicated/v1/chat/completions` in `nan.builders/openapi.json`;
  personal-key chat rides `/v1/chat/completions` with `model:
"dedicated/<endpoint_uuid>"` (docs page fetched and read; issue #120 S10
  already recorded the same table).
- **P1** — 2026-12-21, RED corpus written and proven failing on the pre-P2
  tree (missing `modelToolDropOptions` export; merge/sanitizer gaps).
- **P2/P3** — 2026-12-21, dedicated merge (fetch-models) + dedicated-mode
  sanitizer (provider-factory/openai-compat-sanitizer) implemented; suite green.
- **P4/P5** — 2026-12-21, README EN/ES, AGENTS facts, changeset
  `2026-12-21-feature-4c736b1d.md`; differential DIFF_CLEAN (24 checks); E2E
  wrapped-stream probe OK (tools never reach the dedicated route); scratch
  removed; version untouched.
- **E1** — 2026-12-21, `bun test test/issue-121-dedicated-models.test.ts` ·
  exit 0 · 13 pass / 0 fail / 40 expect.
- **E2** — 2026-12-21, `bun test` · exit 0 · 1275 pass / 0 fail / 8463 expect ·
  84 files · 3.59 s (≤5 s budget holds).
- **E3** — 2026-12-21, `bun run typecheck` · exit 0 · 147 files clean;
  README EN/ES heading parity diff clean.

## Next

PR for the whole GPU feature line: **open** — https://github.com/gtrabanco/pi-nan-provider/pull/125
(`feat/120-nan-gpu`; this unit's work is pushed).
Remaining lane action: **none** — review-change cycle 2 ran (REVIEW-PASS, 0 material findings) and the SHA-bound receipt was posted on PR #125 by `runner review-receipt emit --pr 125 --head "$(git rev-parse HEAD)" --scope-base main …` (re-run verbatim only if a later affecting-path commit moves the head; the terminal `/audit-pr` gate follows).

## References

- API docs: https://nan.builders/es/docs/api#tag/dedicated-gpu and
  https://nan.builders/es/docs/dedicated-gpu (fetched 2026-12-21)
- OpenAPI: https://nan.builders/openapi.json (`listDedicatedModels`,
  `DedicatedModelList`, `DedicatedChatRequest`, `DedicatedMessage`,
  `DedicatedPart`; fetched 2026-12-21)
- Issue #120 S10.3 (the registered future work this unit implements)
- Related units: `docs/fix/issue-120-nan-gpu/SPEC.md` (S10/S11 verification)
