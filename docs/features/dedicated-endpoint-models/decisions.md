# Decisions — dedicated-endpoint-models

- **D-121-01 — one reader, three consumers (S1).** `src/gpu/dedicated.ts`'s
  `fetchDedicatedEndpoints` stays the only transport for
  `GET /dedicated/v1/models`; the model-refresh path consumes its structured
  result instead of a second fetch implementation. `/nan-usage`,
  `nan_gpu_status` and the new refresh share the same timeout contract
  (10 s) and the same silent-degradation semantics (401/403/empty/transport →
  no dedicated models, startup never blocked).

- **D-121-02 — merge, not mutate (AC1/AC2).** The dedicated list is merged in
  `mergeLiveWithGenerated`'s caller (`resolveCatalog`), because the shared
  live fetch and the dedicated fetch are independent: a shared failure
  degrades to the baseline, a dedicated failure degrades to shared-only.
  Dedicated ids are appended after the shared set (order: shared ids first,
  then dedicated), excluded from `unknown`/`nonChat` bookkeeping, and carry
  the same `withProviderAttribution` header as every other model.

- **D-121-03 — conservative capability, honest name (AC1).** A dedicated
  model's capability data is the documented safe envelope the same way
  uncatalogued shared placeholders are built: it takes its limits from the
  `MEASURED_PINS`-free placeholder defaults (contextWindow 128k / maxTokens
  4k, `UNKNOWN_MODEL_LIMITS`) because the dedicated list row publishes no
  token limits (OpenAPI `DedicatedModelList.Item`: only `id`, `object`,
  `created`, `owned_by`, `base_model` — never invented). `reasoning` stays
  false and input stays `["text"]` unless the row says otherwise — the
  name for the selector is `base_model` when present (fallback: the raw id).

- **D-121-04 — the dedicated sanitizer mode is id-keyed (AC3).** The gateway
  constraints belong to the ROUTE, not to a compat key on a catalog entry
  (nothing on the wire asserts them; the OpenAPI schema does). The sanitizer
  wrapper consults the model's id prefix (`dedicated/`), so persisted store
  entries, live refreshes and hand-built `models.json` entries all conform
  without a capability contract. A shared-catalog id is never affected.

- **D-121-05 — payload conformance is drop-based, not rewrite-based (AC3).**
  The transform deletes `tools`/`tool_choice` (no function tools), deletes
  reasoning fields (`reasoning_effort`, top-level `reasoning`; per-message
  `thinking` blocks fold to text — schema-legal per `DedicatedMessage`) and
  drops image parts whose URL is not a `data:image/(jpeg|png);base64,` URL
  (remote URLs unsupported). Part folding is copy-on-change: a payload
  without the target fields is returned untouched. Empty user/system content
  (`""`) is forbidden by the schema (`then.content.not.const`) — pi never
  emits it, but a defense-in-depth empty-content guard is out of scope
  (never seen in practice; recorded as a report-note at review if hit).

- **D-121-06 — error classification stays in GPU policy (AC4).** The
  dedicated chat error table lives in `src/gpu/policy.ts`
  (`classifyDedicatedChatError`, shipped with #120): 400 ambiguous_model →
  send full id, 409 endpoint_paused → resume instruction, 410 → terminal.
  The new unit re-uses it, and adds the missing rows the classifier already
  covers (`413`, `429`, `502`, `503` + Retry-After single retry). No second
  table is created.

- **D-121-07 — filterModels keeps dedicated ids (AC2).** pi-ai's filter runs
  the live-set availability guard on shared ids; a `dedicated/…` id is kept
  unconditionally by the key's own refresh result (it IS the authoritative
  list) and is never subject to the shared-catalog exact-match rule.
  Conversely, a stale persisted `dedicated/…` entry whose refresh answers
  empty/401 is DROPPED from `available` (its authority is the dedicated list,
  and an empty list means the endpoint is gone) — the overlay drops it at
  read time the same way #32 drops stale non-chat rows.

- **D-121-08 — no gate on the model surface (S1).** The `/nan-mcp gpu` toggle
  governs the `nan_gpu_*` TOOLS a model can call; the model selector surface
  is standard provider behavior (every provider's models appear). A user who
  does not contract Dedicated GPU sees nothing (401/empty adds no models), so
  no new gate or setting is introduced. If the owner asks for an opt-out
  later, `/nan-settings` gains a key — recorded as future work, not built
  speculatively.

- **D-121-09 — docs and release metadata.** README EN/ES mirrors gain the
  dedicated section next to the GPU section; AGENTS.md gains the #121 facts
  block (verified surface, sanitizer mode, merge direction); one changeset
  fragment cites the work as the #120 S10.3 follow-up; package.json version
  untouched in the PR.
- **D-121-11 — SUPERSEDES D-121-10: the dedicated chat-model merge rides the personal key (NaN support, 2026-12-21).** `FetchModelsOptions.gpuApiKey` becomes an override defaulted to `apiKey` (the shared credential the factory already resolves from pi's registry/env); `NAN_GPU_KEY` no longer exists anywhere. The 401/403 degradation semantics are unchanged (no subscription → no section, no phantom models). Zero-key tests keep pinning that no read happens without any key.
