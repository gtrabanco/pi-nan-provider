# Decisions — env base URL on every NaN surface (2026-12-11)

Owner directive: `NAN_BASE_URL` (one validated value) applies to chat, models,
images, usage and the media tools alike; no version bump in this PR.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/env-base-url.test.ts | P1 | 2026-12-11 | execute-phase | New test created in this unit was RED first, then needed a type-only fix: UsageWindow requires `days` and the fetch stub needs the full typeof fetch shape; no assertion weakened
```
