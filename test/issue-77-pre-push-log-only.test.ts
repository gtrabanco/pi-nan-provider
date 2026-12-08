/**
 * Regression corpus — issue #77 + owner addendum (S2).
 * https://github.com/gtrabanco/pi-nan-provider/issues/77
 *
 * The pre-push gate mirrors CI locally: catalog regeneration, the full suite and
 * the typecheck. That cost is right for a code push and pointed at nothing for a
 * `/log-session` push, which only appends `docs/LOGS.md` (this repository tracks
 * no other file under `docs/`). The gate now reads the refs git hands the hook
 * on stdin and skips only when every changed path of every pushed range is a log
 * path; anything else — a code change, a new remote branch, an object the local
 * repo does not have, a ref deletion — keeps the full gate.
 *
 * The hook is exercised for real against one scratch repository (no
 * `package.json`), so a gate that runs fails loudly at `generate-models` and a
 * skipped gate exits 0. That makes each case decisive.
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const ZERO_SHA = "0".repeat(40);
const HOOK = join(import.meta.dir, "..", ".githooks", "pre-push");

function git(cwd: string, args: Array<string>): string {
	const result = spawnSync("git", args, { cwd, encoding: "utf8" });
	if (result.status !== 0) {
		throw new Error(`git ${args.join(" ")} failed (${result.status}): ${result.stderr}`);
	}
	return result.stdout.trim();
}

interface HookResult {
	status: number | null;
	output: string;
}

function runHook(cwd: string, refs: string): HookResult {
	const result = spawnSync("sh", [HOOK], { cwd, input: refs, encoding: "utf8" });
	return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

let repo: { root: string; work: string };

function commit(files: Record<string, string>, message: string): string {
	for (const [path, content] of Object.entries(files)) {
		const target = join(repo.work, path);
		mkdirSync(join(target, ".."), { recursive: true });
		writeFileSync(target, content);
	}
	git(repo.work, ["add", "-A"]);
	// `--no-gpg-sign`: the global `commit.gpgsign` makes each fixture commit pay
	// the signing cost (425 ms vs 14 ms measured here) for a signature no
	// assertion reads, and on a host whose key is locked the very same config
	// would fail the corpus. The ranges, the paths and the hook stay identical.
	git(repo.work, ["commit", "-q", "--no-gpg-sign", "-m", message]);
	return git(repo.work, ["rev-parse", "HEAD"]);
}

function head(): string {
	return git(repo.work, ["rev-parse", "HEAD"]);
}

function hook(refs: string): HookResult {
	return runHook(repo.work, refs);
}

beforeAll(() => {
	const root = mkdtempSync(join(tmpdir(), "nan77-push-"));
	const work = join(root, "work");
	mkdirSync(work);
	git(root, ["init", "--bare", "-q", join(root, "remote.git")]);
	git(work, ["init", "-q", "-b", "main"]);
	git(work, ["config", "user.email", "test@example.com"]);
	git(work, ["config", "user.name", "test"]);
	git(work, ["remote", "add", "origin", join(root, "remote.git")]);
	repo = { root, work };

	const base = commit({ "src/code.ts": "export const one = 1;\n", "docs/LOGS.md": "# Log\n" }, "base");
	git(repo.work, ["push", "-q", "origin", "main"]);
	expect(base).toHaveLength(40);
});

afterAll(() => {
	rmSync(repo.root, { recursive: true, force: true });
});

describe("issue #77 — log-only push skips the gate", () => {
	test("a push that only appends docs/LOGS.md exits 0 without running the checks", () => {
		const base = head();
		const next = commit({ "docs/LOGS.md": "# Log\n\n- session entry\n" }, "docs(log): session entry");
		const { status, output } = hook(`refs/heads/main ${next} refs/heads/main ${base}\n`);

		expect({ status, output }).toEqual({ status: 0, output: expect.stringContaining("log-only") });
		expect(output).not.toContain("generate-models");
	});

	test("a multi-ref push whose ranges are all log paths also skips", () => {
		const base = head();
		const next = commit({ "docs/LOGS.md": "# Log\n\n- second entry\n" }, "docs(log): second entry");
		const refs =
			`refs/heads/main ${next} refs/heads/main ${base}\n` + `refs/heads/journal ${next} refs/heads/journal ${base}\n`;
		const { status, output } = hook(refs);

		expect({ status, output }).toEqual({ status: 0, output: expect.stringContaining("log-only") });
	});
});

describe("issue #77 — code push runs the full gate", () => {
	test("a source change in the pushed range runs catalog + tests + typecheck", () => {
		const base = head();
		const next = commit({ "src/code.ts": "export const one = 2;\n" }, "feat: change");
		const { status, output } = hook(`refs/heads/main ${next} refs/heads/main ${base}\n`);

		expect(status).not.toBe(0);
		expect(output).toContain("generate-models");
		expect(output).not.toContain("log-only");
	});
});

describe("issue #77 — non-log push runs the gate", () => {
	test("a log commit mixed with a source change in one range still runs the gate", () => {
		const base = head();
		commit({ "docs/LOGS.md": "# Log\n\n- entry\n" }, "docs(log): entry");
		const next = commit({ "src/code.ts": "export const one = 3;\n" }, "feat: change");
		const { status } = hook(`refs/heads/main ${next} refs/heads/main ${base}\n`);

		expect(status).not.toBe(0);
	});
});

describe("issue #77 — undecidable range runs the gate", () => {
	test("a new remote branch (zero remote sha) runs the gate even when the commit only touches the log", () => {
		const next = commit({ "docs/LOGS.md": "# Log\n\n- feature entry\n" }, "docs(log): feature entry");
		const { status, output } = hook(`refs/heads/feature ${next} refs/heads/feature ${ZERO_SHA}\n`);

		expect(status).not.toBe(0);
		expect(output).toContain("generate-models");
	});

	test("an unknown remote object runs the gate instead of guessing", () => {
		const { status } = hook(`refs/heads/main ${head()} refs/heads/main ${"1".repeat(40)}\n`);
		expect(status).not.toBe(0);
	});

	test("a ref deletion runs the gate", () => {
		const { status } = hook(`(delete) ${ZERO_SHA} refs/heads/main ${head()}\n`);
		expect(status).not.toBe(0);
	});

	test("an empty ref list (a manual run with no pairs on stdin) runs the gate", () => {
		// What a terminal invocation produces: the hook must not block in `cat`,
		// and an empty list proves nothing, so the full gate runs.
		const { status, output } = hook("");
		expect(status).not.toBe(0);
		expect(output).toContain("generate-models");
	});
});
