# feedback surface and /nan-feedback flow (issues #103/#119)

- **`POST /v1/feedback` is the feedback surface (issue #103, verified 2026-12-11
  against `https://nan.builders/openapi.json`).** `/nan-debug --report
<turn-id|last>` composes an anonymous body and sends it only after
  `ctx.ui.confirm`; `--report` never writes an artifact. The schema is
  `additionalProperties: false` (unknown keys are a 400), requires `type`
  (`bug|feature|model_quality|docs|billing|other`) and `message` (1–4000 chars),
  and accepts `reporter` (`human|agent`, default `human`), `client`
  (`{name?, version?}`, ≤64 each), `model` (≤128) and `request_id` (≤256).
  `request_id` is **the response id or its `x-litellm-call-id` header** — the
  HTTP attempt tap's own `request_id` is this client's UUID and is NEVER sent;
  an uncaptured call id is omitted (C2), not invented. `201` returns
  `{id, message}`. `403 entitlement_required` means no active paid subscription
  and is terminal — never retry; `429`/`503` carry `Retry-After`; agent reports
  are limited to 20/h and 100/day per key (human 10/h, 50/day). Transport is the
  shared `https:`-only `resolveValidatedBaseUrl()` plus the optional attribution
  header. `turns.jsonl` gained `turn_id` (`<session_id>:<turn>`) and `call_id`
  (`x-litellm-call-id`, else the response id); `x-litellm-call-id` joined the
  attempt tap's header whitelist for this. A bounded local counter,
  `nan-feedback-sends.jsonl` (via `createBoundedJsonlSink`, 5 000 rows), refuses
  before spending a request; it is a per-agent-dir guard, not a replica of NaN's
  cross-key accounting. Regression test:
  `test/issue-103-nan-report-feedback.test.ts`.

- **`/nan-feedback`, `nan_feedback` and `/nan-settings` (issue #119, verified
  2026-12-18 against the community report-feedback skill @ e9ab510).**
  `src/nan-feedback.ts` enforces the full documented feedback contract: one
  in-flight request per local process, a burst guard over
  `nan-feedback-sends.jsonl` (after five consecutive sends fewer than 10 s
  apart, the next waits until 10 s have passed since the latest send —
  EV-2026-12-19 A1), one
  retry of `503 busy` after `Retry-After` (default 5 s; never on `403`, `429`,
  `503 attachments_unavailable` or transport errors), and a `403` message
  stating that token packs bought without a subscription do not grant access.
  `src/feedback-flow.ts` is the deterministic shared core: it builds a compact
  turn index from `buildDebugReport` (`turn_id`, `timestamp`, `model`, `error`,
  `error_subtype`, `status`, `finish_reason` — never prompt/completion content),
  makes exactly one `ctx.modelRegistry.complete(model, context)` call (no agent
  loop), strictly validates the JSON (`turn_id` must exist, `type` in
  `DEBUG_FEEDBACK_TYPES`, `message` 1–4000, secret-like `sk-`/Bearer/credential
  text rejected), and takes `request_id`, `model`, `client` and `reporter` only
  from the selected `DebugTurn`/code (a captured call id, omitted when absent).
  `/nan-feedback [--yes|--no] [what to report]` (`src/feedback-command.ts`)
  wraps it: `--yes` sends without asking, `--no` prints the draft and never
  asks/sends, no flag confirms with `ctx.ui.confirm`, and a missing argument
  prompts with `ctx.ui.input`. The deferred `nan_feedback` tool (TypeBox
  `description` schema, registered unconditionally beside the five media tools)
  uses the same core as `reporter: "agent"`. The thin published skill is
  `skills/nan-feedback/SKILL.md`, declared through `package.json`
  `pi.skills: ["./skills/nan-feedback"]` and shipped by `files: ["skills/"]`;
  it only routes to the tool and forbids composing `curl`/raw payloads; the
  three `.pi/skills` entries stay repo-local and unshipped.
  `/nan-settings feedbackModel <catalog-id|inherit>` persists `feedbackModel`
  in `nan-provider.json` (`src/nan-state.ts`); default `qwen4-35b-a3b`
  (unlimited), `inherit` uses `ctx.model`, and an unavailable or
  unauthenticated model fails loudly before the LLM call. Regression corpus:
  `test/issue-119-nan-feedback-flow.test.ts`; unit:
  `docs/fix/issue-119-nan-feedback-flow/`.
