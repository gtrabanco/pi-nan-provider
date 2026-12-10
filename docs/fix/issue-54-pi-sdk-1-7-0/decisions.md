# Decisions — chore/pi-sdk-1.7.0 (issue #54)

## Decision log

| ID | Decision | Alternatives considered | Rationale |
|---|---|---|---|
| D-54-01 | Realign devDependencies + package version to 1.7.0 (MINOR tracks the pi release line). | PATCH release. | AGENTS.md version policy: MINOR is reserved for tracking pi's minor releases, and this release also carries a new capability (image options). |
| D-54-02 | Keep an explicit attribution opt-out instead of dropping the gate. | Always send `X-Pi-Provider` (pi 1.7's own `getClientIdentity()` now always sends `PI_ATTRIBUTION`). | pi 1.7 removed `enableInstallTelemetry` + `PI_TELEMETRY` entirely, so the old gate silently became a permanent "enabled" on 1.7 hosts — users who had opted out would be identified again with no notice. A package-owned switch preserves the privacy intent without depending on a removed setting: `NAN_NO_ATTRIBUTION` disables the header, and the legacy `enableInstallTelemetry === false` is still honored on pi 1.4–1.6 hosts (inside our peer range). |
| D-54-03 | `options.size` is validated against NaN's documented envelope and rejected locally when unusable. | Pass any string through and let NaN answer 400. | The image endpoints share a 100 req/month quota; a local rejection costs no request and names the rule (`WIDTHxHEIGHT`, sides divisible by 16, 256–1536). pi's neutral example values (`1K`, `2K`, `4K`) are not NaN values, so passing them through would burn a quota unit on a guaranteed 400. |
| D-54-04 | `options.aspectRatio` maps to a fixed table of exact NaN canvases. | Generic solver for arbitrary ratios; ignore `aspectRatio`. | NaN has no `aspect_ratio` parameter, so any support is our derivation. A fixed table (1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3) is exact, documented and testable; a solver would invent pixel grids for ratios nobody asked for, and ignoring the field silently is the bug we are fixing. |
| D-54-05 | Precedence: `options.size` > `options.aspectRatio` > `metadata.size`. | `metadata` first. | Canonical pi fields win over the extension-side escape hatch; `metadata` keeps working unchanged for callers that already use it. |
| D-54-06 | No `cache-anomaly` code change; pin the multi-`onResponse` behavior with a test instead. | Reset `cfRay` at the top of the callback; ignore the new hook shape. | Reading the wrapper showed it already assigns `cfRay` on every callback (a response without the header yields `null`), so the terminal response already owns the run — the change would have been dead code. The new test makes that guarantee explicit (`test/issue-35-cache-anomaly-capture.test.ts`, PP-54-03). |

## Path-protection records (`**/*.test.*` changes)

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/nan-images.test.ts | P1 | 2026-11-28 | execute-phase | New RED block for pi 1.7 `ImagesOptions.size`/`aspectRatio`: canonical size reaches both endpoints, the aspect table resolves exactly, precedence (size > aspectRatio > metadata.size) is pinned, `auto` passes through, and unusable values fail locally without spending a quota request. Additive only — no existing assertion touched.
justification | test/attribution.test.ts | P2 | 2026-11-28 | execute-phase | Pins the replacement opt-out (`NAN_NO_ATTRIBUTION`) and the legacy pi <= 1.6 `enableInstallTelemetry: false` path, plus the pi 1.7 settings shape (key absent) staying enabled. Additive only.
justification | test/issue-35-cache-anomaly-capture.test.ts | P3 | 2026-11-28 | execute-phase | Adds the multi-`onResponse` case pi 1.7 introduces: a failed attempt's `cf-ray` must not label the successful response. Additive only.
justification | test/pi-ai-1-7-0-contract.test.ts | P4 | 2026-11-28 | execute-phase | New contract corpus pinning the two upstream 1.7 behaviors this package relies on: `onResponse` fires for each attempt (429 included) and a legacy plain-string thinking signature still replays under the same field. No pre-existing assertion touched.
```
