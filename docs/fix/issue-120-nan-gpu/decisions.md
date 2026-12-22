# Decisions — issue #120 (`/nan-gpu`)

- **D-120-01 — two-layer GPU core plus thin glue (S3).** `src/gpu/policy.ts` is
  pure policy (micros, consent matrix, quote/approval/error/resume/funding/
  publication/artifact rules); `src/gpu/cli.ts` is the only wrapper around the
  `nan` binary (version gate, capabilities gate, separated streams, exit-code
  first, validated JSON, injectable exec, never reads/prints credentials).
  `approvals.ts`, `dedicated.ts`, `operations.ts`, `tools.ts`, `command.ts`,
  `gate.ts` and `shell-guard.ts` are the thin glue around those two layers.
- **D-120-02 — approval is a deterministic human artifact (S5, C1).** The quote
  cache (`nan-gpu-quotes.json`) is written by the quote tool/command; only
  `/nan-gpu approve` can create an approval record (`nan-gpu-approvals.json`),
  bound to quote id, approved max micros, quote expiry and consent flags. A
  launch tool call never accepts consent flags from the model: it reads the
  cached quote, validates the unexpired approval, refuses a missing/expired/
  mismatching/increased cap, and sends the approved max and matrix flags.
- **D-120-03 — integer micros and no rounding (S12-C2).** `--max-eur` accepts
  only a plain decimal with at most six fractional digits, parses through
  string arithmetic to integer micros, and formats back through integer
  division (trimmed trailing zeros, no floats, no rounding). Human display
  uses Spanish decimal comma and currency symbol last; CLI args use an
  ungrouped decimal point.
- **D-120-04 — consent matrix is strict (S3, C1, PE-003).** `compatibility`
  must be `verified` or `unverified`, `requires_consent` must be boolean and
  match the compatibility row, and `restricted` must be boolean when present
  (absent means false per the community skill table); any missing/non-boolean
  or mismatching value stops before approval or launch.
- **D-120-05 — capabilities gate is fail-closed for managed jobs (C4).**
  Hosted managed-job operations require CLI ≥0.2.14, version 1 capabilities,
  `managed.available === true`, the exact requested kind in `managed.kinds`,
  and the selected `managed.spot`/`managed.on_demand` flag exactly `true`.
  Any missing/ill-typed field stops before upload/quote. Custom Python /
  Docker / isolated workloads always stop even if capabilities advertise them.
- **D-120-06 — uncertain outcomes never auto-retry (C3).** Launch errors and
  malformed/missing launch output become `launch_outcome_unknown` with
  verify-state guidance; `price_changed`/`allocation_failed` verify terminal
  rental billing fields; stop/launch release is verified with terminal rental
  status plus `billing_ended_at` when billed.
- **D-120-07 — dedicated chat classifier lives in policy (S10).** 503 with
  Retry-After yields a single retry decision (helper enforces one attempt),
  409 `endpoint_paused` returns a resume instruction without automatic retry,
  410 `endpoint_stopped`/`endpoint_failed` is terminal; 400 ambiguous_model,
  404, 409 stopping, 413, 429 and 502 are classified deterministically.
- **D-120-08 — status works without the CLI via REST, jobs stay CLI-only
  (S10).** `nan_gpu_status` always tries `GET /dedicated/v1/models` with the
  resolved personal key and best-effort CLI status; missing/old CLI still
  fails loudly for quote/launch/jobs/show/stop/download/publish. `/nan-usage`
  adds the dedicated REST section from `fetchUsageReport`; CLI enrichment is
  optional, timeout-bounded and silently degraded.
- **D-120-09 — GPU gate and shell block are separate (S7).** `/nan-mcp gpu`
  persists `gpuTools`, env `NAN_GPU_TOOLS` (and legacy alias `NAN_GPU_MCP`)
  wins over persisted over default-on; hiding applies next load/reload.
  `/nan-settings nanGpuShell block|allow|status` persists
  `nanGpuShellBlocked`; a `tool_call` hook blocks shell invocations of
  `nan gpu` only while blocked.
- **D-120-10 — artifact inspection never extracts.** `nan_gpu_download` lists
  tar entries and reads a bounded `report.json` directly from the archive
  bytes, rejecting traversal, links/special entries, oversize entries and
  unsupported tar types; nothing is extracted to the filesystem.
- **D-120-11 — docs and release metadata (S1, PE-011).** README EN/ES mirrors,
  AGENTS facts, one `feature` changeset citing #120, no package version bump,
  no AI stamp in code, unit ledgers and `docs/LOGS.md` entry shipped in the
  same change.
- **D-120-12 — existing test updates are contract-driven.** The exact tool/
  command registration lists gain the twelve GPU tools and `/nan-gpu`; the
  usage suites now assert the additive second GET `/dedicated/v1/models`
  instead of a single fetch. Every change is recorded in `test/decisions.md`.
- **D-120-13 — `buildUsageMessage` keeps its old `Date` overload (differential).** The issue #120 GPU section needed structured options, so the second parameter accepts `Date | { now?, dedicatedEndpoints?, gpuStatus? }`; a `Date` argument still pins the countdown exactly as before (base-vs-change differential `DIFF_CLEAN` on the untouched usage rendering, argument parser, error formatter and media tool definitions).
- **D-120-14 — shell-block detector is command-position aware.** `isNanGpuShellInvocation` splits simple-command segments (quotes, escapes, `;|&()`, newlines), skips env assignments and wrappers (`sudo`, `env`, `command`, `exec`, `nohup`, `time`, `nice`, `ionice`, `stdbuf`, `xargs`, `timeout`, `watch`, including option values), skips `{`/`}`/`!` segment keywords, unwraps backtick command-substitution payloads and nested `bash -c`/`sh -c` payloads and only treats a leading `nan` command followed by a `gpu` token as an invocation — `echo nan gpu` and `nan --version` stay allowed. (Extended 2026-12-21 folding external-verify advisory 2; see D-120-16.)

- **D-120-15 — advisory fold: the approval cap equals the quote ceiling (receipt advisory 1, 2026-12-21).** `buildGpuApprovalRecord` now ALSO refuses a `--max-eur` above the quote's `max_cost_micros` (`max_above_quote`); the approval cap is exactly the quote ceiling and `nan_gpu_launch` sends it verbatim. Rationale: the CLI never bills more than `max_cost_micros`, so a higher human cap is meaningless; equality closes the ambiguity the external-verify receipt recorded (S12-C2 "techo = max_cost_micros"). Launch-side validation is unchanged (increased/mismatching requested caps still refused).
- **D-120-16 — advisory fold: shell-guard detector closes the probed escapes (receipt advisory 2, 2026-12-21).** `segmentInvokesNanGpu` now also treats backtick command-substitution payloads as candidate commands (recursively, like `bash -c`), skips `{`/`}`/`!` segment keywords before command lookup, and adds `timeout`/`watch` (including option values) to `WRAPPERS`. The README/AGENTS wording now states the deterministic scope explicitly: a parser can never cover every shell grammar, and the launch approval (D-120-02) remains the spend authority regardless of how the CLI is invoked.

- **D-120-17 — the GPU plane is keyed by NAN_GPU_KEY only (owner decision 2026-12-21).** New `NAN_GPU_KEY` env var (`resolveGpuApiKey`, no fallback to NAN_API_KEY/stored credentials): `gpuToolsEnabled()` answers false without it (tools never register), `/nan-gpu` refuses with the honest reason (`gpuGateBlockReason`), `nan_gpu_status`/`/nan-usage` dedicated reads use it (`FetchUsageOptions.dedicatedApiKey`, `resolveGpuKey` injection), and the dedicated chat-model merge keys on it (`FetchModelsOptions.gpuApiKey` from the factory). Test pins in `test/issue-120-nan-gpu.test.ts` change accordingly: gate rows set `NAN_GPU_KEY`, a new row pins `NAN_API_KEY never satisfies`, and /nan-gpu command rows carry the key; the /nan-mcp media rows (issue #85/#107) inject the same key so the GPU-side of their exact lists stay comparable. Supersedes the S10/S11 "personal key" wording of the REST section — the endpoint itself still accepts both key kinds (docs 2026-12-19 verified), but this package now authorizes the GPU plane only through the dedicated key.

## Path protection records

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-120-nan-gpu.test.ts | P2 | 2026-12-21 | execute-phase | Owner decision 2026-12-21 (D-120-17): the GPU plane moves to NAN_GPU_KEY-only, so the gate/command rows gain the key in env, a new row pins `NAN_API_KEY never satisfies`, and /nan-gpu-without-key is refused. No #120 assertion is weakened: every existing behavior row still runs with the key present, and the two new rows assert strictly more (the missing-credential layer). Recorded here because the edit post-dates the P1 freeze; S7/C6 behavior is preserved behind the credential.
justification | test/issue-85-native-media-tools.test.ts | P2 | 2026-12-21 | execute-phase | Same D-120-17 credential move: the /nan-mcp rows that load the extension inject NAN_GPU_KEY so the GPU tools still register there and the media-gate assertions keep their exact lists. The media behavior under test is unchanged; only the environment the suite arms changes.
justification | test/issue-107-raw-media-api.test.ts | P2 | 2026-12-21 | execute-phase | Same D-120-17 credential move: exact registration-list rows inject NAN_GPU_KEY so the media-gate expectations keep comparing the same tool universe. No media or raw-export assertion changes.
justification | test/issue-121-dedicated-models.test.ts | P2 | 2026-12-21 | unit-lane | D-120-17: resolveCatalog's dedicated read is keyed by the new gpuApiKey (NAN_GPU_KEY); the corpus switches from `apiKey` to `gpuApiKey` on the routing-fixture calls and gains zero-key degradation rows.
```

- **D-120-18 — SUPERSEDES D-120-17: the GPU plane rides the personal key (NaN support, 2026-12-21).** The owner retracted the earlier claim ("Hice una afirmación que no es verdad... No hay que generar una api key para GPU, debería funcionar con NAN_API_KEY directamente según el equipo de soporte"). `NAN_GPU_KEY` is gone: `resolveGpuApiKey(registry?, stored?)` now aliases the same chain the inference key uses (`resolveNanApiKeyFromRegistry` — registry → stored credential → `NAN_API_KEY`), `gpuToolsEnabled()` is the #120 toggle alone, the `/nan-gpu` unavailable notice only names a disabled toggle, and every GPU read (status, usage dedicated section + CLI enrichment, model-refresh dedicated list via `FetchModelsOptions.gpuApiKey ?? apiKey`) authenticates with the personal key. Test arming of `NAN_GPU_KEY` is reverted (#120 gate/command/usage rows restored to their pre-D-120-17 shape; #85/#07/compat exact-list rows dropped the arming). The S10/S11 "personal key" wording becomes authoritative again.
