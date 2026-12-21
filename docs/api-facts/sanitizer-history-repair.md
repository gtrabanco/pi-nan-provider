# sanitizer: tool-call repair and measured perf history (issues #52/#69/#89)

- **The #52 wedge is a payload defect, not an under-counting estimator** (verified
  2026-11-26 against the archived transcript and attempt log). A
  `mimo-v2.6-flash` session sat on the opaque 400 for two hours; the turn before
  the first 400 reports `input` 2,075 + `cacheRead` 559,232 = **561,307 prompt
  tokens** against a **1,048,576** window, while `estimateRequestTokens` answers
  625,484 for the same 2,170,428 payload bytes. Real ratio = 3.867 bytes/token,
  so the 3.47 divisor **over**-estimates by 11.4 % — the issue's "systematically
  underestimated" is backwards, and its ÷2.0 proposal would fabricate 1,085,214
  tokens for a request at 53.5 % of the window (a forced compaction plus a false
  cause on the error text). The real cause: the gateway streamed
  `{"type":"toolCall","id":"","name":"","arguments":{}}`, pi persisted pi's
  `"Tool  not found"` result with `toolCallId: ""`, and pi-ai copies both ids
  verbatim onto the wire (`api/openai-completions.js:1015-1022` for
  `tool_calls`, `:1073-1077` for `role:"tool"`) — so every replay of the history
  was rejected until a compaction removed the pair. `src/openai-compat-sanitizer.ts`
  now reconciles announced calls with their results in one ordered pass
  (`reconcileToolCalls`): empty id ← the answering `tool_call_id`, else a
  deterministic `call_<name>_<messageIndex>_<callIndex>` fallback (never a
  counter — a request-varying id invalidates the prefix cache); empty
  `function.name` → `function`; empty `tool_call_id` ← the announced call; a
  result with nothing to bind to is dropped. Real ids, `type !== "function"`
  grammar calls and unrelated fields are untouched. The overflow thresholds are
  unchanged on purpose. Regression tests: `test/issue-52-empty-tool-call-ids.test.ts`
  (the repair, the deterministic ids, the trailing invariants and the pinned
  measurement); `test/openai-compat-sanitizer.test.ts` stays byte-identical.

- **The sanitizer's two walks are not a hotspot, and fusing them was measured
  and rejected (issue #69, 2026-12-09).** `sanitizeOpenAICompatPayload` walks the
  message list twice — `messages.map(sanitizeMessage)` (schema conformance, ids)
  and `reconcileToolCalls` (binding, issue #52) — and issue #69 proposed one pass
  to win "~9.2 ms per turn". Measured on `4e1ddf2` with
  `bench/issue-69-sanitizer-single-pass/bench.ts` (1200 messages, 488k tokens,
  40 warm runs per side): the shipped sanitizer costs **0.30–0.52 ms** median per
  turn on the wire shape pi-ai emits (0.22–0.35 ms least-interrupted), and
  1.45–1.91 ms on an array-heavy shape pi-ai never produces — an order of
  magnitude below the issue's baseline, so the ~3 ms it aims at does not exist.
  The fused candidate is byte-identical (proven over 4152 cases by
  `diff-probe.ts`: 38 curated × 4 option sets + 4000 seeded-fuzz payloads) but
  its delta stayed inside the host's noise floor (−22 % … +17 % across six runs)
  and regressed consistently on the array-heavy shape (1.45–1.91 ms shipped →
  1.85–2.06 ms fused), so the two passes stay: the split documents two concerns
  and is not worth ≤0.05 ms. The `#52` regression above is unchanged and still pinned
  by `test/issue-52-empty-tool-call-ids.test.ts`. Re-check a future attempt with
  `bench.ts` (it self-checks that it times real work) and `diff-probe.ts`; the
  rejected implementation is kept, non-imported, at
  `bench/issue-69-sanitizer-single-pass/single-pass-candidate.ts`.

- **Minted tool-call ids yield to planted ids (issue #89, package 1.9.3).**
  `fallbackToolCallId` mints `call_<name>_<messageIndex>_<callIndex>`, and that
  algorithm is public in the repo, so a gateway can plant a real id in the
  history equal to the mint a later empty-id call would receive. Before #89
  `reconcileToolCalls` tracked ids per assistant message only, so the duplicate
  passed silently: the payload stayed schema-valid (no empty ids) while
  result↔call binding went ambiguous — reproduced as wire ids
  `[call_read_6_0, call_ping_9, call_read_6_0]`. Now the pass seeds one
  transcript-wide `Set` before it walks (every `tool_calls[].id` and every
  non-empty `tool_call_id`, real, planted or previously minted) and a colliding
  mint yields with the smallest free numeric suffix (`…-2`, `…-3`); the
  answering result adopts that id, so a renamed call keeps its OWN result and is
  never folded into the planted one. Load-bearing details: only a MINT enters
  the disambiguator (a real id is never rewritten — the #52 contract; the first
  implementation renamed `call_keep` and the frozen #52 suite caught it), the
  numeric tail is parsed rather than split so a dash in a tool name is not a
  second suffix, and no counter or randomness exists (a request-varying id would
  invalidate the prefix cache on every replay). Non-collision transcripts are
  byte-identical: positions are unique per mint, so the collector only acts when
  a planted id actually collides. **Adoption (receipt advisory A1, folded
  2026-12-10, owner S9):** an empty-id call whose answering result ECHOES a real
  id another call already announced folds on the CALL side with the same ladder
  — the real `tool_call_id` is never rewritten (the #52 contract) — and the
  check runs against a walk-order set (ids the repair walk already emitted), not
  the transcript-wide seed, because an id first announced AFTER the adopting
  call must not block adoption; the folded call's result keeps the echoed id,
  which now names the announced call that owns it. Verified: corpus RED 3/6 on `8992730`, green
  on the change; base-vs-change differential byte-identical over 4038 curated +
  seeded-fuzz cases; both benches inside their recorded envelopes. Regression
  tests: `test/issue-89-minted-id-collision.test.ts`;
  `test/openai-compat-sanitizer.test.ts` and
  `test/issue-52-empty-tool-call-ids.test.ts` stay byte-identical and green.
- Relative imports inside this package use `.ts` extensions (pi's official
  extension examples do the same; pi transpiles extension sources).
- pi 0.87 breaking changes NOT used by this package: `ContextEditEntry` added to
  the `SessionEntry` union, expanded `TurnEndEvent`, removed `shouldStopAfterTurn`,
  `SessionManager` canonical for provider context. The package touches none of them.
