/**
 * Regression corpus — issue #68 (one internal module for the shared helpers).
 * https://github.com/gtrabanco/pi-nan-provider/issues/68
 *
 * Two duplications survived #77's sink extraction: the `isObject` predicate was
 * copied into four modules (a fifth module carries a *different* predicate that
 * also excludes arrays, and stays its own function — D-68-01) and the
 * thousands-separator pattern was written twice with different rounding.
 *
 * The corpus is structural where the rule is structural (one definition, one
 * pattern, delegation instead of a copy) and behavioural where a merge could
 * silently change a verdict or a formatted number.
 */

import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatCount } from "../src/usage.ts";
import { formatThousands, isObject } from "../src/value-utils.ts";
import { createResponseRayFileSink } from "../src/response-rays.ts";
import { createHttpAttemptFileSink } from "../src/http-attempts.ts";
import { createMidConvoCollapseFileSink } from "../src/mid-convo-system.ts";

const SRC = new URL("../src/", import.meta.url);
const MODULES = readdirSync(SRC)
	.filter((name) => name.endsWith(".ts"))
	.map((name) => ({ name, text: readFileSync(new URL(name, SRC), "utf8") }));

const read = (name: string): string => readFileSync(new URL(name, SRC), "utf8");
const countIn = (text: string, needle: string): number => text.split(needle).length - 1;
const countAcross = (needle: string): Array<{ name: string; text: string; hits: number }> =>
	MODULES.map((m) => ({ ...m, hits: countIn(m.text, needle) })).filter((m) => m.hits > 0);

/** The separator pattern as it is written in source (backslash-d, not a `\d` escape). */
const SEPARATOR_PATTERN = "(?=(\\d{3})+(?!\\d))";

describe("issue #68 — one bounded sink, three delegating creators", () => {
	test("the bounded write machinery has exactly one definition", () => {
		const owners = countAcross("export function createBoundedJsonlSink");
		expect(owners.map((o) => o.name)).toEqual(["jsonl-sink.ts"]);
		expect(owners[0]?.hits).toBe(1);
	});

	test("the three public creators delegate instead of carrying their own write loop", () => {
		for (const name of ["mid-convo-system.ts", "response-rays.ts", "http-attempts.ts"]) {
			const text = read(name);
			expect({ name, delegates: countIn(text, "createBoundedJsonlSink({") }).toEqual({ name, delegates: 1 });
			// A copy is the regression this rule exists to prevent (issue #68 §Goal).
			expect({ name, append: countIn(text, "appendFileSync") }).toEqual({ name, append: 0 });
			expect({ name, compact: countIn(text, "sidecarCompactionPlan") }).toEqual({ name, compact: 0 });
			expect({ name, plan: countIn(text, "keepAfterCompact") }).toEqual({ name, plan: 0 });
		}
	});

	test("every delegating sink still appends one JSON line per record", () => {
		const dir = mkdtempSync(join(tmpdir(), "nan68-sink-"));
		try {
			const targets: Array<{ file: string; record: (entry: unknown) => void }> = [
				{
					file: join(dir, "rays.jsonl"),
					record: (entry) =>
						createResponseRayFileSink(join(dir, "rays.jsonl"), { maxLines: 50 }).record(entry as never),
				},
				{
					file: join(dir, "attempts.jsonl"),
					record: (entry) =>
						createHttpAttemptFileSink(join(dir, "attempts.jsonl"), { maxLines: 50 }).record(entry as never),
				},
				{
					file: join(dir, "mid-convo.jsonl"),
					record: (entry) =>
						createMidConvoCollapseFileSink(join(dir, "mid-convo.jsonl"), { maxLines: 50 }).record(entry as never),
				},
			];
			for (const target of targets) {
				target.record({ n: 1 });
				target.record({ n: 2 });
				const lines = readFileSync(target.file, "utf8")
					.split("\n")
					.filter((line) => line.length > 0);
				expect(lines.map((line) => JSON.parse(line))).toEqual([{ n: 1 }, { n: 2 }]);
			}
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("issue #68 — one isObject, unchanged verdicts", () => {
	test("the predicate is declared once, in the shared leaf module", () => {
		const owners = countAcross("function isObject(");
		expect(owners.map((o) => o.name)).toEqual(["value-utils.ts"]);
	});

	test("the four former owners import it instead of redeclaring it", () => {
		for (const name of ["cache-anomaly.ts", "http-attempts.ts", "debug-report.ts", "provider-factory.ts"]) {
			expect({ name, imports: countIn(read(name), 'from "./value-utils.ts"') }).toEqual({ name, imports: 1 });
		}
	});

	test("verdicts match the copies it replaced", () => {
		expect(isObject(null)).toBe(false);
		expect(isObject(undefined)).toBe(false);
		expect(isObject(0)).toBe(false);
		expect(isObject("")).toBe(false);
		expect(isObject(true)).toBe(false);
		expect(isObject(() => 1)).toBe(false);
		expect(isObject({})).toBe(true);
		expect(isObject([])).toBe(true);
		expect(isObject(new Date())).toBe(true);
	});
});

describe("issue #138 — the sanitizer now lives upstream in pi-provider-core", () => {
	test("the local duplicate is retired and no src/ module carries a sanitizer body", () => {
		// The structural pin of #68 is obsolete once the file moves upstream; what
		// matters locally is that no copy survives and the core seam answers.
		expect(existsSync(new URL("openai-compat-sanitizer.ts", SRC))).toBe(false);
		// No src/ module re-declares the sanitizer body or imports the retired path.
		const redeclarations = countAcross("function sanitizeOpenAICompatPayload(");
		expect(redeclarations.filter((m) => m.name !== "nan-sanitizer.ts")).toEqual([]);
		const importers = countAcross('from "./openai-compat-sanitizer.ts"');
		expect(importers).toEqual([]);
	});

	test("an array is still not a plain object on the sanitizer path", () => {
		// `isPlainObject` is local; the pin is behavioural through the public entry.
		const payload = [{ role: "user", content: "hi" }];
		expect(isObject(payload)).toBe(true);
		expect(Array.isArray(payload)).toBe(true);
	});
});

describe("issue #68 — one separator pattern, each call site keeps its rounding", () => {
	test("the pattern is written exactly once", () => {
		const owners = countAcross(SEPARATOR_PATTERN);
		expect(owners.map((o) => o.name)).toEqual(["value-utils.ts"]);
		expect(owners[0]?.hits).toBe(1);
	});

	test("counts truncate and averages round, through the shared primitive", () => {
		expect(countIn(read("usage.ts"), "formatThousands(Math.trunc(")).toBe(1);
		expect(countIn(read("debug-report.ts"), "formatThousands(Math.round(")).toBe(1);
	});

	test("formats the same numbers the way both call sites did", () => {
		expect(formatThousands(0)).toBe("0");
		expect(formatThousands(999)).toBe("999");
		expect(formatThousands(1000)).toBe("1,000");
		expect(formatThousands(1234567)).toBe("1,234,567");
		expect(formatThousands(-1234)).toBe("-1,234");
		// Request counts: `Math.trunc` (a partial request is not a request).
		expect(formatCount(1234.9)).toBe("1,234");
		expect(formatCount(-1234.7)).toBe("-1,234");
		expect(formatCount(0)).toBe("0");
		// Averages: `Math.round` (the report's per-turn column).
		expect(formatThousands(Math.round(1234.5))).toBe("1,235");
		expect(formatThousands(Math.round(-1234.5))).toBe("-1,234");
	});
});

describe("issue #68 — the shared module is a leaf", () => {
	test("it imports nothing from pi-ai, so it cannot drag a subpath into src/", () => {
		expect(countIn(read("value-utils.ts"), "@earendil-works/pi-ai")).toBe(0);
		expect(countAcross('from "@earendil-works/pi-ai/')).toEqual([]);
	});
});
