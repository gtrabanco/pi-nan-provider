# Issue #52 — session wedge on `mimo-v2.6-flash`: the payload carries an empty tool-call id

https://github.com/gtrabanco/pi-nan-provider/issues/52

A `mimo-v2.6-flash` session wedged on HTTP 400 for two hours across every retry,
message and thinking level, and only recovered after the model changed and the
context was compacted. The issue attributes the wedge to `estimateRequestTokens()`
undercounting tokens. The archived transcript disproves that: the request that
failed was **561,307 tokens against a 1,048,576 window**, and the estimator —
asked about the same bytes — answered 625,484, i.e. _above_ the real count. What
the payload actually carried was a phantom tool call the gateway streamed with an
empty `id` and an empty `name`, plus pi's `"Tool  not found"` result with an empty
`tool_call_id`. That pair is not schema-valid, so every later request that
replayed it returned the same opaque 400 — a wedge no compaction threshold can
explain away, because there was nothing over the window to compact.

Applied inline under the repo's own local workflow (no `review-change`,
`audit-pr` or fold cycle on this change). Intent resolved `mismatch` at
`47d09b1` (see `## Scope notes` and `decisions.md`); the owner answered the
scope question with "Create the PR", which is read here as authority to ship the
recommended repair — recorded as D-52-01 so the reading is reviewable, not
implicit.

## Verbatim request (frozen)

Only change applied to the quoted text: markdown table pipes rendered as `|`.
No wording, ordering or punctuation altered. `S1` is the owner's instruction;
`S2`–`S21` come from the issue body (2026-11-26).

- **S1**: "Apply to this repository: issue #52"
- **S2**: "**Model affected:** `mimo-v2.6-flash` via `nan` provider" / "**Symptom:** Session stays permanently at HTTP 400 errors, 0 retries succeed, context never compacts." / "**Root cause:** `estimateRequestTokens()` undercounts tokens for JSON-encoded messages, so the overflow classifier never fires."
- **S3**: "The session works fine while the prompt cache is hot (99.5% hit rate, payload ~458 bytes). When the cache is lost, the full context (~560K tokens) must be sent as the request input."
- **S4**: "The request payload grows to **~2.17 MB** (JSON-encoded). NaN answers: `{"error":{"message":"Invalid request. Check your request parameters.","type":"invalid_request_error","code":"400"}}`"
- **S5**: "The `context-overflow-classifier.ts` module is supposed to reclassify this generic 400 as a context overflow (so pi auto-compacts and retries). **It does not fire.** The session enters an infinite loop of 400 errors."
- **S6**: "`context-overflow-classifier.ts` estimates input tokens by JSON-encoding the entire context (system prompt, tools, messages), measuring the byte length, and dividing by 3.47" — the listing of `estimateRequestTokens()` with `safeJsonLength()` and `Math.ceil(total / 3.47)`.
- **S7**: "`safeJsonLength()` uses `JSON.stringify(value).length` — this includes JSON structural bytes: field names (`\"role\"`, `\"content\"`, `\"type\"`), quotes, colons, commas, braces, escape characters. These structural bytes are **not** the same as the raw text characters that the model tokenizes."
- **S8**: "The estimate is **not a token count**. It is a heuristic that happens to work when the ratio between JSON-encoded bytes and model tokens is close to 3.47, which is approximately chars/token for English text. But JSON encoding inflates the byte count with structural overhead that the model does not process as separate tokens."
- **S9** (measurement table): "HTTP `payload_bytes` (last request) | 2,170,428 bytes"; "`JSON.stringify(messages) + JSON.stringify(tools) + systemPrompt.length` | ~2,170,000 bytes (matches payload_bytes — the estimate measures the right thing, but uses the wrong divisor)"; "**Estimated tokens** (2,170,428 / 3.47) | **~625,483**"; "Model `contextWindow` | 1,048,576 tokens"; "Overflow check: `625,483 > 1,048,576` | **FALSE** — overflow NOT classified"
- **S10**: "The actual model token count exceeds 1M (hence the 400), but the estimate reports 625K because the 3.47 divisor is calibrated for raw text, not JSON-encoded size. The estimate is **systematically underestimated** for large payloads where JSON structural overhead is proportionally smaller than the content, but the divisor still undercounts."
- **S11**: "Before the error: `cacheRead=559,232`, `totalTokens=562,805`, payload ~458 bytes (cache hit). After cache drop: `cacheRead=0`, payload 2,170,428 bytes, 400 error."
- **S12**: "The overflow check ran with the full context but estimated only ~625K tokens (well under the 1M context window), so it never fired. The raw 400 from NaN was never reclassified."
- **S13**: "### Session transcript `/home/agent/.pi-web/archived-sessions/2026-11-25T17-24-52-559Z_01a213bd-24cf-708b-a681-cd801e702cf6.jsonl`" / "This is an archived session that ran from 2026-11-25 17:25 to 2026-11-26 20:22. The overflow occurred at the end."
- **S14**: "**Line 636 (first error):** `stopReason=\"error\"`, `errorMessage=\"400: {\\\"message\\\":\\\"Invalid request. Check your request parameters.\\\"}\"`, `content=[]`, `totalTokens=0`" / "**Lines 637-645:** User sent `.`, `\"continue working\"`, `\"continue with the review\"`, `.` — all returned identical 400 errors" / "**Line 649:** The transcript ends 2 hours later still in the error state"
- **S15**: "### HTTP attempts log `/home/agent/.pi/agent/nan-http-attempts.jsonl`" / "Shows the actual HTTP request/response for the error. The `payload_bytes` field confirms the request size" — the `attempt` row with `"status": 400`, `"payload_bytes": 2170428`, `"error_type": "invalid_request_error"`, `"error_code": "400"`.
- **S16**: "The last successful response had `input=2,075` tokens with `cacheRead=559,232` (99.5% hit rate). The cache was completely lost between that response and the first error (0 cache hits). The next request sent the full context."
- **S17**: "The same model (`mimo-v2.6-flash`) has had 1,572 entries in `nan-http-attempts.jsonl`. 10 of those returned 400 status. The overflow classifier has been consistently failing to detect this case."
- **S18**: "The `estimateRequestTokens()` function needs a **correction factor** to account for the difference between JSON-encoded byte length and actual model token count. The current divisor of 3.47 is based on raw text chars/token, not JSON-encoded bytes/token."
- **S19** (the three proposed options, verbatim): "1. Apply a correction multiplier to the estimate (e.g., divide by ~2.0 instead of 3.47 for large payloads)"; "2. Measure the actual JSON-encoded request body (as `payload_bytes` does in `http-attempts.ts`) and use that directly"; "3. Use a lower ceiling for the overflow check (e.g., check against 80% of contextWindow instead of 100%)"
- **S20**: "The fix should be in `context-overflow-classifier.ts`, specifically `estimateRequestTokens()` or the overflow check logic in `classifyContextOverflowError()`."
- **S21**: "## Related issues" — "[earendil-works/pi#9409](https://github.com/earendil-works/pi/issues/9409) — \"Sessions wedge permanently at the context ceiling on reasoning models\" (upstream tracking issue)"; "This is the specific mechanism for how the wedge occurs in the `nan` provider"

## Acceptance criteria

One observable criterion per `S#` (grouped only where the behaviour is the
same), each naming the check that proves it.

| id  | S#                          | Criterion                                                                                                                                                                                                                                                                                                  | Check                                                                                                                                                                                      |
| :-- | :-------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S1                          | The issue is applied on the verified head with no unrequested behaviour change: the pre-existing suites stay green.                                                                                                                                                                                        | `bun test` exits 0; `bun run typecheck` exits 0                                                                                                                                            |
| C2  | S2, S5                      | A payload that replays the archived phantom tool call and its result is rewritten so no `tool_calls[].id` and no `tool_call_id` is empty — the 400 cause is removed instead of being reclassified.                                                                                                         | `bun test test/issue-52-empty-tool-call-ids.test.ts` exits 0                                                                                                                               |
| C3  | S2                          | The repair is deterministic: replaying the same history twice yields identical ids, so a repaired payload never invalidates the gateway's prefix cache.                                                                                                                                                    | `bun test test/issue-52-empty-tool-call-ids.test.ts` exits 0                                                                                                                               |
| C4  | S2                          | An assistant tool call whose `function.name` is empty gets a non-empty name; a call with a non-`function` type (grammar tools) is left untouched.                                                                                                                                                          | `bun test test/issue-52-empty-tool-call-ids.test.ts` exits 0                                                                                                                               |
| C5  | S2                          | A `tool` message whose `tool_call_id` is empty binds to the id of the announced call it answers, pairwise across multiple calls; one with nothing to bind to is dropped (the only schema-valid outcome).                                                                                                   | `bun test test/issue-52-empty-tool-call-ids.test.ts` exits 0                                                                                                                               |
| C6  | S2                          | The existing sanitizer invariants hold unchanged: every non-empty id, every non-assistant `tool` message with a real `tool_call_id`, and every other field survives byte-identical.                                                                                                                        | `bun test test/openai-compat-sanitizer.test.ts` exits 0                                                                                                                                    |
| C7  | S2, S6, S20                 | The repair runs at the provider boundary that owns the outbound payload (`sanitizeOpenAICompatPayload`, reached through `wrapApiForStrictSanitization`), so a real `stream()` call emits the repaired body.                                                                                                | `bun test test/issue-52-empty-tool-call-ids.test.ts` exits 0                                                                                                                               |
| C8  | S9, S10, S11, S16, S18, S19 | The measurement is pinned as disproof: the archived payload's 2,170,428 bytes are 3.867 bytes/token against the model-reported 561,307 prompt tokens, so the 3.47 divisor over-estimates and must not be loosened; the ÷2.0 option would fabricate 1,085,214 tokens for a request at 53.5 % of the window. | `bun test test/issue-52-empty-tool-call-ids.test.ts` exits 0                                                                                                                               |
| C9  | S5, S12, S18, S20           | `classifyContextOverflowError` still refuses to rewrite the archived 400 at that size for `mimo-v2.6-flash` — no false overflow is introduced, and `src/context-overflow-classifier.ts` is not touched.                                                                                                    | `bun test test/issue-52-empty-tool-call-ids.test.ts` exits 0; `git diff --stat 47d09b1 -- src/context-overflow-classifier.ts` prints nothing                                               |
| C10 | S1                          | The change is documented where the shipped behaviour is described: both READMEs carry the new corrected shape in their sanitizer section with identical heading structure, and the CHANGELOG + version record the release.                                                                                 | `bash -c 'rg -q "tool_call_id" README.md README.es.md'` exits 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0 (heading levels; the titles are translated) |
| C11 | S1                          | No pre-existing test is skipped, deleted, relaxed or rewritten to pass; the only test changes are additions.                                                                                                                                                                                               | `git diff 47d09b1 -- test/` shows no removed assertion; `bun test` exits 0                                                                                                                 |
| C12 | S3, S11, S14, S15, S17      | The archive evidence is reproduced from primary sources, not from the issue prose: one empty-id `toolCall` and one empty-id `toolResult` in the transcript, five `mimo-v2.6-flash` 400s sharing a ~2.17 MB payload.                                                                                        | `bash -c 'rg -c "\"toolCallId\":\"\"" <transcript>'` prints `1`; `rg -c "$(printf '"status":400')" ...` see `## Evidence`                                                                  |

## Scope notes (decisions delegated by the request, recorded here)

- **The issue's diagnosis is rejected on evidence, not on preference** (D-52-02).
  `S10` ("The actual model token count exceeds 1M") is contradicted by `S16`'s
  own number: `input` 2,075 + `cacheRead` 559,232 = **561,307** prompt tokens,
  i.e. 53.5 % of the 1,048,576 window, recorded on the assistant turn that
  immediately precedes the first 400. The estimator's 625,484 is therefore an
  **over**-estimate (real ratio 3.867 bytes/token > the 3.47 divisor), the exact
  opposite of `S8`/`S10`'s "systematically underestimated". Changing the divisor
  or the ceiling (`S18`, `S19`) would not describe this request; it would force
  compaction on healthy sessions and stamp a false cause on the error text.
  PE-001..PE-004.
- **The measured bytes are kept honest** (D-52-03): `S19`'s option 2 ("measure the
  actual JSON-encoded request body … and use that directly") is rejected as a
  _threshold_ because it changes nothing — `estimateRequestTokens` already
  measures that same byte length (the issue's own table says it "matches
  `payload_bytes`"). The tap's `payload_bytes` stays in `nan-http-attempts.jsonl`
  as the diagnostic it already is.
- **`S20`'s file is respected in substance, not literally** (D-52-04): the
  payload repair belongs to the module that owns outbound schema conformance
  (`src/openai-compat-sanitizer.ts`, whose contract already reads "always
  schema-valid … no matter how the history was constructed") and not to the
  overflow classifier, which classifies _errors_ — an already-fixed cause needs
  no classification. `src/context-overflow-classifier.ts` is therefore unchanged,
  pinned by C9.
- **Deterministic fallback ids** (D-52-05): the existing `toToolCall` fallback
  used a monotonic process counter, so a repair would mint a new id on every
  request and invalidate the server-side prefix cache — the very cache path the
  #35/#17 work exists to observe. Ids are now derived from `(messageIndex,
callIndex)`, unique within a payload and stable across replays.
- **Dropping is the last resort, not the first** (D-52-06): a `tool` message with
  an empty `tool_call_id` and no announced call to bind to cannot be made valid
  by rewriting, so it is dropped; anything with a real id is preserved, including
  the orphan the existing "leaves non-assistant messages untouched" test covers.
- `docs/` is gitignored in this repo (owner decision, PE-007); the unit doc and
  ledgers are written on disk like the #47/#49 units, not force-added.

## Log

- 2026-11-26 — Unit opened from issue #52 at `47d09b1` (clean tree, `main`,
  package 1.6.3 = npm latest, pi/pi-ai 1.6.0). Intent resolved **`mismatch`**:
  the issue's root cause is contradicted by the transcript it cites, so the
  remedy was escalated as one focused question with four concrete options
  (repair / repair+issue / issue-only / probe-first) instead of being guessed.
- 2026-11-26 — Owner answered the open scope question with "Create the PR".
  Recorded as D-52-01: authority to ship the recommended repair (option A).
  The other three options remain available as a re-cut if the owner prefers.
- 2026-11-26 — Baseline gate at `47d09b1`: `bun test` → 571 pass / 0 fail /
  3204 expect / 44 files; `bun run typecheck` → exit 0.
- 2026-11-26 — Ledgers frozen before any code: obligations O1–O9,
  evidence PE-001–PE-010, criteria C1–C12.
- 2026-11-26 — P1 (RED): `bun test test/issue-52-empty-tool-call-ids.test.ts`
  → 0 pass / 6 fail before any `src/` change (empty ids survive sanitization,
  the orphan is kept, and the deterministic-id assertions fail on the counter).
- 2026-11-26 — P2: `src/openai-compat-sanitizer.ts` — `toToolCall` stops minting
  counter ids and defers every id to the ordered repair pass; a new walk
  reconciles assistant `tool_calls` with the `tool` messages that answer them
  (bind, fall back deterministically, drop only the unrepairable orphan).
- 2026-11-26 — P3: docs. README EN/ES sanitizer section gains the sixth
  corrected shape with identical headings, CHANGELOG 1.6.4, `package.json`
  1.6.4, both badges, AGENTS.md bullet with the measurement.
- 2026-11-26 — P4: full gate green; differential against a `47d09b1` copy shows
  the delta is exactly the new tests.
- 2026-11-27 — P5 (advisory batch, T6): folded the external-verify receipt's
  three advisories as one documentation batch (D-52-08): sanitizer header
  gains corrected shape 6 for the empty-id repair, both READMEs scope the #52
  bullet to function-type tool calls and uncouple the model-switch clause from
  the size recheck, PE-010 re-measured (790 → 817 attempt rows for
  `mimo-v2.6-flash`, 5 × 400 stable). Validators live in O10's cell; no
  version move. Logged in `docs/LOGS.md`.

## Evidence

| date       | work                              | proof                                                                                                                                                                                                                                                                                  | checks |
| :--------- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-11-26 | baseline (pre-change)             | `bun test` → 571 pass / 0 fail / 3204 expect / 44 files; `bun run typecheck` → exit 0 at `47d09b1`                                                                                                                                                                                     | ok     |
| 2026-11-26 | O1–O4, O6 RED corpus              | `bun test test/issue-52-empty-tool-call-ids.test.ts` → 6 pass / 6 fail / 20 expect before any `src/` change (the six repair cases fail; the measurement pins and the two already-true invariants pass)                                                                                 | ok     |
| 2026-11-26 | O1–O4 implementation              | `bun test test/issue-52-empty-tool-call-ids.test.ts` → 12 pass / 0 fail / 44 expect (pair repair, no empty id anywhere, deterministic replay, empty `function.name` vs grammar call, pairwise binding, real-id orphan preserved, unrepairable orphan dropped, onPayload wire path)     | ok     |
| 2026-11-26 | O6 pre-existing invariants        | `bun test test/openai-compat-sanitizer.test.ts` → 21 pass / 0 fail / 99 expect, byte-identical to base (the suite was not edited; `git diff 47d09b1 --stat -- test/` prints nothing)                                                                                                   | ok     |
| 2026-11-26 | O7 archive receipts               | `rg -c '"toolCallId":""' <transcript>` → `1`; `rg -c '"type":"toolCall","id":""' <transcript>` → `1`; `mimo-v2.6-flash` attempt rows → 790, of which 5 × 400 with `payload_bytes` 2,170,428 → 2,170,686 (PE-006, PE-010)                                                               | ok     |
| 2026-11-26 | O5 classifier untouched           | `git diff --stat 47d09b1 -- src/context-overflow-classifier.ts` → no output (exit 0)                                                                                                                                                                                                   | ok     |
| 2026-11-26 | O8 docs validators                | `bash -c 'rg -q "tool_call_id" README.md README.es.md && rg -q "1.6.4" package.json CHANGELOG.md'` → exit 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0 (25 headings each); both badges `version-1.6.4`                                            | ok     |
| 2026-11-26 | O9 full gate                      | `bun test` → 583 pass / 0 fail / 3248 expect / 45 files; `bun run typecheck` → exit 0                                                                                                                                                                                                  | ok     |
| 2026-11-26 | O9 differential (suite)           | base `47d09b1` copy (`git archive` in `mktemp`, `node_modules` symlinked) → 571 pass / 0 fail / 3204 expect / 44 files + typecheck exit 0; head → 583 / 0 / 3248 / 45 + typecheck exit 0 — delta is exactly the 12 tests of the new suite, zero base test lost                         | ok     |
| 2026-11-26 | O9 differential (payload shaping) | Same four fixtures through the base and head `sanitizeOpenAICompatPayload`: `phantom` DIFFERS (`id: ""`/`tool_call_id: ""` → `call_function_1_0` on both sides, `name: ""` → `function`); `healthyReplay`, `contentToolCall`, `orphanRealId` IDENTICAL — no unrequested payload change | ok     |
