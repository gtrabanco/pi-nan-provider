# External verify — issue #99 (seven new NaN chat models)

- base: c2b4b3001a799451b550881877d1d214fb992207 (`origin/main` @ 1.9.3)
- head: f7b07655435ebcffb4535eec943d984f1bc8f83d (branch `feat/99-seven-new-models`, PR #100)
- verifier run: 2026-12-11 (UTC), strictly read-only against the live tree

```
EXTERNAL VERIFY — base: c2b4b30 · head: f7b0765
Blockers: 0
Advisories: 4
  1. scripts/manual-overrides.ts:339 (glm5.4 + sol/astra thinkingLevelMap) — `minimal` is declared
     selectable (pi-ai always lists `minimal` when reasoning is on) but has no map entry, so a
     `minimal` request reaches the wire verbatim while the card says the gateway applies it as
     `low`; the new entries document the applied-value rule only for off/xhigh/max. Verified by own
     wire probes (glm5.4/haiku/terra @minimal → "minimal" on the wire). Base-stable: the identical
     gap exists on mimo-v2.6-flash, glm5.3, deepseek-v4-flash and qwen3.8-flash (base-side probes
     echo `minimal` too), so it is not change-caused. Both READMEs actually document the `minimal`
     → `low` application, which is where a reader meets the fact today.
  2. test/issue-99-seven-new-models.test.ts:406 (frozen FROZEN table) — qwen4-max maxTokens pin is
     131,000 while the generated catalog carries 131,072 (MANUAL_OVERRIDES note: "131K rounds to
     131,072"). Assertion is `toBe(131_000)` and would fail if the entry were ever regenerated to
     the note's own figure. Frozen values reproduce green today (base-vs-head differential of the
     14 provider-consumed fields ran clean), so this is a latent-test advisory, not a defect.
  3. PE-001/O2 live re-verification impossible today — `GET https://api.nan.builders/v1/models`
     answered HTTP 401 token-free on 2026-12-11 (verify run), so the endpoint-agreement claim
     rests on the frozen snapshot + the docs cards (independently re-fetched and matching all 56
     cells: limits, ladders, aliases, tools, structured output, rates, cacheWrite, long-prompt).
     The O2 check is therefore internal-consistency only.
  4. Receipt O14 wall disclosed as load-bound (13.9 s recorded; 19.6 s in the verify window at
     host load) — consistent with the #91 receipt's standing disclosure; the 5 s budget remains
     unmeetable on this host, not change-caused.
Sibling sweep: clean — zero surviving old-truth mentions (`toHaveLength(14)` gone from the tracked
  suite; both READMEs' ladder note updated to the map-entry wording; AGENTS.md carries no stale
  count; the #59 body holds all seven ids).
Completeness: S1–S13 all resolved (S6 via recorded decision D-99-05; S9/S10/S11 via the owner's
  bundle A, recorded in D-99-01/03/02) — no open ids.
Spot check: bun test ./test/issue-58-mid-convo-system.test.ts → 21 pass / 0 fail (receipt O9 said
  21 pass / 0 fail) → match
Verdict: VERIFIED
```

Probes beyond the shipped suite (writer-independence, all removed after the run): own wire tests
through the real provider + sanitizer for `minimal`/`medium`/`high`/`max`/`xhigh` forwards and the
full `off…max` ladder on five of the seven; scratch `git archive c2b4b30` differential of all
provider-consumed catalog fields for the 14 pre-existing ids (byte-identical); `bun run
generate-models` determinism (two runs differ only in the `fetchedAt` line); NaN docs page
re-fetched 2026-12-11 and every documented cell cross-checked. Read-only limits held: the only
live-tree mutation was the verification's own artifact regeneration loop (`bun run generate-models`
twice, catalog header timestamp), restored via `git checkout` after each; no commit, push, branch
or forge write; issue reads (`gh issue view 59/99`, `gh pr list`) were read-only.
