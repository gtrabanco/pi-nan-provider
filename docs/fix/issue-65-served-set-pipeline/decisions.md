# Decisions — issue #65

Decision log for this unit, plus the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes. The frozen decisions live in
`SPEC.md`; this file records the ones taken while applying the issue and the
records for every protected file this unit touches.

## Decision log

`justification | path | phase | date | owner | reason`

justification | test/issue-65-served-set-pipeline.test.ts | P1 | 2026-12-08 | execute-phase | new acceptance suite for issue #65 (RED corpus written before implementation; the pre-change chain is kept inside it as the reference implementation for C1)
justification | src/provider-factory.ts | P2 | 2026-12-08 | execute-phase | the read wrapper is the file the issue scopes (`withStaleCatalogOverlay`)
justification | src/fetch-models.ts | P2 | 2026-12-08 | execute-phase | live-capability composition is the issue's second scoped file; the catalog-built marker and the caps generation live next to `applyLiveCapabilities`

## Path protection records

`test/issue-65-served-set-pipeline.test.ts` is a new protected path
(`**/*.test.*`), authored RED-first before any implementation.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-65-served-set-pipeline.test.ts | P1 | 2026-12-08 | execute-phase | The unit's acceptance suite: S9 (equivalence with the pre-change chain), S10 (identity of an untouched served set), S5/S3 (one resolution per read), S7/S8 (precedence, strip last) and S11 (mid-session flips) are frozen here. It was written before the implementation and failed on the unmodified tree, which is the RED receipt.
approval | test/issue-65-served-set-pipeline.test.ts | P1 | 2026-12-08 | human-owner | Owner instruction S1 ("Apply to this repository: issue #65") authorizes applying the issue, which mandates its acceptance suite.
```

---

## D-65-01 — Identity fast path is real because pi-ai hands back a stable array

`createProvider` in pi-ai 1.8.0 keeps `let chatModels = chatModelsOf(allModels)`
and exposes `getModels: () => chatModels`, so the provider's read returns the
**same array object** until the next publish (PE-002). Returning the input array
when the pass changed nothing is therefore observable from outside and is what
makes S6/C2 a real criterion rather than a byte-count proxy.

Rejected: returning a fresh array that happens to be equal. It would satisfy
"no rebuild" but not "the exact base object", and it would not be provable.

## D-65-02 — "Already correct" is proven with a generation-tagged marker, not a field comparison

The overlay rebuilt every catalogued entry on every read, so identity was
impossible without deciding whether the rebuild is a no-op. Two ways to decide:

- **compare a declared field list** (id, reasoning, input, cost, contextWindow,
  maxTokens, compat, thinkingLevelMap) — rejected: it drifts. The day `toModel`
  grows a field, a stale store entry keeps the stale value of that field and
  nothing fails. That is a silent correctness bug bought with a micro-optimisation.
- **mark the objects our own builder produced** — chosen. `toModel` (and
  `withLiveCaps` on top of it) tag the object in a module `WeakMap` with the
  current live-caps generation; `applyOverlay` returns a marked entry untouched
  only when the generation still matches. A persisted/restored entry is a plain
  object, never marked, so it always takes the overlay — the #19 behaviour is
  unchanged for exactly the case that needs it.

The generation counter is what makes the marker honest across a live-caps
change: `setLiveCapabilities`/`resetLiveCapabilities` bump it, invalidating every
previously built entry, so the next read re-applies the endpoint's numbers
(PE-006, C5). Without the counter a marked entry built under old caps would keep
them forever.

Cost when the marker is missing (a builder someone adds later without tagging):
the entry is overlaid again — slower, never wrong. That failure direction is the
one to prefer.

## D-65-03 — Dependency injection exists only so "once per read" is measurable

The composer takes `{ attributionEnabled, resolveMidConvoSetting }` defaulting to
the real functions. It is not a configuration surface (no env var, no pi option,
no `models.json` key): it is the seam that lets C3 count resolutions instead of
reading `process.env` inside a test. `src/index.ts` still installs the single
real gate.

## D-65-04 — The image baseline array is reused instead of built twice

The provider built `baselineImageModels(source)` twice — once for `models`, once
for the overlay map — so an image entry handed to a read was never the object
the overlay would return, and identity was unreachable for the two image models.
One array used by both call sites removes the duplication and the identity gap at
the same time (O7 pins the image entry identity).

## D-65-05 — No version bump in this unit

S15: the maintainer asked for no `package.json` bump ("next version will be the
current one"), superseding the issue's acceptance criterion 5 (S13). No
`CHANGELOG.md` version section and no README badge change follow from that; the
user-visible surface of this change is nil (an internal read-path restructure).

## D-65-06 — Uncatalogued live ids keep getting their caps at merge time, not at read time

`applyOverlay` only reaches `applyLiveCapabilities` for ids present in the
generated catalog. An uncatalogued live id therefore keeps whatever
`mergeLiveWithGenerated` gave it at publish. That is the pre-change behaviour and
this unit is a restructure only (S14: "this one only restructures the read
path"), so it is preserved — the equivalence test covers that entry kind
explicitly rather than "fixing" it in passing.
