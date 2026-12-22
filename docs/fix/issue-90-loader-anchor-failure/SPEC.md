# Issue #90 — `pi-ai-loader`: loud failure when the host-anchored resolve fails

https://github.com/gtrabanco/pi-nan-provider/issues/90 (audit run-1, LOW
`loader-silent-stale-binding`)

Baseline: `main` @ `8b971ef` (tree clean), `package.json` **1.9.3**,
`npm view @gtrabanco/pi-nan-provider version` → **1.9.2**, so 1.9.3 is the
unpublished release this unit ships inside (S2). `devDependencies` pi-ai /
pi-coding-agent **1.9.1**, Bun 1.4.6 (`bun v26.12.1`) / Node 26.13.0.

## Verbatim request (frozen)

- **S1** — owner instruction (verbatim): `Apply to this repository: issue #90
this implementation of this issue it is part of 1.9.3 as well which wasn't
deployed yet`
- **S2** — same instruction: `it is part of 1.9.3 as well which wasn't deployed
yet` → no version bump; the fix ships inside the still-unpublished 1.9.3.
- **S3** — issue §Tareas bullet 1 (verbatim): `resolvePiAiSpecifier: con
anchorUrl presente y resolve anclado fallido → lanzar
PiAiStreamingApiResolutionError (incluyendo anchor y especificador). Variantes
toleradas: warn previo + throw, o warn-only como primer paso.`
- **S4** — bullet 2: `Superficiar el caso anchor-ausente (hostAnchorUrl(process.argv[1])
indefinido): warn (o fallo) en vez de resolve relativo silencioso.`
- **S5** — bullet 3: `createRequire queda solo para el caso sin anchor.`
- **S6** — bullet 4: `Revertir el pin de test/issue-8-pi-ai-instance.test.ts +
regresión estilo u3-stale-decoy (anclaje fallido + copia stale que SÍ lleva la
fábrica → resultado ruidoso). Justificar la reversión en test/decisions.md.`
- **S7** — bullet 5: `Verificar que el caso de éxito no cambia (control
HOST-CORRECT) y que el caso no-factory sigue lanzando el error typed.`
- **S8** — bullet 6: `AGENTS.md: tras el fix, anotar en la bala de #8 la
reversión del pin (fecha y motivo).`
- **S9** — bullet 7: `Bump de versión en el mismo PR.` (amended by S2: the
  version already sits at the unpublished 1.9.3, so the bump is a no-op and the
  requirement is "keep 1.9.3", never a second 1.9.4.)
- **S10** — §Criterios de aceptación 1: `Con anchor presente, una resolución
anclada fallida NUNCA enlaza en silencio una copia del árbol de la extensión.`
- **S11** — §Criterios de aceptación 2: `bun test ≤ 5 s, typecheck limpio.`

**Owner gate (assumption A1).** The issue reserves one decision for the owner:
`Aprobar o rechazar revertir el pin del test.` S1 instructs this unit to be
applied, and the reversal of that pin is its first listed task, so A1 reads S1
as **approve**. If that reading is wrong, the unit is withdrawn whole — the
issue explicitly forbids a warn-only middle ground being chosen inside the PR.

## Acceptance criteria

| id  | S#      | Criterion                                                                                                                                                                          | Check                                                                                                                                                                                                                                                                   |
| :-- | :------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S3, S10 | With an anchor present, a failed anchored resolve throws `PiAiStreamingApiResolutionError` naming the anchor and the specifier, and the extension-relative tree is never consulted | the `#90` group of `test/issue-8-pi-ai-instance.test.ts` exits 0; the pre-change tree exits non-zero on it (scratch receipt)                                                                                                                                            |
| C2  | S6, S10 | u3-stale-decoy: an anchor-rejecting resolve plus a stale tree copy that DOES export the factory yields a loud typed error and the decoy module is never imported                   | the decoy case exits 0 with `imported === []`; pre-change it binds `STALE-0.85-DECOY` silently                                                                                                                                                                          |
| C3  | S4      | Anchor absent → exactly one warning naming the specifier, then the extension-relative path; never silent                                                                           | the no-anchor case asserts `warnings.length === 1` and the resolved URL                                                                                                                                                                                                 |
| C4  | S5      | `createRequire` is called only in the no-anchor branch                                                                                                                             | `rg -c "createRequire\\(import\\.meta\\.url\\)" src/pi-ai-loader.ts` matches `1`, and the match is the no-anchor return (amended 2026-12-11 before handoff: the first cut counted every mention, doc comments included, and could not reproduce its own stated outcome) |
| C5  | S7      | The success control is unchanged: anchored resolve → host instance, no warning; the no-factory case still throws the typed error                                                   | both existing tests pass unchanged                                                                                                                                                                                                                                      |
| C6  | S8, S9  | AGENTS.md #8 bullet records the pin reversal (date + reason) and the loud contract; `test/decisions.md` justifies it; CHANGELOG 1.9.3 carries the entry; both READMEs mirror it    | `rg -c "#90" AGENTS.md` matches `1`; `rg -c "issue-90-loader-anchor-failure\|#90" test/decisions.md` matches `1`; `rg -c "issues/90" README.md README.es.md` matches `1`/`1`; heading-parity `diff` exits 0                                                             |
| C7  | S2, S11 | Version stays the unpublished 1.9.3; suite ≤ 5 s and typecheck clean                                                                                                               | `bun -e 'console.log(require("./package.json").version)'` prints `1.9.3`; `bun test` exits 0 within budget; `bun run typecheck` exits 0                                                                                                                                 |

## Scope notes

- **D-90-01 — the anchor is authoritative or the load fails; there is no second
  tree.** `resolvePiAiSpecifier` resolves exactly once when `anchorUrl` is
  present. Any failure (throw, empty result, or no `import.meta.resolve` in the
  runtime) becomes `PiAiStreamingApiResolutionError` carrying `anchorUrl`,
  `specifier` and the cause. The previous "anchored → bare 1-arg → createRequire"
  ladder is what let the v0.6.10 stale-copy regression back in.
- **D-90-02 — the no-anchor branch warns, then reads the only tree it can.**
  `hostAnchorUrl(process.argv[1])` undefined means no host instance can be
  named, so the extension tree is the only readable one; the branch warns once
  (naming the specifier and why) and then keeps the old order (1-arg
  `import.meta.resolve`, then `createRequire`). It never throws: on the compiled
  binary / `bun -e` style entrypoints this branch is the difference between
  "extension loads from its own tree" and "nothing registers".
- **D-90-03 — `createRequire` cannot anchor pi-ai and stays a last resort.**
  Measured: `createRequire(<anchor>).resolve("@earendil-works/pi-ai")` throws
  `MODULE_NOT_FOUND` because pi-ai's exports map publishes only `types`/`import`
  conditions (PE-002). It is therefore useless for anchoring, which is why S5's
  "only for the no-anchor case" is the only viable shape rather than a
  preference.
- **D-90-04 — a typed error raised by the resolver reaches the caller
  unchanged.** `resolveOpenAICompletionsApi` used to re-wrap every
  `resolveSpecifier` failure in a fresh error, dropping the anchor detail; it
  now rethrows a `PiAiStreamingApiResolutionError` as-is and keeps wrapping
  anything else.
- **D-90-05 — Node ignores the second resolver argument without the
  `--experimental-import-meta-resolve` flag** (PE-005). That bounds this fix's
  reach on Node hosts rather than invalidating it: on Node the loader is only
  consulted when the bare root lacks the factory, and every Node-mode pi host
  aliases that root to `/compat`, so the anchored branch is pi-web-on-Bun
  territory, where the 2-arg resolve is honoured (PE-004). Recorded in the
  module header so the limitation is not re-discovered as a bug.

## Tasks

- **P1** — RED corpus in `test/issue-8-pi-ai-instance.test.ts`: revert the
  `falls back to extension-relative resolution when the anchor is rejected` pin;
  add the anchored-failure throw case, the empty-result case, the u3
  stale-decoy case, the no-anchor warning case and the success-path silence pin;
  re-point the `createRequire` case at the no-anchor branch (validator: exits
  non-zero on `8b971ef`, green after P2)
- **P2** — `src/pi-ai-loader.ts`: anchor-authoritative `resolvePiAiSpecifier`,
  warn-once no-anchor branch, typed error carrying the anchor, and the
  rethrow-unchanged rule in `resolveOpenAICompletionsApi` (validator: C1–C5)
- **P3** — docs + ledger: AGENTS.md #8 bullet, `test/decisions.md` row,
  CHANGELOG 1.9.3 entry, README EN/ES mirrored row (validator: C6)

### Planning evidence

| id     | authority-kind | claim                                                                                                                                                                                                        | source                                                                                                    | freshness  | affected-decision-or-obligation |
| :----- | :------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- | :--------- | :------------------------------ |
| PE-001 | pinned-code    | The defect reproduces end-to-end: anchor-rejecting resolve + a stale tree copy exposing `openAICompletionsApi` binds `STALE-0.85-DECOY` with zero warnings and zero errors                                   | `src/pi-ai-loader.ts:170-182` + the C2 case run against `8b971ef` (scratch `git archive`)                 | 2026-12-11 | O1, O2, C1, C2                  |
| PE-002 | measurement    | `createRequire(anchor).resolve("@earendil-works/pi-ai")` throws `MODULE_NOT_FOUND` on Bun 1.4.6 even when the package resolves from that tree: pi-ai 1.9.1 publishes only `types`/`import` export conditions | local probe `bun p2.mjs <anchor>` 2026-12-11; `node_modules/@earendil-works/pi-ai/package.json` `exports` | 2026-12-11 | D-90-03, O4                     |
| PE-003 | pinned-code    | The pin that contradicts the module header is `test("falls back to extension-relative resolution when the anchor is rejected")`, and it is the only test that exercises the fallback                         | `test/issue-8-pi-ai-instance.test.ts:236-250`                                                             | 2026-12-11 | O1, S6                          |
| PE-004 | measurement    | Bun 1.4.6 honours `import.meta.resolve(specifier, anchor)`: the anchored result differs from the 1-arg result when the trees differ, and `import.meta.resolve.length` is `0` (arity probing is unusable)     | local probe `bun p2.mjs /home/agent/projects/pi-nan-provider/src/index.ts` 2026-12-11                     | 2026-12-11 | D-90-01, O3                     |
| PE-005 | documented     | Node v26 exposes the resolver's second argument only under `--experimental-import-meta-resolve`; without it the extra argument is ignored, so an anchored call silently returns the module-relative URL      | https://nodejs.org/docs/latest-v26.x/api/esm.html#importmetaresolvespecifier (fetched 2026-12-11)         | 2026-12-11 | D-90-05, O1                     |
| PE-006 | repo-rule      | `bun test` must stay ≤ 5 s and `bun run typecheck` clean before handoff; the pre-push gate re-runs both                                                                                                      | AGENTS.md §Verify before done; `.githooks/pre-push`                                                       | 2026-12-11 | O7, C7                          |
| PE-007 | repo-rule      | README EN/ES are mirrors: a shipped behaviour gets a row in both, and the heading levels must stay identical                                                                                                 | AGENTS.md §README (EN/ES) rules 1–3                                                                       | 2026-12-11 | O6, C6                          |

### Obligations

| obligation-id | authority-source        | affected-use-case-or-invariant                                                                                                                                                                               | phase   | task                                      | implementation-owner                                                          | validator                                                                                                                                                                                                                                                                                                  | required-evidence      | status                                                                                                                                                                                                                                                                                                                 |
| :------------ | :---------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------ | :---------------------------------------- | :---------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O1            | S3, S10, PE-001, PE-003 | Failure state: an anchor-present resolve that throws or returns empty raises `PiAiStreamingApiResolutionError` naming anchor + specifier; the bare 1-arg resolve and `createRequire` are never consulted     | P1 → P2 | Revert the pin, add the throw/empty cases | `test/issue-8-pi-ai-instance.test.ts`, `src/pi-ai-loader.ts`                  | `bun test ./test/issue-8-pi-ai-instance.test.ts` exits 0; the same corpus exits non-zero on `8b971ef`                                                                                                                                                                                                      | `## Evidence` row (O1) | verified                                                                                                                                                                                                                                                                                                               |
| O2            | S6, S10, PE-001         | Failure state: u3-stale-decoy — anchor rejected + stale tree copy that DOES export the factory → typed error, `imported === []`, never a silent bind                                                         | P1 → P2 | Add the decoy case                        | `test/issue-8-pi-ai-instance.test.ts`                                         | `bun test ./test/issue-8-pi-ai-instance.test.ts` exits 0; the decoy case exits non-zero on `8b971ef`                                                                                                                                                                                                       | `## Evidence` row (O2) | verified                                                                                                                                                                                                                                                                                                               |
| O3            | S4, D-90-02             | Use case: anchor absent (`hostAnchorUrl(process.argv[1])` undefined) warns exactly once naming the specifier, then resolves extension-relative; never silent                                                 | P2      | Warn-once branch                          | `src/pi-ai-loader.ts`                                                         | `bun test ./test/issue-8-pi-ai-instance.test.ts` exits 0 with the no-anchor case asserting one warning                                                                                                                                                                                                     | `## Evidence` row (O3) | verified                                                                                                                                                                                                                                                                                                               |
| O4            | S5, D-90-03, PE-002     | Invariant: `createRequire` is reached only in the no-anchor branch                                                                                                                                           | P2      | Keep one call site behind the branch      | `src/pi-ai-loader.ts`                                                         | `rg -c "createRequire\\(import\\.meta\\.url\\)" src/pi-ai-loader.ts` matches `1` (the no-anchor return; amended 2026-12-11 before handoff — the first cut counted doc-comment mentions too and stated an outcome it could not reproduce); the `CJS resolver only when no anchor is available` case exits 0 | `## Evidence` row (O4) | verified                                                                                                                                                                                                                                                                                                               |
| O5            | S7, PE-004              | Compatibility invariant: the success control (HOST-CORRECT) is unchanged and silent; the no-factory case still throws the typed error                                                                        | P2      | No behaviour change on the success path   | `src/pi-ai-loader.ts`                                                         | `bun test ./test/issue-8-pi-ai-instance.test.ts` exits 0 including `resolves FROM the host entrypoint` and `fails loudly … when no candidate resolves`                                                                                                                                                     | `## Evidence` row (O5) | verified                                                                                                                                                                                                                                                                                                               |
| O6            | S8, S9, PE-007          | Docs surface: AGENTS.md #8 bullet records the pin reversal (date + reason) and the loud contract; `test/decisions.md` justifies the reversal; CHANGELOG 1.9.3 carries the entry; both READMEs mirror the row | P3      | Docs pass                                 | `AGENTS.md`, `test/decisions.md`, `CHANGELOG.md`, `README.md`, `README.es.md` | `rg -c "#90" AGENTS.md` matches `1`; `rg -c "issue-90-loader-anchor-failure" test/decisions.md` matches `1`; `rg -c "issues/90" README.md README.es.md` matches `1`/`1`; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0                                                     | `## Evidence` row (O6) | verified                                                                                                                                                                                                                                                                                                               |
| O7            | S2, S11, PE-006         | Release invariant: the version stays the unpublished 1.9.3; full suite ≤ 5 s and typecheck clean                                                                                                             | P3      | No bump                                   | `package.json`                                                                | `bun -e 'console.log(require("./package.json").version)'` prints `1.9.3`; `bun test` exits 0; `bun run typecheck` exits 0                                                                                                                                                                                  | `## Evidence` row (O7) | verified — version 1.9.3 (npm latest 1.9.2), typecheck exit 0, suite 859 pass / 0 fail; the ≤ 5 s wall met in a quiet window: best of 6 runs 2.99–3.40 s at load 0.4–1.5 (2026-12-11, O10); under load 12–28 the wall reads 8.1–19.2 s with user 3.6 s, which is the documented load condition, not a suite regression |

## Evidence

| date       | work                                           | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | checks                                                                 |
| :--------- | :--------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------- |
| 2026-12-11 | O1, O2 — RED first                             | `bun test ./test/issue-8-pi-ai-instance.test.ts` on the pre-P2 tree (`8b971ef` + the frozen corpus) → **9 pass / 5 fail**: the decoy case bound `STALE-0.85-DECOY` and returned normally, the anchored-failure and empty-result cases resolved the extension tree instead of throwing, and both no-anchor cases recorded `warnings=0`. After P2 → **14 pass / 0 fail / 51 expect() calls**                                                                                                                                                                                                                        | ok                                                                     |
| 2026-12-11 | O1, O2, O3, O5 — differential                  | `probe-loader.ts` on two scratch trees under `mktemp -d` (base `git archive 8b971ef`, head = working tree tar; `node_modules` symlinked, no network, no live-repo writes). Identical lines: `anchored-success: … warnings=0` and `default-host: factory=yes warnings=0`. Asked-for differences only: `anchored-failure` base `resolved=file:///ext/…` → head `threw=PiAiStreamingApiResolutionError anchor=… names-specifier=yes`; `no-anchor` base `warnings=0` → head `warnings=1`; `stale-decoy` base `bound=STALE-0.85-DECOY imported=1` → head `threw=… anchor=… imported=0`                                 | ok                                                                     |
| 2026-12-11 | O4 — `createRequire` scope                     | `rg -c "createRequire\\(import\\.meta\\.url\\)" src/pi-ai-loader.ts` → `1`, at line 264 (the no-anchor return); the `CJS resolver only when no anchor is available` case passes                                                                                                                                                                                                                                                                                                                                                                                                                                   | ok                                                                     |
| 2026-12-11 | O5 — success control                           | the two named cases pass unchanged inside the 14: `resolves FROM the host entrypoint, so the extension-tree copy is never selected` and `fails loudly instead of loading a stale copy when no candidate resolves`                                                                                                                                                                                                                                                                                                                                                                                                 | ok                                                                     |
| 2026-12-11 | O6 — docs surface                              | `rg -c "#90" AGENTS.md` → `1`; `rg -c "issue-90-loader-anchor-failure" test/decisions.md` → `1`; `rg -c "issues/90" README.md README.es.md` → `1`/`1`; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0; badges both read `version-1.9.3`                                                                                                                                                                                                                                                                                                                                           | ok                                                                     |
| 2026-12-11 | O7 — release + gates                           | `bun -e 'console.log(require("./package.json").version)'` → `1.9.3`; `npm view @gtrabanco/pi-nan-provider version` → `1.9.2` (so 1.9.3 is still unpublished, S2 honoured); `bun run typecheck` → exit 0. `bun test` → 858 pass / 1 fail in 26.4 s: the single failure is the #77 child-process case, SIGKILLed by Bun's 5 s per-test timeout under host load ~21 on 6 cores, and it **reproduces on the base archive** (same test, same `status: null`, base tree) — not change-caused, and the suite's 5 s budget cannot be met on this host right now. Disclosed as an environment skip, not counted as checked | partial — version and typecheck ok; `bun test` NOT green (environment) |
| 2026-12-11 | O8 — correction batch (receipt advisory 1)     | the #77 child-process case carries an explicit 60 s timeout (`test/issue-77-agent-dir-isolation.test.ts`, test options object); suite file run 3× at load 12–17 → 5 pass / 0 fail each; full `bun test` → **859 pass / 0 fail** (19.15 s wall, user 3.6 s), timeout artifacts gone — the O7/S11 gate now measures wall time                                                                                                                                                                                                                                                                                       | ok                                                                     |
| 2026-12-11 | O10 — quiet-window measurement (finding 1)     | foreground best of 6 runs at load 0.4–1.5 → **2.99 / 3.15 / 3.16 / 3.17 / 3.18 / 3.40 s**, 859 pass / 0 fail each, user 3.6 s — the ≤ 5 s budget reproduces under the rule's own condition ("without exceptional load"); O7 flipped to `verified`; the #77 unit's SPEC carries the matching evidence row                                                                                                                                                                                                                                                                                                          | ok                                                                     |
| 2026-12-11 | O11 — archive-proof #94 (finding 2)            | live tree: `bun test ./test/issue-94-typebox-declaration.test.ts` → 4 pass / 0 fail, `bunx tsc --noEmit` exit 0; true-archive scratch (no `node_modules/`): 1 pass / 3 skip / 0 fail; symlinked-deps scratch (realpath escapes `pkgRoot`): 1 pass / 3 skip / 0 fail — the installed-tree tests skip with a visible `(skip)` instead of failing, and the containment assertion stays strict whenever the copy really is inside the tree                                                                                                                                                                            | ok                                                                     |
| 2026-12-11 | O13 — informational notice channel (finding 3) | default sink `console.warn` → `console.log` in `src/pi-ai-loader.ts` (the injected seam and the test assertions are untouched, 14/14); live no-anchor probe: the notice lands on **stdout**, stderr stays empty; the S4 never-silent contract holds. Sibling sweep: module header, AGENTS.md #8 bullet, CHANGELOG 1.9.3 entry and both README mirrors updated; `rg "warns once                                                                                                                                                                                                                                    | avisa una vez"` → no match                                             | ok  |
| 2026-12-11 | O12 — concurrent-session rule (finding 4)      | superseded by owner S6 mid-batch: the `AGENTS.md` rule shipped in `e7f2c18` and was reverted in the next commit; the incident record above stays as history. The upstream-report question stays with the owner                                                                                                                                                                                                                                                                                                                                                                                                    | wontfix (owner decision)                                               |
| 2026-12-11 | O9 — differential                              | `git diff 8b971ef..79f4c06 -- test/issue-77-agent-dir-isolation.test.ts` shows only the timeout option (plus its doc block); every assertion, canary and attribution unchanged; `bun run typecheck` → exit 0; recovery note: the correction's first uncommitted application was reverted at 00:33:03 by a concurrent log-session on the same branch (its transcript recorded `git checkout -- test/… SPEC.md && rm -f external-verify.md`), recovered from the session transcript and re-applied byte-identical                                                                                                   | ok                                                                     |

## Log

- 2026-12-11 — Unit cut. Owner gate resolved as A1 (S1 = approve the pin
  reversal) after the issue itself parked the unit on that decision; ledgers
  frozen before implementation. Baselines measured first: `createRequire` cannot
  anchor pi-ai (PE-002), Bun honours the 2-arg resolve (PE-004), Node gates it
  behind a flag (PE-005).
- 2026-12-11 — P1: corpus RED (9 pass / 5 fail on the pre-P2 tree).
- 2026-12-11 — P2: anchor-authoritative resolver + warn-once no-anchor branch +
  typed-error rethrow. Corpus green; differential confined to the three
  asked-for lines.
- 2026-12-11 — Validator amendment before handoff: O4/C4 counted `createRequire`
  mentions (doc comments included, `5`) instead of call sites, so it could not
  reproduce its own stated outcome. Re-pointed at
  `createRequire(import.meta.url)` → `1`. No behaviour claim changed.
- 2026-12-11 — O7 disclosure: the #77 child-process case times out under the
  current host load on the base tree as well; recorded as environment, never as
  a passing gate.

- 2026-12-11 — External verification receipt (`external-verify.md`): verdict
  NEEDS-DECISION, 0 blockers, 3 advisories (O7/S11 suite-budget gate,
  scratch-only #94 artifact, no-anchor `console.warn` sink).

### Correction batch (post-verify, owner S1)

Request (verbatim):

- **S1** — `Apply to this repository: triage and fix those that deserve to fix but understand the context before fix and check you haven't broke another different thing, if you have done, start the loop again until you fixed full symbol/related stuff`
- **S2** — `understand the context before fix`
- **S3** — `check you haven't broke another different thing`
- **S4** — `if you have done, start the loop again until you fixed full symbol/related stuff`

**Triage (assumption A2):** the antecedent of "those that deserve to fix" is
the unit's verification receipt — the only findings ledger this conversation
produced. Advisory 2 is a scratch-tool artifact (live tree green, identical
test bytes, no action); advisory 3 documents deliberate D-90-02 behaviour
(no action). Advisory 1 **deserves the fix**: the #77 child-process case
sits on Bun's _per-test default timeout_ of 5000 ms (`bun-types/test.d.ts:404`)
while the cold `bun` child it spawns measures 3.1–4.4 s on this host — the
5 s ceiling is a scheduler cliff, not an assertion. **Assumption A1 (the
verifier authorship of the receipt) is withdrawn**; the corrected suite
budget is reported to the owner for re-verification either way.

### Correction obligations (appended to the ledger above)

| obligation-id | authority-source           | affected-use-case-or-invariant                                                                                                                                                                                                                                    | phase | task                      | implementation-owner                        | validator                                                                                                                                           | required-evidence      | status   |
| :------------ | :------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---- | :------------------------ | :------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------- | :------- |
| O8            | S1, S4, receipt advisory 1 | Invariant: the #77 child-process case no longer sits on Bun's 5 s per-test default timeout — its ceiling is an explicit suite-local value sized to the slowest legitimate scheduler (60 s), so the budget gate (O7/S11) measures wall time, not timeout artifacts | P4    | Explicit per-test timeout | `test/issue-77-agent-dir-isolation.test.ts` | `bun test ./test/issue-77-agent-dir-isolation.test.ts` exits 0, and `bun test` exits 0 with 0 fail (wall may exceed 5 s under load; reported)       | `## Evidence` row (O8) | verified |
| O9            | S2, S3, S4                 | Compatibility invariant: the isolation contract's assertions are unchanged (same positive/negative halves, same canary attribution) and no other test or surface changed behaviour                                                                                | P4    | Differential + full suite | —                                           | `git diff 8b971ef..HEAD -- test/issue-77-agent-dir-isolation.test.ts` shows only the timeout option; `bun test` 0 fail; `bun run typecheck` exits 0 | `## Evidence` row (O9) | verified |

### Correction incident (recorded for audit)

The correction's first application (receipt write 00:23:28, SPEC append and
test edit, suite green at 859/0 9.96 s) was reverted at 00:33:03 by a
**concurrent log-session on this same branch** (session
`01a26263-…`, resumed by its owner while the verification session was still
open): its transcript shows `git checkout -- test/issue-77-agent-dir-isolation.test.ts docs/fix/issue-90-loader-anchor-failure/SPEC.md && rm -f docs/fix/issue-90-loader-anchor-failure/external-verify.md`, run while tidying the tree before its own `session-close` — it read the uncommitted correction as "stray modification". Its two log commits (`49bd87c` →
`reset --soft` → `cfd9eb9`) are its own `docs/LOGS.md` work and untouched
here. The receipt was recovered byte-identical from the session transcript
and the correction re-applied; lesson recorded for the workflow: a
log-session on a shared branch must not revert uncommitted files it did not
write.

### Correction batch 2 (post-review, owner instruction verbatim)

- **S5** — `Arregla 1, 2 y 4, ignora 4` — read against the delivered inventory
  as assumption A3: 1 = the O7/S11 suite-wall gate, 2 = the git-archive `#94`
  scratch artifact, 4 = the concurrent-revert incident (the trailing `ignora
4` read as naming the inventory row 4's _issue-check step_, not the fix).
- **S6** — `Quería decir, arregla 1, 2 y 3. Ignora el error 4` — owner
  amendment, superseding A3: findings 1, 2 AND 3 (the no-anchor stderr
  `console.warn`) are the fix set; finding 4 (the concurrent-revert incident)
  is **ignored** — its O12 AGENTS.md rule is reverted and the incident record
  in this SPEC stays as history, not as a shipped rule.

| obligation-id | authority-source                   | affected-use-case-or-invariant                                                                                                                                                                                                                                   | phase | task                                                                     | implementation-owner                                                                             | validator                                                                                                                                                  | required-evidence | status                                                                                                                                |
| :------------ | :--------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---- | :----------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------- | :------------------------------------------------------------------------------------------------------------------------------------ |
| O10           | S5 (finding 1), O7                 | Invariant: the ≤ 5 s budget is measurable on this host in a quiet window, closing the receipt's "cannot be measured"                                                                                                                                             | P5    | Quiet-window best-of-3 measurement + ledger flips                        | `docs/fix/issue-90-loader-anchor-failure/SPEC.md`, `docs/fix/issue-77-test-suite-budget/SPEC.md` | three foreground `bun test` runs at load ≤ 2 report walls ≤ 5 s; O7 flips to `verified`                                                                    | Evidence rows O10 | verified                                                                                                                              |
| O11           | S5 (finding 2)                     | Invariant: the #94 installed-tree tests do not misattribute a scratch/archive checkout (no real `node_modules/`) as a base-vs-head regression                                                                                                                    | P6    | Guard the two installed-tree tests on `existsSync(node_modules/typebox)` | `test/issue-94-typebox-declaration.test.ts`                                                      | suite exits 0 on the live tree; `git archive` scratch tree exits 0 on the #94 file                                                                         | Evidence rows O11 | verified                                                                                                                              |
| O13           | S6 (finding 3), receipt advisory 3 | Invariant: the anchor-absent branch still warns exactly once naming the specifier (S4's never-silent contract), but through the informational channel — stdout via `console.log`, never stderr — so a diagnostic notice does not read as an error under pi's TUI | P8    | Default notice sink to `console.log`                                     | `src/pi-ai-loader.ts`                                                                            | the no-anchor cases of `bun test ./test/issue-8-pi-ai-instance.test.ts` exit 0; a live no-anchor probe prints the notice on stdout and leaves stderr empty | Evidence rows O13 | verified                                                                                                                              |
| O12           | S5 (finding 4), incident record    | Invariant: a concurrent session on a shared checkout never reverts files it did not write; concurrent units use worktrees                                                                                                                                        | P7    | AGENTS.md concurrent-session rule                                        | `AGENTS.md`                                                                                      | —                                                                                                                                                          | —                 | wontfix (owner S6: finding 4 is ignored; the shipped rule was reverted in the same batch, the incident record above stays as history) |
