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
 *
 * The last test attributes its rows instead of diffing file stamps: a live pi
 * session appends to the developer's real sidecars at any moment, so a
 * size/mtime comparison races a writer this suite does not own (it failed about
 * one full run in five here). The child announces a canary id, reports the rows
 * it wrote and where it wrote them, and the test scans the real sidecars for that
 * canary — foreign rows never carry it, so the check stays deterministic. It
 * carries an explicit 60 s timeout: the cold `bun` child legitimately needs
 * 3.1–4.4 s on a 6-core host (module graph + provider build), which sits under
 * Bun's 5 s per-test default and made the suite's own budget gate flake under
 * load (2026-12-11); the ceiling is sized to the slowest legitimate scheduler,
 * the assertions are about where rows land, never about time.
 */

import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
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

	test(
		"a provider turn in a child process writes into the isolation, never the real sidecars",
		() => {
			const child = spawnSync(
				"bun",
				["--preload", "./test/agent-dir-isolation.ts", "./test/fixtures/nan-wire-turn.ts"],
				{
					cwd: REPO_ROOT,
					encoding: "utf8",
				},
			);
			expect({ status: child.status, stderr: child.stderr }).toEqual({ status: 0, stderr: "" });

			const reported = JSON.parse(child.stdout.trim().split("\n").at(-1)!) as {
				agentDir: string;
				marker: string;
				attemptRows: number;
				rayRows: number;
				attemptMarker: boolean;
				rayMarker: boolean;
			};

			// The child resolved its agent dir inside the isolation, never the real one.
			expect(dirname(reported.agentDir)).toBe(tmpdir());
			expect(basename(reported.agentDir).startsWith(AGENT_DIR_ISOLATION_PREFIX)).toBe(true);
			expect(reported.agentDir).not.toBe(REAL_AGENT_DIR);

			// Positive half: this turn's two evidence rows really landed there.
			expect(reported.attemptRows).toBeGreaterThan(0);
			expect(reported.rayRows).toBeGreaterThan(0);
			expect(reported.attemptMarker).toBe(true);
			expect(reported.rayMarker).toBe(true);

			// Negative half: no row carrying this turn's canary exists in the
			// developer's real sidecars. Rows a live session appends never carry it,
			// so a concurrent writer cannot fail this check.
			for (const name of REAL_SIDECARS) {
				const path = join(REAL_AGENT_DIR, name);
				if (!existsSync(path)) continue;
				expect(readFileSync(path, "utf8")).not.toContain(reported.marker);
			}
		},
		{ timeout: 60_000 },
	);
});
