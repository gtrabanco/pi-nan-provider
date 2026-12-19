# Changesets (lightweight)

One markdown fragment per PR that changes code. The version is NEVER bumped
in a PR; `bun run release` consumes all pending fragments, stamps
`CHANGELOG.md` and moves `package.json` per the AGENTS.md version policy
(PATCH by default; MAJOR/MINOR only with a pi realignment via `--pi-align`
after the re-verification gate, `--breaking`, or `--auto`, which infers the
bump from the fragment types: any `breaking` → MAJOR, else any `feature` →
MINOR, else PATCH — explicit flags always win over the inference).

Create one:

    bun run changeset --type fix --issue 123 --text "One sentence for the changelog."

Types: feature, fix, perf, refactor, docs, breaking.

## When NOT to leave a fragment

A fragment exists for the released package: `src/`, `scripts/` shipped in
`files` (`models.generated.ts`), catalog data, or the public docs a user
reads. Changes that never reach the npm tarball and change no runtime or
catalog behaviour — CI workflows, release tooling itself, editor config,
journal/log ledger updates — carry NO fragment and NO version bump; they are
just commits on the current line. The npm diff gate (`publish.yml`) is the
arbiter: if nothing the user consumes changed after `bun run release`, there
is no release yet, and the pending fragments simply wait for the next real
change.
