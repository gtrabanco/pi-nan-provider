# Type-level patterns (T1–T8)

Read by [`../SKILL.md`](../SKILL.md). Every snippet is taken from this tree, not
invented for the page: the closed value sets and the provenance map come from
`src/model-facts-core.ts`, the override table from `scripts/manual-overrides.ts`.

## The compiler this page is measured on

- `typescript` 7.0.2 (`devDependencies`), invoked as `bun run typecheck`.
- `tsconfig.json` sets `strict`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`,
  `allowImportingTsExtensions`, `module: "Preserve"`, `moduleResolution: "bundler"`.
- It does **not** set `erasableSyntaxOnly`: the sources execute through Bun, not
  through Node's type stripping, so the flag would claim a constraint this tree
  does not carry. The style below avoids the same syntax anyway, which keeps a
  future move to Node's stripper a packaging decision instead of a rewrite.

## T1 — A closed value set

```ts
export type NanToolCalling = "openai-tools" | "xml" | "unmeasured";
export const NAN_TOOL_CALLING_VALUES: readonly NanToolCalling[] = ["openai-tools", "xml", "unmeasured"];
```

The union is the type, the `readonly` list is the runtime membership set the
validator iterates. Writing both by hand is deliberate: the compiler cannot
enumerate a union at runtime, and the validator cannot read a type. The pair is
kept adjacent so a new member is one edit followed by one obvious second edit.

The alternative this tree refuses — an `enum` — emits runtime code, and the
package's sources are shipped as TypeScript:

```ts
// refused: an enum is a runtime object, and a type-stripping host cannot run it
enum ToolCalling { OpenAITools = "openai-tools" }
```

## T2 — Derive a union from a tuple

```ts
export const CARRIED_FACT_CELLS = ["contextWindow", "maxTokens", /* … */] as const;
export const NEW_FACT_CELLS = ["toolCalling", "maxTokensSemantics", /* … */] as const;

export const FACT_CELLS = [...CARRIED_FACT_CELLS, ...NEW_FACT_CELLS] as const;
export type NanCarriedFactCell = (typeof CARRIED_FACT_CELLS)[number];
export type NanNewFactCell = (typeof NEW_FACT_CELLS)[number];
export type NanFactCell = (typeof FACT_CELLS)[number];
```

One list, four derived names. `(typeof X)[number]` is the distributive indexed
access that turns a tuple of literals into its union; it costs one instantiation
and cannot drift from the tuple. Restating the union by hand is the shadow copy
that goes stale on the next addition.

`as const` is what keeps the tuple's element type literal — without it every cell
would widen to `string` and every derived union with it.

## T3 — A map the compiler refuses to leave incomplete

```ts
export interface NanModelFacts {
	/* … cells … */
	provenance: Readonly<Record<NanFactCell, NanFactSource>>;
	notes: readonly string[];
}
```

`Record<NanFactCell, NanFactSource>` is exhaustive by construction: adding a cell
to `FACT_CELLS` (T2) makes every producer fail to compile until it declares that
cell's provenance. `Readonly` is the arm that keeps a consumer from mutating the
record it was handed; it costs nothing at runtime and documents the contract.

`NanFactSource` itself is derived from the citation table rather than declared:

```ts
export const NAN_FACT_SOURCES = Object.freeze({ catalog: "…", override: "…", /* … */ } as const);
export type NanFactSource = keyof typeof NAN_FACT_SOURCES;
```

`Object.freeze` plus `as const` plus `keyof typeof` gives one frozen table, one
closed id set, and a lookup that no call site can widen.

## T4 — An all-optional table with one required field

```ts
export interface ManualModelOverride {
	name?: string;
	reasoning?: boolean;
	contextWindow?: number;
	maxTokens?: number;
	thinkingLevelMap?: Partial<Record<string, string | null>>;
	/* … every capability field is optional … */
	/** Required provenance note; emitted verbatim onto the generated entry. */
	note: string;
}
```

Every capability is optional because an override is a *delta* over the shared
compat and the documented defaults; `note` is required because an override with
no provenance is exactly the thing the repository forbids. Removing the
exclamation mark would make it a comment instead of a compile error — this is the
one place where "required because the rule says so" is worth a type.

## T5 — `satisfies` instead of an annotation

Not used in this tree yet; it is the recommendation for the next table-shaped
addition, and the reason is concrete. An annotation widens:

```ts
// annotation: every key becomes string, so a typo is not an error
const routes: Record<string, string> = { users: "/api/users" };
routes.unknownKey; // compiles

// satisfies: the shape is checked, the key set survives
const routes2 = { users: "/api/users" } satisfies Record<string, string>;
routes2.unknownKey; // TS2339 — the key does not exist
```

When the literal values themselves must survive (a key, a route, a discriminant),
`as const satisfies` is the pair: `as const` freezes the literals, `satisfies`
keeps the shape check.

## T6 — Narrow `unknown`, never assert a shape

`src/model-facts-core.ts` reads values out of a declaration it did not construct,
so the validator works on `unknown` and refuses values instead of casting them:

```ts
for (const [cell, allowed] of Object.entries(VALUED_NEW_FACTS)) {
	const value = (declaration as unknown as Record<string, unknown>)[cell];
	if (!allowed.includes(value)) problems.push(/* names the model, the cell, the value and the set */);
}
```

The message names the model, the cell, the value and the accepted set. A validator
that only said "invalid declaration" would push the reader back into the same
table that produced the defect.

## T7 — Bound a recursive type

A conditional type that recurses without consuming its input hits the compiler's
instantiation limit. Proven on the pinned compiler:

```ts
type Unbounded<T> = T extends unknown ? Unbounded<[T]> : never;
export type Boom = Unbounded<string>;
// error TS2589: Type instantiation is excessively deep and possibly infinite.
```

The fix is a structural one: carry a depth parameter in a defaulted type
argument, recurse in tail position, and stop at an explicit bound:

```ts
type Repeat<T, N extends number, Acc extends readonly T[] = readonly []> =
	Acc["length"] extends N ? Acc : Repeat<T, N, readonly [...Acc, T]>;

export type Four = Repeat<string, 4>;   // readonly [string, string, string, string]
```

This tree does not need a deep conditional type today. If a change wants one, the
bound is the design: state the maximum depth in the type's own parameters, and
keep the recursion tail-positioned so the limit is not charged.

## T8 — The runtime validator is part of the contract

The type says a declaration carries one provenance id per cell. The validator
still checks it:

```ts
for (const cell of NEW_FACT_CELLS) {
	const source = sources?.[cell];
	if (typeof source !== "string" || !Object.hasOwn(NAN_FACT_SOURCES, source)) {
		problems.push(`model-facts: ${id}: ${cell} has no provenance source (…)`);
	}
}
```

That is not duplication. `scripts/model-facts.ts` is a hand-maintained table read
at build time; a cell can be missing at runtime in ways no type narrows (a
`Record` read through an index signature, a value from a different module, a
future loader that parses JSON). `Object.hasOwn` instead of `in` matters too:
`in` would accept a key inherited from `Object.prototype`.

The same rule applies on the other side of the catalog: `scripts/generate-models.ts`
fails when a catalog id has no facts declaration, a declaration names a ghost id,
a value falls outside its documented union, or a cell carries no provenance id.
An unsourced cell can never reach a published catalog, and that guarantee is a
runtime one.

## The typing ladder

```text
typing-ladder@1
branch | rule | why
compile-time | model the invariant in the type when the value is produced by this code and every caller is checked by this build | the compiler proves it once, the check costs nothing at runtime
runtime | validate at every boundary the compile does not own — the manual table, a live HTTP payload, an environment variable | the type is a claim about data this code did not see
hybrid | types everywhere inside, and one validator at the boundary whose output is typed from the same declaration | the table and the type cannot drift
```

T1–T7 are the compile-time rows. T8 is the runtime row, and it is the reason this
page never says "the type makes it safe".
