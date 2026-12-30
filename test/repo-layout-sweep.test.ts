/**
 * Issue #138 — the retirement sweep of #136 is guarded row by row.
 *
 * #137 adopted `pi-provider-core` as the provider engine but left the
 * retirement table of `docs/features/136-pi-provider-core-adoption/SPEC.md`
 * mostly unexecuted: the local duplicate engine files stayed in `src/` and
 * some of them were still imported. A suite that only exercised behavior
 * after the fact never noticed the gap.
 *
 * Every row of this unit's `## Retirements` table therefore gets ONE
 * existence/import assertion here, both halves required:
 *
 *   - the local file is gone (or, for the engine rows, the retired engine
 *     body is gone and the NaN vendor surface stays), AND
 *   - the `src/` import count for that module is 0.
 *
 * The suite is RED on `main` by construction (the files exist and are
 * imported) and turns green row by row as each sweep phase lands its
 * deletion. A row is only satisfied when both halves hold, which is what
 * makes the retirement bidirectional: a future PR that re-adds a local
 * engine copy, or re-imports a retired path, fails this file again.
 */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const SRC = join(ROOT, "src");

/** Every `.ts` file under `src/`, recursively, as paths relative to `src/`. */
function srcFiles(dir = SRC, prefix = ""): string[] {
	if (!existsSync(dir)) return [];
	const out: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
		const full = join(dir, entry.name);
		if (entry.isDirectory()) out.push(...srcFiles(full, relative));
		else if (entry.name.endsWith(".ts")) out.push(relative);
	}
	return out.sort();
}

/**
 * `src/` files that import `module` (a file stem inside `src/`, e.g.
 * `attribution`), excluding the module's own file. Matches `./x`, `./x.ts`,
 * `../src/x.ts` and `src/x` in static and dynamic imports alike.
 */
function srcImporters(module: string): string[] {
	const self = `${module}.ts`;
	const pattern = new RegExp(
		`from\\s+["'](?:[^"']*/)?(?:\\./)?${module}(?:\\.ts)?["']|import\\(\\s*["'](?:[^"']*/)?(?:\\./)?${module}(?:\\.ts)?["']\\s*\\)`,
	);
	return srcFiles().filter((file) => {
		if (file === self) return false;
		return pattern.test(readFileSync(join(SRC, file), "utf8"));
	});
}

function srcText(module: string): string {
	const full = join(SRC, `${module}.ts`);
	return existsSync(full) ? readFileSync(full, "utf8") : "";
}

function exists(module: string): boolean {
	return existsSync(join(SRC, `${module}.ts`));
}

/**
 * A core symbol the retirement names as the replacement. The core's barrel
 * re-exports `*` from each module file, so the declared symbol lives in the
 * module the barrel points at, not in index.d.ts itself.
 */
function coreExports(coreSymbol: string): boolean {
	const dir = join(ROOT, "node_modules/pi-provider-core/dist/core");
	const index = readFileSync(join(dir, "index.d.ts"), "utf8");
	const pattern = new RegExp(`\\b${coreSymbol}\\b`);
	if (pattern.test(index)) return true;
	for (const match of index.matchAll(/from\s+"\.\/([^"]+)\.ts"/g)) {
		const moduleFile = join(dir, `${match[1] as string}.d.ts`);
		if (existsSync(moduleFile) && pattern.test(readFileSync(moduleFile, "utf8"))) return true;
	}
	return false;
}

/** One row of the SPEC's `## Retirements` table, reduced to its assertion. */
type Row =
	/** A local duplicate engine module: file deleted AND zero `src/` importers. */
	| { kind: "delete"; id: string; modules: string[] }
	/**
	 * An engine row: the NaN vendor surface stays in the named module(s), while the
	 * retired engine body it used to own has moved to `pi-provider-core` — proven
	 * by the retired symbols being absent from `src/` and the core exporting the
	 * named replacement seam.
	 */
	| {
			kind: "engine";
			id: string;
			/** `src/` module(s) that keep the vendor surface. */
			modules: string[];
			/** Symbols the vendor surface still owns, one per module list entry. */
			stays: string[];
			/** Engine symbols that must no longer be exported locally. */
			retired: string[];
			/** Core seam symbol(s) that prove the engine lives upstream. */
			coreSeams: string[];
	  };

const ROWS: Row[] = [
	{ kind: "delete", id: "r1", modules: ["pi-ai-loader"] },
	{ kind: "delete", id: "r2", modules: ["openai-compat-sanitizer"] },
	{ kind: "delete", id: "r3", modules: ["admission"] },
	{ kind: "delete", id: "r4", modules: ["api-key", "base-url"] },
	{ kind: "delete", id: "r5", modules: ["attribution"] },
	{ kind: "delete", id: "r6", modules: ["nan-state"] },
	{ kind: "delete", id: "r7", modules: ["media-gate"] },
	{ kind: "delete", id: "r8", modules: ["http-attempts"] },
	{ kind: "delete", id: "r9", modules: ["cache-anomaly", "response-rays"] },
	{ kind: "delete", id: "r10", modules: ["jsonl-sink", "zip", "value-utils"] },
	{ kind: "delete", id: "r11", modules: ["reasoning-only-stream-guard"] },
	{ kind: "delete", id: "r12", modules: ["context-overflow-classifier"] },
	// Rows 13–14 were P4 survivors (D-138-04/05) until pi-provider-core 1.12.2
	// shipped the fixes (issues #40/#41, D-138-12): r13 keeps the vendor seam
	// (NaN vocabulary + sync repair sink) over the core guard; r14 dissolves.
	{
		kind: "engine",
		id: "r13",
		modules: ["mid-convo-system"],
		stays: ["withMidConvoSystemGuard"],
		retired: [],
		coreSeams: ["withMidConvoSystemGuard"],
	},
	{ kind: "delete", id: "r14", modules: ["served-set"] },
	// Rows 15–16 retire the ENGINE of the named file, not the file: the NaN
	// vendor surface stays and the engine symbols move to the core.
	{
		kind: "engine",
		id: "r15",
		modules: ["fetch-models"],
		stays: ["NON_CHAT_MODEL_IDS", "isDedicatedModelId"],
		retired: ["resolveCatalog", "mergeLiveWithGenerated", "buildOverlayMap"],
		coreSeams: ["resolveCatalog", "mergeLiveWithGenerated", "buildOverlayMap"],
	},
	{
		kind: "engine",
		id: "r16",
		modules: ["images"],
		stays: ["NAN_IMAGE_MODELS", "NAN_IMAGE_API"],
		retired: ["createNanImagesApi", "baselineImageModels"],
		coreSeams: ["createProviderImagesApi"],
	},
	{
		kind: "engine",
		id: "r17",
		modules: ["debug-report", "debug-command"],
		stays: ["NAN_DEBUG_REPORT_PREFIX"],
		retired: ["buildDebugReport", "registerNanDebugCommand"],
		coreSeams: ["buildDebugReport", "registerDebugCommand"],
	},
	// Rows 18–19 guard the vendor repair seams that pi-provider-core 1.12.2
	// obsoleted (D-138-12): the sanitizer dedicated-pass repair and the
	// synchronous sink family delete themselves when the core ships the fixes.
	{ kind: "delete", id: "r18", modules: ["nan-sanitizer"] },
	{ kind: "delete", id: "r19", modules: ["nan-sidecar"] },
];

describe("issue #138 — pi-provider-core import sweep", () => {
	for (const row of ROWS) {
		if (row.kind === "delete") {
			test(`${row.id} — retired local module is deleted and has zero src/ importers`, () => {
				for (const module of row.modules) {
					expect(exists(module)).toBe(false);
					expect(srcImporters(module)).toEqual([]);
				}
			});
			continue;
		}

		test(`${row.id} — engine moved to pi-provider-core, NaN vendor surface stays`, () => {
			for (const module of row.modules) expect(exists(module)).toBe(true);
			const text = row.modules.map((module) => srcText(module)).join("\n");
			for (const symbol of row.stays) expect(text).toContain(symbol);
			for (const symbol of row.retired) {
				expect(new RegExp(`export\\s+(?:async\\s+)?(?:function|const)\\s+${symbol}\\b`).test(text)).toBe(false);
			}
			for (const seam of row.coreSeams) expect(coreExports(seam)).toBe(true);
		});
	}
});
