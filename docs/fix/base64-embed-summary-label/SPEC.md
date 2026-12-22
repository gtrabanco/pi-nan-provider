# Issue #107-known-1 — the base64 embed summary stops calling a char count "dimensions"

Follow-up of https://github.com/gtrabanco/pi-nan-provider/issues/107 (its
"Known pre-existing issues" first row, folded as its own unit at the owner's
order, 2026-12-12). Baseline: the #107 branch head `96c3cd1` (PR #108, tree
carries the delegating `nanEmbed`), `package.json` 1.10.1. Computed risk tier
`standard` / `executable-content` (resolved pin
`@gtrabanco/agentic-workflow@5.1.0-canary.20261211.1`); branch
`fix/base64-embed-summary-label`.

## Objective

`nanEmbed`'s summary reads `Embedded N item(s), X dimensions, …` where `X` is
`json.data[0].embedding.length`. With `encoding_format: "base64"` that value
is a base64 STRING, so `X` is the blob's character count masquerading as a
dimension count (e.g. `20 dimensions` for a 20-char base64 string). The
summary must stop labelling that count as dimensions.

## Why

The count is a lie under every possible wire shape, and the unit that shipped
`nanEmbedRaw` deliberately preserved it (S3–S6 froze "no behaviour change for
tools"), recording the defect as known-1. Now that the raw primitive exists,
the summary is presentation only and the mislabel has no compensating value.
The fix is the honest label: name the payload and its size, and never claim a
dimension count the code does not know.

## User outcome

```
>>> nan_embed {input: "solo", encoding_format: "base64"}
Embedded 1 item(s), base64 payload (20 chars), 1 input tokens. Use a dedicated tool…
```

instead of `Embedded 1 item(s), 20 dimensions, …`. The float path's summary
literal is byte-identical (`3 dimensions` stays `3 dimensions`), pinned by the
existing tests.

## Acceptance criteria

| id  | Criterion                                                                                                                                                                                              | Check                                                                                                                                                                                                                           |
| :-- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | With `encoding_format: "base64"`, the summary names the payload — `base64 payload (N chars)` — and NEVER prints the blob's character count as `N dimensions`; an empty base64 string reports `0 chars` | the new `base64 payloads are labelled as a payload, not as dimensions` group exits 0 (exact literal for a 20-char fixture + the `0 chars` case)                                                                                 |
| C2  | The float-mode summary is byte-identical: `Embedded 2 item(s), 3 dimensions, 42 input tokens…` and the 4096 case keep their pinned literals                                                            | the two pre-existing embed-tool tests stay untouched and green                                                                                                                                                                  |
| C3  | The wire is untouched: `nanEmbedRaw` still returns the payload as parsed and `nanEmbed` still sends exactly one call with the same body                                                                | the raw and batch groups of the #107 corpus stay green; the differential (below) is byte-identical on every non-base64-summary behaviour                                                                                        |
| C4  | `nanEmbedRaw`'s runtime stays unchanged — no decoding, no base64 sniffing, no new measurement claim (PE-012 stays an honest `unknown`)                                                                 | `git diff` touches only the summary composition inside `nanEmbed`                                                                                                                                                               |
| C5  | Sibling surfaces stop asserting the old shape: the tool description (`src/nan-tool-defs.ts`), both README tool rows, and the AGENTS.md #107 bullet describe the base64 label or record the fix         | `rg -c "base64 payload size" README.md README.es.md` matches both; `rg -n "base64 payload \\(N chars\\)" AGENTS.md` prints 1                                                                                                    |
| C6  | The previous media suites stay untouched and green; the release bookkeeping moves to the next PATCH (1.10.2) with its CHANGELOG entry and README badges                                                | `bun test test/issue-85-native-media-tools.test.ts test/issue-88-media-tool-read-controls.test.ts` exits 0; the two files are absent from `git diff`; `bun -e 'console.log(require("./package.json").version)'` prints `1.10.2` |

## Impact

- `src/nan-tools.ts` — the summary composition inside `nanEmbed` only.
- `src/nan-tool-defs.ts` — the `nan_embed` description's summary sentence.
- `test/issue-107-raw-media-api.test.ts` — one new describe block (2 cases);
  `test/decisions.md` — the new-corpus justification row.
- `README.md` / `README.es.md` (tool rows + badge), `CHANGELOG.md` (1.10.2),
  `package.json` (1.10.2), `AGENTS.md` (the #107 bullet records the fix),
  `docs/fix/base64-embed-summary-label/` (this unit).

No wire body, no error string, no `NAN_*` variable and no float-mode literal
moves.

## Non-goals

- **Decoding base64 to count floats** — PE-012 (`unknown`) still holds: the
  live gateway's base64 payload shape was never measured, and a decoded count
  would be invented data. The NaN docs report (feedback
  `fb_01m9mbkt2m61bb7w2j92m2fzhj`, 2026-12-12) may settle the shape; that
  answer would only add a measured note later.
- **Changing `nanRerank`'s line format** — no known, no finding.
- **Renumbering float mode** — `N dimensions` is correct there and pinned.

## Future cost

One less lie in a summary line; no new surface, no new type, no wire change.
If the NaN schema report later measures the base64 payload, a measured note
can replace the neutral label — one sentence, not a restructure.

## Applicable tests

- `test/issue-107-raw-media-api.test.ts` — the new base64-label group plus the
  #107 corpus that pins everything this unit must not move.
- `test/issue-85-native-media-tools.test.ts`,
  `test/issue-88-media-tool-read-controls.test.ts` — untouched, must stay
  green.

## Known pre-existing issues

- The **base64 payload shape is unmeasured** against the live gateway
  (PE-012 of the parent unit): the summary names the payload and its size
  instead of a dimension count, but whether the gateway returns strings or
  floats for `encoding_format: "base64"` is still unknown. The NaN docs
  report (`fb_01m9mbkt2m61bb7w2j92m2fzhj`, 2026-12-12) may settle it; the
  label here is correct under every answer.
- The published `/embeddings` **response** schema still types `embedding`
  as an array only while the request schema documents `base64` — upstream
  (NaN) documentation gap, reported 2026-12-12; not fixable in this package.

## Tasks

- **P1** — path-protection record + RED corpus: the new describe block in
  `test/issue-107-raw-media-api.test.ts` (2 cases), the justification row in
  `test/decisions.md`, the unit's `decisions.md`
  (validator: the two new cases RED on the pre-fix tree, 18 existing tests
  still pass)
- **P2** — the label fix inside `nanEmbed` (validator: the whole #107 suite
  green, 20/20)
- **P3** — sibling sweep: `src/nan-tool-defs.ts` description, `README.md` /
  `README.es.md` tool rows, AGENTS.md #107 bullet, CHANGELOG 1.10.2,
  `package.json` 1.10.2, README badges (validator: C5/C6 rg checks + heading
  parity diff)
- **P4** — full gates (validator: `bun test` 0 fail, `bun run typecheck`
  exit 0)

## Evidence

| date       | work                                    | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | checks |
| :--------- | :-------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----- |
| 2026-12-12 | P1 — RED corpus + records               | The new group written; path-protection record added to `docs/fix/base64-embed-summary-label/decisions.md` and the justification row to `test/decisions.md`. On the pre-fix tree: **18 pass / 2 fail / 53 expect** — the two new cases fail exactly on the old text (`20 dimensions` present, `base64 payload` absent), every pre-existing assertion green                                                                                                                                   | ok     |
| 2026-12-12 | P2 — the fix                            | `src/nan-tools.ts`: the summary segment is composed per payload type (`base64 payload (N chars)` vs `N dimensions`). Whole #107 suite: **20 pass / 0 fail / 54 expect**; #85+#88: 66 pass / 0 fail                                                                                                                                                                                                                                                                                          | ok     |
| 2026-12-12 | P3 — sibling sweep                      | `src/nan-tool-defs.ts:134` description now says "dimensions (or the base64 payload size in chars)"; `README.md:209` and `README.es.md:209` rows say "dims or base64 payload size"; AGENTS.md #107 bullet records the fix and the follow-up unit; CHANGELOG `## [1.10.2]` Fixed entry; `package.json` + both badges at 1.10.2; heading parity diff exit 0. No other surface asserts the old shape (surviving "dimensions" mentions describe float mode or the model, not the base64 summary) | ok     |
| 2026-12-12 | P4 — gates                              | `bun test` → **1040 pass / 0 fail / 6500 expect / 73 files** (5.49–5.91 s at host load 5.8–7.7 — three consecutive runs recorded; the shared host was loaded by unrelated sessions, and the suite grew by 2 tests since the 5 s budget's last measurement, PE-001's overrun already recorded at 8.61 s on an idle-ish host); `bun run typecheck` → exit 0; `git diff` lists neither prior media suite; version prints 1.10.2                                                                | ok     |
| 2026-12-12 | Differential — float path byte-identity | The float summary literal, the base64 request body and every transport behaviour are pinned by the untouched pre-existing tests inside the same suite that now also pins the new label; a separate scratch differential was not needed because the only changed behaviour IS the new group's subject (C2 pins the unchanged side)                                                                                                                                                           | ok     |

## Progress log

2026-12-12 — owner order "Arregla el known 1" → unit cut, corpus RED (2 fail
on the old text), fix landed, siblings swept, gates green.

## Next

Owner review. The NaN schema report (`fb_01m9mbkt2m61bb7w2j92m2fzhj`) may
later add the measured base64 shape note; not this unit's dependency.

## References

- Follow-up of: https://github.com/gtrabanco/pi-nan-provider/issues/107
- NaN schema report (the response-schema half of the same known set):
  feedback `fb_01m9mbkt2m61bb7w2j92m2fzhj`, sent 2026-12-12 via
  `POST /v1/feedback`.
- Applied workflow: `skills/aw-local-apply/SKILL.md` (train 5.0.1), portable
  projection; resolved CLI pin
  `@gtrabanco/agentic-workflow@5.1.0-canary.20261211.1`.
