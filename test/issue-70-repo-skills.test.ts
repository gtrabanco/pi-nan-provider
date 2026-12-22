/**
 * Issue #70 — the ported performance/TypeScript skills are checked in at the
 * location pi reads, and their examples are this repository's measurements.
 *
 * The issue's acceptance criteria are structural, so these cases pin structure
 * and provenance instead of prose: (a) upstream #870/#871 merged — a git fact,
 * recorded in the unit doc, not a test; (b) adapted copies checked into this
 * repo at the location `pi` discovers; (c) examples cite this repository's
 * measured issues, never the upstream skill's generic numbers. A fourth case
 * guards the decision that the skills stay repo-local: they document this
 * package's own hot paths, so shipping them would add skill descriptions to
 * every user's prompt for nothing.
 *
 * Issue #105 extends the corpus to a third skill, `pi-sdk-reverify`: the
 * release-wide re-verification procedure #45/#54/#56/#84/#105 executed by hand,
 * codified so the next release starts from it. The extension is deliberate, not
 * a relaxation — the third skill documents a procedure this repository has now
 * run five times, and it stays repo-local for the same reason the other two do.
 *
 * The location is measured, not assumed: pi 1.8.0 (pinned in `devDependencies`)
 * discovers project skills under `<cwd>/.pi/skills` (`CONFIG_DIR_NAME`), while a
 * root `skills/` directory is package-convention only and is not loaded for a
 * workspace. The unit doc carries that probe; this suite pins the consequence.
 */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const ROOT = join(import.meta.dir, "..");
const SKILLS_DIR = join(ROOT, ".pi", "skills");

/**
 * The repo-local skills, and nothing else, in the project skills dir.
 * Sorted, because `skillDirs()` sorts. `pi-sdk-reverify` joined in #105;
 * `model-catalog-facts` joined with the AGENTS slim-down (catalog rules moved
 * out of AGENTS.md into a skill + docs/api-facts/).
 */
const EXPECTED_SKILLS = [
	"model-catalog-facts",
	"performance-patterns",
	"pi-sdk-reverify",
	"typescript-patterns",
] as const;

/** The measured issues the performance port must cite by number. */
const CITED_ISSUES = [63, 64, 65, 66, 67, 68, 69, 77] as const;

function read(relative: string): string {
	return readFileSync(join(ROOT, relative), "utf8");
}

function skillDirs(): string[] {
	if (!existsSync(SKILLS_DIR)) return [];
	return readdirSync(SKILLS_DIR)
		.filter((name) => statSync(join(SKILLS_DIR, name)).isDirectory())
		.sort();
}

function skillFiles(dir: string): string[] {
	const out: string[] = [];
	const walk = (current: string): void => {
		for (const entry of readdirSync(current, { withFileTypes: true })) {
			const full = join(current, entry.name);
			if (entry.isDirectory()) walk(full);
			else if (entry.name.endsWith(".md")) out.push(full);
		}
	};
	walk(join(SKILLS_DIR, dir));
	return out.sort();
}

/** Frontmatter between the first pair of `---` fences, folded blocks included. */
function frontmatter(text: string): Map<string, string> {
	const fields = new Map<string, string>();
	const match = /^---\n([\s\S]*?)\n---/.exec(text);
	if (match === null) return fields;
	let current: string | null = null;
	for (const line of match[1]?.split("\n") ?? []) {
		const declared = /^([A-Za-z_][A-Za-z0-9_-]*):[ \t]*(.*)$/.exec(line);
		if (declared !== null) {
			current = declared[1] ?? null;
			if (current !== null) fields.set(current, (declared[2] ?? "").trim());
			continue;
		}
		if (current !== null && line.trim() !== "") fields.set(current, `${fields.get(current) ?? ""} ${line.trim()}`);
	}
	for (const [key, value] of fields) {
		fields.set(
			key,
			value
				.replace(/^[>|][-+]?\s*/, "")
				.replace(/\s+/g, " ")
				.trim(),
		);
	}
	return fields;
}

describe("issue #70 — repo-local skills", () => {
	test("the project skills directory carries exactly the repo-local skills", () => {
		expect(skillDirs()).toEqual([...EXPECTED_SKILLS]);
	});

	test("each skill carries a valid SKILL.md for the project location", () => {
		for (const dir of EXPECTED_SKILLS) {
			const file = join(SKILLS_DIR, dir, "SKILL.md");
			expect(existsSync(file)).toBe(true);
			const fields = frontmatter(readFileSync(file, "utf8"));
			const name = fields.get("name") ?? "";
			const description = fields.get("description") ?? "";
			// A skill without a description is not loaded by pi at all.
			expect(name).toBe(dir);
			expect(name).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
			expect(description.length).toBeGreaterThan(0);
			expect(description.length).toBeLessThanOrEqual(1024);
			// SL-02: a tag in the description is a host-parser hazard, not formatting.
			expect(description).not.toMatch(/<[A-Za-z/]/);
		}
	});

	test("every relative link inside a skill resolves", () => {
		const broken: string[] = [];
		for (const dir of EXPECTED_SKILLS) {
			for (const file of skillFiles(dir)) {
				const text = readFileSync(file, "utf8");
				for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
					const target = match[1] ?? "";
					if (target === "" || /^https?:/u.test(target) || target.startsWith("#")) continue;
					if (!existsSync(resolve(dirname(file), target))) broken.push(`${file} -> ${target}`);
				}
			}
		}
		expect(broken).toEqual([]);
	});

	test("the repo-local skills stay unshipped; only the thin nan-feedback package skill is published", () => {
		const pkg = JSON.parse(read("package.json")) as {
			files?: string[];
			pi?: { skills?: unknown };
		};
		expect(pkg.files ?? []).not.toContain(".pi/");
		expect((pkg.files ?? []).some((entry) => entry.startsWith(".pi"))).toBe(false);
		// Issue #119 publishes exactly the thin nan-feedback skill; the
		// repo-local skills in .pi/skills remain project-only.
		expect(pkg.pi?.skills).toEqual(["./skills/nan-feedback"]);
		expect(pkg.files ?? []).toContain("skills/");
		const published = readdirSync(join(ROOT, "skills")).sort();
		expect(published).toEqual(["nan-feedback"]);
		expect(existsSync(join(ROOT, "skills", "nan-feedback", "SKILL.md"))).toBe(true);
	});

	test("the performance port cites this repository's measured issues and figures", () => {
		const text = EXPECTED_SKILLS.map((dir) =>
			skillFiles(dir)
				.map((file) => readFileSync(file, "utf8"))
				.join("\n"),
		).join("\n");

		for (const issue of CITED_ISSUES) expect(text).toContain(`#${issue}`);
		// The figures are the provenance: an invented number would replace them.
		expect(text).toContain("185.6 → 46.9 ms");
		expect(text).toContain("689 → 211 ms");
		expect(text).toContain("253–1003 ms");
		expect(text).toContain("0.30–0.52");
		expect(text).toContain("~190 ms → ~1 ms");
	});

	test("the re-verify skill codifies the release procedure, not a verdict", () => {
		const text = skillFiles("pi-sdk-reverify")
			.map((file) => readFileSync(file, "utf8"))
			.join("\n");
		// The ten layers of issue #105 §B.2, each as a heading or a named step.
		for (const layer of [
			"Resolve the release",
			"Tarball diff on the consumed surface",
			"mid-conversation probe trigger",
			"pi-ai loader contract",
			"Extension API and compat surface",
			"Empirical gate",
			"Breaking changes",
			"Version decision",
			"Adoption checklist",
			"Record",
		]) {
			expect(text).toContain(layer);
		}
		// The proactive posture (§B.3): three lists, never a binary verdict.
		for (const list of ["Adopt now", "Adopt later", "Not applicable"]) expect(text).toContain(list);
		// The capability sweep (§B.4) and its canonical datum.
		expect(text).toContain("NaN capability sweep");
		expect(text).toContain("references/CONSUMED_SURFACE.md");
		expect(text).toContain("supportsThinkingTokenBudget");
		// Probe trigger #1 is named by file so the reader checks it, not guesses.
		expect(text).toContain("utils/transcript.js");
		expect(text).toContain("api/openai-completions.js");
		// The screen/probe receipt the skill itself names must exist (repo-layout
		// proves the path; this asserts the instruction is present at all).
		expect(text).toContain("bench/issue-70-skills-perf-ts/probe.ts");
	});

	test("the TypeScript port is grounded in this repository's two contract files", () => {
		const text = skillFiles("typescript-patterns")
			.map((file) => readFileSync(file, "utf8"))
			.join("\n");
		expect(text).toContain("src/model-facts-core.ts");
		expect(text).toContain("scripts/manual-overrides.ts");
		// The issue's own rule: type-level tricks stay out of the runtime checks.
		expect(text).toContain("validateDeclaration");
	});

	test("the web-centric half of the upstream skills was not ported", () => {
		const text = EXPECTED_SKILLS.map((dir) =>
			skillFiles(dir)
				.map((file) => readFileSync(file, "utf8"))
				.join("\n"),
		).join("\n");
		// Non-vacuity: an empty skills tree would make every absence check pass.
		expect(text.length).toBeGreaterThan(4000);
		for (const dropped of ["Core Web Vitals", "FinalizationRegistry", "WeakRef", "object pooling", "Object pooling"]) {
			expect(text).not.toContain(dropped);
		}
	});

	test("AGENTS.md points a contributor at the skills", () => {
		const agents = read("AGENTS.md");
		expect(agents).toContain(".pi/skills/performance-patterns");
		expect(agents).toContain(".pi/skills/typescript-patterns");
		expect(agents).toContain("issue #70");
	});
});
