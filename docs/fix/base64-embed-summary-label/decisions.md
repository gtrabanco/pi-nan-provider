# Decisions — fix/base64-embed-summary-label

Decision log for this unit. The unit doc (`SPEC.md`) carries the frozen
intent; this file carries the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes, plus the decisions
behind post-freeze corrections.

## Decision log

| ID | Decision | Alternatives considered | Rationale |
|---|---|---|---|
| D-107-K1-01 | The base64 embed summary stops reporting the blob's character count as "dimensions": the summary names the payload form — `base64 payload (N chars)` — instead of decoding or guessing a dimension count. | Decode the base64 and count floats (rejected: PE-012 is an explicit `unknown` — the live gateway's base64 payload shape was never measured, so a decoded count would be invented data and could contradict the wire); drop the middle segment entirely for base64 (rejected: the summary stays more useful naming what the field is and its size); keep the old text and only document the quirk (rejected: the owner ordered the known fixed — a summary that says "dimensions" for a byte count stays a lie on every base64 call). | The known's defect is mislabelling, not the existence of a length; the honest label needs no measurement and keeps the float-mode literal byte-identical. |
| D-107-K1-02 | The fix is a separate PATCH unit stacked on `feat/107-raw-media-api` (the branch that introduced the delegating `nanEmbed`), not folded into PR #108. | Fold into PR #108 before merge (rejected: the #107 unit froze S3–S6 as "no behaviour change for tools" and its external-verify receipt pins the base64 summary's old text as deliberately preserved — a mid-flight change would invalidate the VERIFIED receipt and the unit's own differential); wait for the NaN schema report's answer first (rejected: the mislabel is a defect under any answer — case (a) strings, case (b) floats, case (c) 400 all change what the middle segment must say, and only the label fix removes the lie today). | Same-package precedent (#88 corrections on their own unit) and the repo's one-unit-one-PR discipline. |
| D-107-K1-03 | Scope is presentation-only: `nanEmbedRaw`'s returned payload, the wire body, the error strings, the float summary literal and every `NAN_*` variable are untouched; docs update only the surfaces that described the summary (`README.md`/`README.es.md` tool rows, `src/nan-tool-defs.ts` description, AGENTS.md/CHANGELOG as bookkeeping). | Also touch `nanRerank`'s line format (rejected: no known, no finding — untouched); renumber the `N dims` segment for float mode (rejected: it is correct today and pinned). | The unit's own boundary; the sibling sweep is part of P5. |

## Path protection records

`test/issue-107-raw-media-api.test.ts` is a protected path (`**/*.test.*`);
this unit EXTENDS the #107 corpus red-first with a new describe block, so the
checkpoint gate reads these records.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-107-raw-media-api.test.ts | P1 | 2026-12-12 | execute-phase | Known-1 fix unit (D-107-K1-01): a new `base64 payloads are labelled as a payload, not as dimensions` describe block is ADDED beside the existing tests — the base64 summary must name the payload (`base64 payload (N chars)`) and must never print the blob's character count as `N dimensions`; an empty base64 string reports 0 chars. No pre-existing assertion is touched, relaxed, deleted or skipped: the float summary literal, the 4096 case, both raw groups and the transport contract stay byte-identical.
```
