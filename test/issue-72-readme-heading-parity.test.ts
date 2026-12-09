/**
 * Issue #72 — README EN↔ES parity is a structure check, never a text check.
 *
 * `README.md` and `README.es.md` are mirrors: every section exists in both, but
 * a heading's text differs by translation, so comparing full heading lines can
 * never pass. The rule in AGENTS.md therefore compares the heading LEVEL
 * sequence (`rg -o "^#{2,4} "`), which is what these cases pin:
 *
 * 1. the two READMEs expose the same heading-level sequence;
 * 2. AGENTS.md keeps documenting that level-only form (rule 3 and the pre-push
 *    checklist) and nowhere carries the retired `^#{2,4} .*` text form.
 *
 * `headingLevels` reproduces the documented command's match exactly — the same
 * `^#{2,4} ` expression, one entry per heading, no text — so the assertion and
 * the command cannot drift apart.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");

function read(file: string): string {
	return readFileSync(join(ROOT, file), "utf8");
}

function headingLevels(markdown: string): string[] {
	return [...markdown.matchAll(/^#{2,4} /gm)].map((match) => match[0].slice(0, -1));
}

describe("issue #72 — README EN↔ES heading parity", () => {
	test("both mirrors expose the same heading-level sequence", () => {
		const english = headingLevels(read("README.md"));
		const spanish = headingLevels(read("README.es.md"));

		// A regex that stopped matching would make the comparison vacuously true.
		expect(english.length).toBeGreaterThan(0);
		expect(spanish).toEqual(english);
	});

	test("AGENTS.md documents the level-only form in rule 3", () => {
		expect(read("AGENTS.md")).toContain(
			'diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)',
		);
	});

	test("the pre-push checklist uses the level-only form", () => {
		const parityItems = read("AGENTS.md")
			.split("\n")
			.filter((line) => line.startsWith("- [ ] ") && line.includes("README.es.md"));

		expect(parityItems).toHaveLength(1);
		expect(parityItems[0]).toContain('rg -o "^#{2,4} " README.md');
	});

	test("the retired full-text form is gone from AGENTS.md", () => {
		expect(read("AGENTS.md")).not.toContain("^#{2,4} .*");
	});
});
