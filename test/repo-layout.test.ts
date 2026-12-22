/**
 * Layout guards: `docs/` documents, code directories run.
 *
 * Two rules this file pins, both of which were broken in this tree before:
 *
 * 1. **No runnable file under `docs/`.** `docs/*` is gitignored, so a harness
 *    kept there is either a force-added exception or a command no clone can
 *    run. Code belongs in `src/`, `scripts/`, `test/` or `bench/`.
 * 2. **Every command the guidance names resolves.** A skill or `AGENTS.md` that
 *    tells a reader `bun <path>` must point at a file that exists at the head,
 *    otherwise the instruction is folklore with a path beside it.
 */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");

/** Extensions that mean "this file runs", whatever directory it sits in. */
const RUNNABLE_EXTENSIONS = [".ts", ".mts", ".cts", ".js", ".mjs", ".cjs", ".sh"] as const;

/** Guidance a contributor or an agent reads before running anything. */
const GUIDANCE_FILES = ["AGENTS.md", "README.md", "README.es.md"] as const;

function walk(dir: string): string[] {
	if (!existsSync(dir)) return [];
	const out: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) out.push(...walk(full));
		else out.push(full);
	}
	return out;
}

function runnableIn(dir: string): string[] {
	return walk(dir)
		.filter((file) => RUNNABLE_EXTENSIONS.some((extension) => file.endsWith(extension)))
		.sort();
}

/**
 * `bun <path>` where `<path>` is a concrete file. Placeholders (`<unit>`, `…`)
 * never match: the token has to look like a path this repository could own.
 */
const BUN_COMMAND = /\bbun\s+(?:run\s+)?([A-Za-z0-9._@/-]+\.(?:ts|mts|cts|js|mjs|cjs))\b/g;

function namedCommands(text: string): string[] {
	return [...text.matchAll(BUN_COMMAND)].map((match) => match[1] as string);
}

describe("repository layout", () => {
	test("docs/ carries documentation only — no runnable file", () => {
		expect(runnableIn(join(ROOT, "docs"))).toEqual([]);
	});

	test("every `bun <path>` command in the guidance resolves", () => {
		const sources = [
			...GUIDANCE_FILES.map((file) => join(ROOT, file)),
			...walk(join(ROOT, ".pi", "skills")).filter((file) => file.endsWith(".md")),
		];
		// Non-vacuity: the extractor has to see the commands, not an empty corpus.
		const commands = sources.flatMap((file) => namedCommands(readFileSync(file, "utf8")));
		expect(commands.length).toBeGreaterThan(5);

		const missing = [...new Set(commands)]
			.filter((command) => !existsSync(join(ROOT, command)))
			.sort()
			.map(
				(command) =>
					`${command} (named in ${sources
						.filter((file) => readFileSync(file, "utf8").includes(command))
						.map((file) => file.slice(ROOT.length + 1))
						.join(", ")})`,
			);
		expect(missing).toEqual([]);
	});

	test("bench/ holds the harnesses and reaches no user install", () => {
		const harnesses = runnableIn(join(ROOT, "bench"));
		expect(harnesses.length).toBeGreaterThan(0);

		const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { files?: string[] };
		const shipped = pkg.files ?? [];
		for (const local of ["bench/", "test/", "docs/", ".pi/"]) {
			expect(shipped.some((entry) => entry.startsWith(local))).toBe(false);
		}
		// `scripts/` and `src/` are the shipped side; the harnesses never live there.
		expect(runnableIn(join(ROOT, "scripts")).some((file) => file.includes("/bench"))).toBe(false);
	});

	test("every harness under bench/ is named by the guidance", () => {
		const guidance = [
			...GUIDANCE_FILES.map((file) => join(ROOT, file)),
			...walk(join(ROOT, ".pi", "skills")).filter((file) => file.endsWith(".md")),
		]
			.map((file) => readFileSync(file, "utf8"))
			.join("\n");

		// An orphan harness is dead weight: no receipt cites it, so the next reader
		// cannot tell what it measured or when to re-run it.
		const orphans = runnableIn(join(ROOT, "bench"))
			.map((file) => file.slice(ROOT.length + 1))
			.filter((relative) => !guidance.includes(relative));
		expect(orphans).toEqual([]);
	});
});
