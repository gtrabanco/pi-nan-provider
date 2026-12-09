/**
 * Issue #70 probe — the two facts the port rests on, re-derived instead of
 * recalled.
 *
 * 1. **Where pi 1.8.0 loads project skills from.** `loadSkills()` resolves the
 *    project directory as `<cwd>/<CONFIG_DIR_NAME>/skills` with `CONFIG_DIR_NAME
 *    = ".pi"`; a root `skills/` directory belongs to the package layout and is
 *    not loaded for a workspace. That is why the port lives in `.pi/skills/`,
 *    and why this file is the receipt rather than a paragraph of prose.
 * 2. **Whether the ported tree passes the workflow's eight-check skill screen**
 *    (`SL-01`…`SL-08`: hidden comment, frontmatter tag, invisible codepoint,
 *    unpinned URL, credential/exfiltration shape, backslash path, dated currency
 *    claim, frontmatter flow scalar) — the same engine `skills discover` runs
 *    before it offers a candidate.
 *
 * Run from the repository root:
 *
 *   bun bench/issue-70-skills-perf-ts/probe.ts
 *
 * The pi loader comes from the pinned `devDependencies` (1.8.0). The screen
 * engine lives in the installed agentic-workflow package; point
 * `AGENTIC_WORKFLOW_DIR` at its `src/` directory when the default guesses are
 * wrong. A missing screen engine is reported as `screen: skipped`, never as a
 * pass.
 */
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..", "..");

const PI_SKILLS = join(
	ROOT,
	"node_modules",
	"@earendil-works",
	"pi-coding-agent",
	"dist",
	"core",
	"skills.js",
);

const SCREEN_CANDIDATES = [
	process.env.AGENTIC_WORKFLOW_DIR,
	join(homedir(), ".pi", "agent", "npm", "node_modules", "@gtrabanco", "agentic-workflow", "src"),
	join(ROOT, "node_modules", "@gtrabanco", "agentic-workflow", "src"),
].filter((value): value is string => typeof value === "string" && value.length > 0);

const screenPath = SCREEN_CANDIDATES.map((dir) => join(dir, "skills", "screen.mjs")).find((file) =>
	existsSync(file),
);

if (!existsSync(PI_SKILLS)) {
	console.error(`probe: pi's skill loader is not installed at ${PI_SKILLS}`);
	process.exit(1);
}

const piSkills = (await import(`file://${PI_SKILLS}`)) as {
	loadSkills: (options: {
		cwd: string;
		agentDir: string;
		skillPaths: string[];
		includeDefaults: boolean;
	}) => { skills: { name: string; filePath: string }[]; diagnostics: { message: string }[] };
};

// `agentDir` is a scratch path on purpose: the probe answers about this
// repository's project skills, never about the user's global ones.
const loaded = piSkills.loadSkills({
	cwd: ROOT,
	agentDir: join(ROOT, "docs", "fix", "issue-70-skills-perf-ts", ".no-user-skills"),
	skillPaths: [],
	includeDefaults: true,
});

console.log(
	JSON.stringify(
		{
			root: ROOT,
			skills: loaded.skills.map((skill) => ({
				name: skill.name,
				filePath: skill.filePath.slice(ROOT.length + 1),
			})),
			diagnostics: loaded.diagnostics.map((diagnostic) => diagnostic.message),
		},
		null,
		2,
	),
);

if (screenPath === undefined) {
	console.log("screen: skipped (the agentic-workflow screen engine was not found; set AGENTIC_WORKFLOW_DIR)");
	process.exit(0);
}

const screen = (await import(`file://${screenPath}`)) as {
	screenCandidateTree: (input: { root: string }) => {
		files: string[];
		findings: { id: string; file: string; line: number; detail: string }[];
		verdict: string;
	};
};

const report = screen.screenCandidateTree({ root: ROOT });

console.log(
	JSON.stringify(
		{
			screen: {
				files: report.files,
				findings: report.findings,
				verdict: report.verdict,
			},
		},
		null,
		2,
	),
);

process.exit(report.verdict === "PASS" ? 0 : 1);
