# Decisions — issue #119

- **D-119-01 — burst model is a local token bucket over the existing send
  records (S3, S9-C3, PE-003).** Capacity 5, refill one token per 10 s:
  replaying the per-reporter records from the local sidecar gives the remaining
  tokens; fewer than one token yields the wait in ms. One in-flight request is a
  process-wide guard in `sendFeedback` (the transport every caller shares) and
  is reflected in `feedbackRateLimit`. NaN's real accounting is per key; this
  local counter is per agent dir and therefore conservative (same note as
  D-103-06). The burst wait is anchored to the MOST RECENT send (EV-2026-12-19
  A1): the trailing run of consecutive sends fewer than 10 s apart arms it
  once it reaches 5, and the next send waits until 10 s have passed since the
  LATEST send; a gap of a full interval closes the run, so a slow history
  never blocks. The earlier token-bucket wording ("one token refilled every
  10 s") was superseded — it measured from the first send and could open the
  next slot ~5 s after a five-send burst spaced 1 s apart.
- **D-119-02 — `503 busy` alone gets one retry (S3, S9-C3, PE-003).** Retry
  only when the response is HTTP 503 and `error.code` is `busy` (a generic 503
  with no code is treated the same); `attachments_unavailable` and any other
  code are never retried. Wait `Retry-After` seconds (default 5 s when the
  header is absent) via an injected sleep so tests stay instant. `403`, `429`,
  every other status and transport failures are never retried.
- **D-119-03 — the LLM never owns evidence fields (S4, S8, S9-C2).** The core
  sends the LLM the user's description plus a compact turn index built from
  `DebugTurn` (`turn_id`, `timestamp`, `model`, `error`, `error_subtype`,
  `status`, `stop_reason`), never prompt/completion text. It returns one JSON
  object; the core validates `turn_id` against the index, `type` against
  `DEBUG_FEEDBACK_TYPES`, `message` 1–4000 non-blank, and rejects secret-like
  text (`sk-`, Bearer tokens, key/password assignments). `request_id`, `model`,
  `client`, `reporter` and the final schema key set are built from the selected
  `DebugTurn` and code, ignoring any extra keys the LLM emitted.
- **D-119-04 — one injected LLM call, default `qwen4-35b-a3b` (S7, S8, S9-C4,
  PE-004).** The core resolves the setting from `nan-provider.json`
  (`feedbackModel`, default `qwen4-35b-a3b`) or `inherit` (`ctx.model`). Catalog
  ids are validated against `NAN_GENERATED_MODELS`; at call time the model is
  looked up in the session registry (the NaN provider for a catalog id, or the
  session model for `inherit`), auth is pre-checked via the registry, and a
  missing/unauthenticated model fails loudly before any call. The single call
  is `modelRegistry.complete(model, context)`, injected in tests; no agent loop.
- **D-119-05 — command and tool share the core, with different gates (S5, S6,
  S9-C1).** `/nan-feedback` owns the human UI: `--yes`, `--no`, confirm by
  default and `ctx.ui.input` when the free argument is missing. The deferred
  `nan_feedback` tool executes the same core directly as `reporter: "agent"`
  (the agent's in-task route). Sending paths check the shared local limit before
  spending the LLM call; `--no` drafts without consuming a send slot or checking
  the send limit.
- **D-119-06 — thin skill published at package root (S6, S9-C5, PE-008).**
  `skills/nan-feedback/SKILL.md` is declared through
  `pi.skills: ["./skills"]` and shipped by adding `"skills/"` to `files`; it
  only states when to call `nan_feedback` and never to compose `curl` or raw
  payloads. The three repo-local `.pi/skills` entries remain local and unshipped;
  the issue-70 test's "package skill-free" assertion is replaced with the
  narrower invariant (only `nan-feedback` is a package skill, `.pi` stays out).
- **D-119-07 — exact-list test updates are contract moves, not relaxations.**
  `test/compat.test.ts`, `test/issue-85-native-media-tools.test.ts` and
  `test/issue-70-repo-skills.test.ts` pinned the pre-#119 tool/command list and
  the skill-free package; each change is recorded in `test/decisions.md` with the
  superseding requirement and all other assertions stay intact.
- **D-119-08 — no live probes (PE-010, S9-C6).** The burst/503 contract comes
  from the community skill at the pinned commit; tests inject both the feedback
  fetch and the LLM completion, so zero network calls and zero credits are spent.
- **D-119-09 — `/nan-settings` persisted state and validation (S7).**
  `feedbackModel` joins `NanProviderState`; absence or blank means default
  `qwen4-35b-a3b`; `/nan-settings feedbackModel <value>` accepts `inherit` or a
  catalog id from `NAN_GENERATED_MODELS` and refuses anything else without
  writing. Status output reports the effective value and source.
- **D-119-10 — high risk tier is the classifier's named signal (S1, Risk
  tier).** `test/issue-85-native-media-tools.test.ts` carries the classifier's
  `destructive (writeStoredKey)` named signal; the work proceeds inline on the
  local-apply route with the signal quoted in `## Impact`, and the deterministic
  gates are still run.
- **D-119-11 — release metadata.** One `fix` changeset fragment citing #119;
  `package.json` version stays 1.10.7 (never bumped in a PR).
- **D-119-12 — no repo-wide `bun fmt` (pre-existing baseline trap).** The
  repository's formatter baseline is known not to be clean (D-116-05 / D-73-06:
  a repo-wide `bun fmt` rewrites ~250 historical files, including the issue #67
  regex pin). Style was matched to the surrounding files manually; the
  deterministic gates (`bun test`, `bun run typecheck`) are the verified
  evidence. This keeps the diff scoped to the unit instead of adding a
  repository-wide formatting rewrite.
