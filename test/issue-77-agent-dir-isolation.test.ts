/**
 * Regression corpus — issue #77 (suite isolation).
 * https://github.com/gtrabanco/pi-nan-provider/issues/77
 *
 * The wire suites build the real provider with no sink options, so the default
 * file sinks resolved `getAgentDir()` and appended **fake evidence rows into the
 * developer's own sidecars** (`nan-http-attempts.jsonl`,
 * `nan-response-rays.jsonl`). That polluted real evidence and made every suite
 * pay the sink's file cost on the maintainer's 50 000-line files.
 *
 * `test/agent-dir-isolation.ts` is preloaded by `bunfig.toml`: it points
 * `PI_CODING_AGENT_DIR` at a per-process temp dir (pi reads that env var on
 * every `getAgentDir()` call) and removes the dir on exit. Suites that clear the
 * variable as cleanup keep resolving inside the isolation instead of falling back
 * to the developer's real agent dir.
 */

import { describe, expect, test } from "bun:test";
import { existsSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { AGENT_DIR_ISOLATION_PREFIX, createIsolatedAgentDir, isolatedAgentDir } from "./agent-dir-isolation.ts";

const REPO_ROOT = join(import.meta.dir, "..");
const REAL_AGENT_DIR = join(homedir(), ".pi", "agent");
const REAL_SIDECARS = [
	"nan-http-attempts.jsonl",
	"nan-response-rays.jsonl",
	"nan-cache-anomalies.jsonl",
	"nan-mid-convo-system.jsonl",
];

function stamp(name: string): string {
	const path = join(REAL_AGENT_DIR, name);
	if (!existsSync(path)) return `${name}: absent`;
	const stats = statSync(path);
	return `${name}: ${stats.size}:${stats.mtimeMs}`;
}

function realSidecarStamps(): Array<string> {
	return REAL_SIDECARS.map(stamp);
}

describe("issue #77 — the suite owns its agent dir", () => {
	test("the isolation is a stable temp dir, never the developer's real one", () => {
		const dir = isolatedAgentDir();
		expect(isolatedAgentDir()).toBe(dir);
		expect(dirname(dir)).toBe(tmpdir());
		expect(basename(dir).startsWith(AGENT_DIR_ISOLATION_PREFIX)).toBe(true);
		expect(existsSync(dir)).toBe(true);
		expect(dir).not.toBe(REAL_AGENT_DIR);
	});

	test("pi resolves its agent dir through the isolated variable", () => {
		const previous = process.env.PI_CODING_AGENT_DIR;
		const isolation = createIsolatedAgentDir();
		try {
			process.env.PI_CODING_AGENT_DIR = isolation.dir;
			expect(getAgentDir()).toBe(isolation.dir);
		} finally {
			if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
			else process.env.PI_CODING_AGENT_DIR = previous;
			isolation.cleanup();
		}
	});

	test("clearing the variable as cleanup still resolves inside the isolation", () => {
		delete process.env.PI_CODING_AGENT_DIR;
		const resolved = getAgentDir();
		expect(resolved).toBe(isolatedAgentDir());
		expect(resolved).not.toBe(REAL_AGENT_DIR);
	});

	test("a created isolation is removable, so the preload can clean up on exit", () => {
		const isolation = createIsolatedAgentDir();
		try {
			expect(existsSync(isolation.dir)).toBe(true);
			expect(basename(isolation.dir).startsWith(AGENT_DIR_ISOLATION_PREFIX)).toBe(true);
		} finally {
			isolation.cleanup();
		}
		expect(existsSync(isolation.dir)).toBe(false);
	});

	test("a provider turn in a child process writes into the isolation, never the real sidecars", () => {
		const before = realSidecarStamps();
		const child = spawnSync("bun", ["--preload", "./test/agent-dir-isolation.ts", "./test/fixtures/nan-wire-turn.ts"], {
			cwd: REPO_ROOT,
			encoding: "utf8",
		});
		expect({ status: child.status, stderr: child.stderr }).toEqual({ status: 0, stderr: "" });

		const reported = JSON.parse(child.stdout.trim().split("\n").at(-1)!) as { agentDir: string };
		expect(dirname(reported.agentDir)).toBe(tmpdir());
		expect(basename(reported.agentDir).startsWith(AGENT_DIR_ISOLATION_PREFIX)).toBe(true);
		expect(reported.agentDir).not.toBe(REAL_AGENT_DIR);
		expect(realSidecarStamps()).toEqual(before);
	});
});
