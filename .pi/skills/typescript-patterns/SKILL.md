---
name: typescript-patterns
description: >
  Advanced-TypeScript guidance for this repository's own sources: closed value
  sets, tuple-derived unions, provenance maps, bounded recursion, and the rules
  the pinned compiler already enforces. Use when a change touches a value union,
  a mapped or conditional type, a type assertion, a manual data table, or when
  tsc fails with an excessively-deep-instantiation error.
---

# TypeScript patterns (this repository)

The type-level guidance this tree works from, applied to the two files that carry
the catalog's contract: `src/model-facts-core.ts` (the facts schema, the
provenance table and the builder's validator) and `scripts/manual-overrides.ts`
(the single source of capability data). Both are read by
`scripts/generate-models.ts`, so a mistake in either ships as wrong catalog data.

Two rules bound the page:

- **Measured, never remembered.** Every claim about the compiler was compiled on
  the pinned one: `typescript` 7.0.2 in `devDependencies`, run as
  `bun run typecheck` (that is `bun check --incremental`).
- **The type is not the gate for data the build did not see.** A manual table can
  claim a type it does not honour; the runtime validator decides, and a
  type-level trick never replaces it (T8).

## Step 0 — read the compiler before advising

1. `tsconfig.json` `compilerOptions`: this tree sets `strict`, `verbatimModuleSyntax`,
   `noUncheckedIndexedAccess`, `allowImportingTsExtensions`, `module: "Preserve"`,
   `moduleResolution: "bundler"`, `types: ["bun"]`, and deliberately does **not**
   set `erasableSyntaxOnly` — the sources run through Bun's transpiler, not
   Node's type stripping, so that flag would document a constraint this tree does
   not have.
2. `typescript` in `devDependencies` and `bunx tsc --version`: a version floor in
   a pattern below is compared against _that_ number, not against a release you
   remember. (The gate command is `bun check --incremental`; `bunx tsc` stays
   valid here because it only reads the version.)
3. The tree's own budget: `src/model-facts-core.ts` and `scripts/manual-overrides.ts`
   are the fixtures that matter here. A new type-level shape belongs beside them,
   not in a separate experiment.

## The patterns this tree uses

Long form, with the code taken from the two files above:
[`references/TYPE_PATTERNS.md`](references/TYPE_PATTERNS.md).

| id  | pattern                                                                             | where it lives                                                    |
| --- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| T1  | a closed value set: `as const` tuple + derived union + a `readonly` membership list | the eight fact cells in `src/model-facts-core.ts`                 |
| T2  | derive a union from a tuple instead of restating it                                 | `NanFactCell`, `NanNewFactCell`, `NanCarriedFactCell`             |
| T3  | a provenance map that the compiler refuses to leave incomplete                      | `NanModelFacts["provenance"]`, `ModelFactsDeclaration["sources"]` |
| T4  | an all-optional capability table with one **required** provenance field             | `ManualModelOverride`                                             |
| T5  | `satisfies` instead of an annotation when the keys and literals must survive        | recommended for a new manual table; not yet in the tree           |
| T6  | narrow `unknown` at the boundary instead of asserting a shape                       | `validateDeclaration`                                             |
| T7  | bound a recursive type, and know the diagnostic when you do not                     | any deep mapped/conditional work                                  |
| T8  | the runtime validator is part of the contract, not a duplicate of the type          | `validateDeclaration`, the build-time checks                      |

## The five rules that pay here

1. **Name the type, not the shape.** `NanFactCell` is written once and used in
   five places; an inline union would be five places to forget.
2. **Derive, never restate.** A second list of the fact cells is a second truth
   that drifts on the first addition.
3. **Prefer the built-in.** `Pick`, `Omit`, `Readonly`, `Record`, `keyof`,
   `typeof` — a hand-written equivalent is a shadow copy of the standard library.
4. **`satisfies` before `as`.** An assertion stops checking; `satisfies` keeps
   the check and the inference. `as any` is not in this tree today, and the goal
   is that nothing adds one.
5. **Bound every recursion.** A depth parameter is a termination proof and a
   cost ceiling; an unbounded conditional type is a compile that can fail on a
   caller you never wrote.

## Anti-patterns this tree refuses

- **`enum`** — emits runtime code, and the repo's style is `as const` objects
  with a derived union (T1). No `enum` exists under `src/` or `scripts/` today.
- **Parameter properties and value namespaces** — same reason; none in the tree.
- **`as any`** — none in `src/` or `scripts/`. `unknown` plus a validator is the
  replacement. The one place a cast survives is a `bench/` differential probe,
  which imports the same module from _another_ tree at runtime (`await imp(path)
as any`): the compile cannot type a file it does not see, and that boundary is
  the honest reason, not convenience.
- **A giant union** where a keyed record belongs: `NAN_FACT_SOURCES` is a frozen
  record, not a hundred string literals.
- **A type-level check standing in for a runtime one** — see T8.

## Guardrails

- **Never widen a shipped surface for a type trick.** A construct that needs a
  newer compiler than the pinned one is not available here.
- **Never state a claim without compiling it.** A version floor, a diagnostic
  code or a flag's effect carries the compile that produced it.
- **Never edit `scripts/models.generated.ts` by hand.** It is emitted from
  `scripts/manual-overrides.ts`; a type change there belongs in the override
  table, and the generator refuses a missing field instead of inventing one.
- **Never make the validator optional because the type "already says so".** The
  manual layer is data: `validateDeclaration` is what refuses a value outside its
  closed set, and `scripts/generate-models.ts` fails the build when a catalog id
  has no declaration.

## Done when

- The new construct is a named type beside the ones it belongs with, derived
  from its single source rather than restated.
- `bun run typecheck` exits 0 and the changed behaviour is pinned by a test
  (the catalog and facts suites already refuse an unsourced cell).
- A new claim about the compiler names the compile or the diagnostic that
  proves it.

→ Next: `references/TYPE_PATTERNS.md` for the long form, or `/review-change`
for the diff that touches either file.
