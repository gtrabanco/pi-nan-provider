---
name: pi-sdk-reverify
description: >
  Re-verification procedure for every pi / pi-ai release this package pins: resolve
  the real release from npm, diff the consumed tarball surface, decide whether the
  mid-conversation probe trigger fires, check the extension API and compat keys, run
  the empirical gate, and propose adopt-now / adopt-later / not-applicable items with a
  written reason. Use before bumping `@earendil-works/pi-ai` or
  `@earendil-works/pi-coding-agent`, when a pi release lands, or when asking whether a
  new pi feature could replace one of this package's workarounds.
---

# pi SDK re-verification (one pass per release)

This package depends on two host packages and consumes a small, named slice of
each. Every release needs the same pass: the tarball diff says where to look,
the empirical gate says whether the tree still works, and the outcome is three
proposal lists with a reason each — not a silent "verified".

Two rules bound the page:

- **npm is the version authority, the web is the narrative.** A release number
  read from a changelog page, a chat message or a memory is a claim; the
  registry answer is the fact. A version that returns `E404` does not exist no
  matter who named it (issue #105's `1.10.1` case).
- **The gate decides, the diff explains.** A tarball diff that finds nothing is
  not proof the tree works; the only proof is installing the new pin and running
  `bun test` plus `bun run typecheck` with the tree untouched. A gate that needs
  a `src/` edit to pass is a finding, not a nuisance.

## When to use

- A pi or pi-ai release lands (the owner names one), or the pinned SDK versions
  in `package.json` `devDependencies` look stale.
- The owner names a release ("pi 1.10.1 is out") and the number needs
  confirming.
- A new `pi` feature looks like it could replace a workaround in `src/`.
- The recorded compat bullet looks stale.

Since issue #136 the scheduled `check-pi-sdk-versions` workflow is retired: no
CI files `sdk-monitor` issues or bump PRs, so this procedure is run by hand.

Not for: a bare `bun update` with no verification, a dependency bump inside the
same patch line (still re-run the gate), or a live NaN probe. This skill does
not call the gateway; a probe is a separate, maintainer-approved step.

## Step 0 — resolve the release before touching anything

1. Read the pinned versions this repository actually has:

   ```bash
   rg -n '"@earendil-works/pi-(ai|coding-agent)"' package.json
   ```

2. Read what npm publishes for both packages, and whether the owner's number
   exists at all:

   ```bash
   npm view @earendil-works/pi-ai dist-tags.latest version time
   npm view @earendil-works/pi-coding-agent dist-tags.latest version time
   npm view @earendil-works/pi-ai@<named-version> version
   ```

   `E404` on the named version means the owner is one patch ahead of the
   registry or misread a changelog; verify the release the registry returns and
   say so in the receipt.

3. Only then read the narrative page for that exact version, e.g.
   [`https://pi.dev/changelog/releases/1.10.0`](https://pi.dev/changelog/releases/1.10.0)
   and the npm page [`https://www.npmjs.com/package/@earendil-works/pi-ai/v/1.10.0`](https://www.npmjs.com/package/@earendil-works/pi-ai/v/1.10.0).
   The page explains _why_ a file changed; it does not decide _whether_ it did.

## The ten layers

Each layer ends with a sentence a reader can check, not an impression.

1. **Resolve the release** — Step 0. Record: old pin, new pin, the npm `time`
   entry and whether the named version exists.
2. **Tarball diff on the consumed surface** — `npm pack` both versions in a
   `mktemp -d` scratch dir, extract, and `cmp` every file in
   [`references/CONSUMED_SURFACE.md`](references/CONSUMED_SURFACE.md). The list is
   a datum: update it in the PR that makes `src/` import a new file.
3. **The mid-conversation probe trigger** — the trigger is a change to pi-ai
   `utils/transcript.js` or `api/openai-completions.js`. If either differs,
   re-read the mechanism first (`resolveTranscript` collapsing system messages,
   the tool-mode selection, `getCompat` honouring a per-model override) and only
   then propose the live battery, with the maintainer's permission and an
   approximate token cost. If both are byte-identical, say "no probe" and spend
   nothing.
4. **The pi-ai loader contract (issue #8)** — `src/pi-ai-loader.ts` binds the
   streaming factory to the host's pi-ai instance. Re-read
   `core/extensions/loader.js` when it changes and confirm the root-alias and
   host-anchor assumptions still hold; `test/extension-load.test.ts` and
   `test/issue-8-pi-ai-instance.test.ts` are the pins.
5. **Extension API and compat surface** — confirm every symbol `src/` imports
   still exists (the checklist in `references/CONSUMED_SURFACE.md`) and enumerate
   the new compat keys in `getCompat` / `compat-schema.js`. Each new key is a
   capability question for NaN (Step 8's sweep).
6. **Empirical gate** — bump the two `devDependencies`, `bun install`, then
   `bun test` and `bun run typecheck` **without touching `src/` or `scripts/`**.
   Record pass count and wall time. Revert if the change is only a verification.
7. **Breaking changes** — one line each, "applies / does not apply, because …",
   checked against this package's tool registration, hooks and commands. A
   breaking change in a surface `src/` never touches is still recorded, because
   the next reader will ask.
8. **Version decision** — read `AGENTS.md` "Version policy". A pi MINOR moves
   this package's MINOR; a pi PATCH that broke nothing is an internal PATCH; a
   re-verification with no code change does not have to release. Say the number
   and the reason.
9. **Adoption checklist** — the same shape every release: contract test
   (RED-first against the old pin), README badges and the "verified against"
   line, `CHANGELOG.md`, the `AGENTS.md` compat bullet plus relabelling the
   previous one, and the gates.
10. **Record** — the tarball findings and the gate go into the unit doc / PR;
    the durable facts go into `AGENTS.md` as a dated compat bullet. A finding
    with no file and no command next to it is not a record.

## Propose — three lists, never a binary verdict

The skill does not stop at "nothing broke". It emits:

- **Adopt now** — a new pi API that removes a workaround, fixes a bug this
  package has a test for, or opens a measurable NaN capability. Prefer the
  native surface over a workaround this package owns.
- **Adopt later** — useful, but it needs a live measurement (cost plus the
  maintainer's permission) or it waits on something NaN has not published yet
  (the open asks in issue #73).
- **Not applicable** — with the reason written out, so the next reader does not
  re-derive it.

A release can legitimately produce an empty "adopt now" list. That is still a
result, and it is the common one.

## NaN capability sweep

Run this sweep on every release, because a pi release is also a chance to catch
a NaN capability nobody wired:

- **New pi-ai compat keys** (`getCompat`, `compat-schema.js`) — each key is a
  "does the gateway support this, and does it buy us anything?" question. A
  candidate enters `NAN_COMPAT` / `MANUAL_OVERRIDES` only with a live probe and a
  provenance note. Known open candidates: `supportsThinkingTokenBudget` /
  `thinkingTokenBudgetField` and the `chatTemplateKwargs` thinking variables,
  which the NaN docs say `qwen4-35b-a3b` honours.
- **Third-party provider fixes** — a fix to a request shape NaN shares (Qwen
  token-plan toggles, LiteLLM stream shapes) is the bug family this package's
  `thinkingLevelMap` and sanitizer already absorb. Check whether the upstream
  fix means this package's pin can relax, or whether it already covers the case.
- **Platform features** — `/v1/models` rows (issue #101), `openapi.json`
  endpoints (`/v1/feedback` arrived that way in issue #103), and new models in
  the docs. Cross them with `scripts/models.generated.ts` and propose the
  catalog or tool change.
- **`rank` / `label` on `BaseModel`** (pi 1.9.0, still unadopted) — re-evaluate
  each release; the natural use is labelling uncatalogued live placeholders in
  `mergeLiveWithGenerated`.

## Worked receipt — the 1.10.0 pass

The release this skill was written from. Reproduce the shape, not the numbers.

| Layer         | What the 1.10.0 run found                                                                                                                                                                                                                                                                              |
| :------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| release       | both packages publish `1.10.0`; `1.10.1` is `E404` on both (the owner had named it)                                                                                                                                                                                                                    |
| tarball diff  | every consumed pi-ai file byte-identical to 1.9.1; pi-ai `index.d.ts` adds one Anthropic type. pi-coding-agent changes `core/extensions/loader.js` (pending namespaces, path-key dedup), `types.d.ts` (`PendingNamespace`), `index.d.ts`; `provider-composer.js` and `model-resolver.js` are identical |
| probe trigger | `utils/transcript.js` and `api/openai-completions.js` identical → no live probe, no quota spent                                                                                                                                                                                                        |
| gate          | `bun install` + `bun test` + `bun run typecheck` pass with the bump and no `src/` edit                                                                                                                                                                                                                 |
| breaking      | `codemode` `reachesTools` does not apply: every tool here registers synchronously inside the awaited factory                                                                                                                                                                                           |
| decision      | pi shipped a MINOR → package `1.10.0`, peer range unchanged                                                                                                                                                                                                                                            |

The full canonical file list, the symbol checklist and the compat-key table are
in [`references/CONSUMED_SURFACE.md`](references/CONSUMED_SURFACE.md).

## Exit checklist

Before closing a pass, every line answers yes:

- The release number comes from npm, and a named-but-missing version is called
  out.
- Every file in the consumed-surface list is either `SAME` or explained in one
  line.
- The probe trigger decision is explicit ("probe" or "no probe, files
  identical").
- The empirical gate ran with no `src/` edit, and its numbers are recorded.
- Each breaking change has "applies / not applicable, because …".
- The three proposal lists exist; "adopt now" can be empty, "not applicable"
  is not silent.
- The adoption checklist landed in the same change, including both READMEs and
  `AGENTS.md`.
- `bun bench/issue-70-skills-perf-ts/probe.ts` still reports this skill and the
  screen `PASS`.
