# GPT trio /v1/responses twins, tools policy, reasoning items (issues #110/#112)

- **Issue #110 (package 1.10.3, 2026-12-15): terra's chat tools are
  effort-conditional, and the closed GPT trio + `glm5.4` gain `/v1/responses`
  twins.** `gpt-6.1-terra` accepts function tools on `/v1/chat/completions`
  **exactly at `reasoning_effort: none`** (reporter's live probes 2026-12-15, in
  the issue; HTTP 400 at low/medium/high/xhigh with the gateway's own message) —
  the 2026-12-11 card's condition, which the 2026-12-14 wire-only reading had
  superseded. `src/fetch-models.ts#chatCompletionsToolPolicyFor` returns
  `keep` / `drop` / `drop-unless-effort-none`; the last is pinned by the
  catalog's `toolsRequireEffortNone: true` on terra's override and is decided at
  `onPayload` time by reading the payload's own resolved `reasoning_effort`
  (`SanitizerOptions.dropToolsUnlessEffortNone`) — `thinkingLevelMap.off` maps
  to `"none"`, so `thinking: off` keeps tools and every other level drops them;
  an absent field drops too (pi-ai never omits it for terra). `gpt-6.1-sol`,
  `gpt-6-astra` and uncatalogued responses-only ids keep the unconditional drop.
  The issue #114 correction (package 1.10.5, 2026-12-15) pins sol/astra with
  `toolsNeverOnChat: true` so a
  cached catalog (no live row) and a present-but-silent live row still drop
  their chat tools, and rewrites each `-responses` twin's outgoing payload
  `model` to its `twinBaseId` (NaN upstream only knows the base id; the
  suffixed id answers HTTP 403). `wrapApiForStrictSanitization` performs the
  rewrite after the sanitizer and before any caller `onPayload`, and skips the
  chat tool policy for models whose `api` is `openai-responses`.
  Four twin catalog entries — `gpt-6.1-terra-responses`, `gpt-6.1-sol-responses`,
  `gpt-6-astra-responses`, `glm5.4-responses` (owner decision "duplicate four",
  S5) — carry `api: "openai-responses"` and the base model's limits, ladder,
  input and compat (values copied from the base override at table-build time,
  never restated). `createProvider` receives an api **map** keyed by `model.api`:
  completions stays the existing wrapper chain, responses is the same chain over
  `resolveOpenAIResponsesApi()` (same host-anchor contract as the completions
  loader — root export first, anchored file URL to `api/openai-responses.lazy.js`
  then `compat.js`, loud failure; a second loader seam, issue #8/#90 rules
  unchanged). Twins surface while their base id is a live `/models` id
  (`mergeLiveWithGenerated` appends them; `filterModels` keeps them through the
  base id) and inherit the base row's live capabilities (limits, ladder, input,
  mid-convo flag) through the base id; a twin's own row still wins if NaN ever
  publishes one, and `applyOverlay` refreshes a stale persisted twin from the
  generated catalog (correction batch 4, D-110-07). Facts: terra's
  `toolCalling` moves to `openai-tools-reasoning-only` (source `issue-110`, the
  new citation id), the four twins declare `openai-responses`, and `catalog` is
  their provenance for the copied cells. **The `/v1/responses` route was measured
  live on 2026-12-15 (PE-007, owner-approved):** mid-conversation system is
  accepted in place and keeps the prefix cache (7,078/7,081 cached vs 0
  collapsed), usage/`cached_tokens` is reported (7,026/7,049 warm2),
  `prompt_cache_key`/`prompt_cache_retention`/`prompt_cache_options` are
  accepted, error bodies use the NaN JSON envelope (400
  `invalid_request_error` / 403 `auth_error`), and the reasoning-only cut
  arrives as `response.incomplete` with `incomplete_details.reason:
"max_output_tokens"` and the marker nested at
  `response.nan_truncation.reason: "reasoning_only_stream"` (no usage object) —
  `isReasoningOnlyStreamChunk` now reads the nested marker too (D-110-08/O16).
  The reporter's real-session workaround (issue comment 7746331303) remains the
  end-to-end tools+reasoning evidence; the probe ran Fase A on
  `gpt-6.1-terra` and the marker/error checks on unlimited `qwen3.6`. Unit:
  `docs/fix/110-gpt-responses-tools/`; regression corpus:
  `test/issue-110-gpt-tools-responses.test.ts`.

- **Issue #112 (package 1.10.4, 2026-12-15): `/v1/responses` reasoning items
  lose `status` before replay.** NaN emits `type: "reasoning"` items with
  `status: "completed"` and rejects that field when the client resends the
  item inside `input` (`400 Unknown parameter: 'input[N].status'`); `message`
  and `function_call` items accept `status` (HTTP 200), and a reasoning item
  without `status` is accepted with or without `encrypted_content` (isolation
  probes in issue #112, 2026-12-15). pi-ai's `openai-responses` replays each
  thinking block's `thinkingSignature` verbatim into `input`
  (`dist/api/openai-responses-shared.js:254-256`), so
  `sanitizeOpenAICompatPayload` now handles responses-shaped payloads (no
  `messages`, `input` array) and strips `status` from `type: "reasoning"` items
  only, preserving every other field and leaving non-reasoning items
  byte-identical (D-112-01). The responses branch is copy-on-change and returns
  a payload with no strip target unchanged; the chat `messages` path is
  untouched. Both api entries in `src/provider-factory.ts` already share the
  sanitizer wrapper, so the `-responses` twins get the strip through
  `onPayload`. No live probe was run (0 credits); regression corpus:
  `test/issue-112-responses-reasoning-status.test.ts`. The rest of the
  `/v1/responses` surface from issue #110's PE-007 was measured live on
  2026-12-15 (see the #110 bullet above). Unit:
  `docs/fix/112-responses-reasoning-status/`.
