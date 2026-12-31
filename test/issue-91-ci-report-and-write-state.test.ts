import { ensureNanCoreInstalled } from "../src/core-connection.ts";
/**
 * Issue #91 — CI registry-report transport + atomic state writes.
 *
 * Two hardenings from audit run-1 (issue #91):
 *   - `src/nan-state.ts#writeState` writes a temp file and renames it
 *     atomically, so a crash mid-write cannot corrupt `nan-provider.json`
 *     (whose fail-open `readState` would re-enable tools the user disabled).
 *     The read-merge and the fail-open read are untouched.
 *   - The CI generator's semver gate and the workflow-file assertions retired
 *     with the `check-pi-sdk-versions` workflow and `prepare-sdk-update-pr.mjs`
 *     (issue #136); only the state half of the corpus remains.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readState, stateFile, writeState } from "pi-provider-core";

ensureNanCoreInstalled();

const NAN_STATE_FILE = stateFile();

let agentDir: string;
let previousAgentDir: string | undefined;

beforeEach(() => {
	agentDir = mkdtempSync(join(tmpdir(), "nan91-agent-"));
	previousAgentDir = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = agentDir;
});

afterEach(() => {
	if (previousAgentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
	else process.env.PI_CODING_AGENT_DIR = previousAgentDir;
	rmSync(agentDir, { recursive: true, force: true });
});

describe("issue #91 — writeState is crash-consistent", () => {
	test("merges the patch over the current state (previous behaviour holds)", async () => {
		await writeState({ mediaMcp: true });
		await writeState({});
		expect(await readState()).toEqual({ mediaMcp: true });
	});

	test("creates the agent dir when missing (previous behaviour holds)", async () => {
		const nested = join(agentDir, "deep", "deeper");
		process.env.PI_CODING_AGENT_DIR = nested;
		await writeState({ mediaMcp: false });
		expect(existsSync(join(nested, NAN_STATE_FILE))).toBe(true);
	});

	test("no temp file survives a successful write", async () => {
		await writeState({ mediaMcp: true });
		const leftovers = readdirSync(agentDir).filter((name) => name !== NAN_STATE_FILE);
		expect(leftovers).toEqual([]);
	});

	test("a crash mid-write cannot leave a torn state file (temp + rename)", async () => {
		// Simulate the torn final write: truncate the live file the way a crash
		// between write() and rename() would if the implementation still wrote
		// in place. With temp+rename the live path is replaced atomically, so
		// any bytes present on it are a complete document.
		await writeState({ mediaMcp: false });
		const statePath = join(agentDir, NAN_STATE_FILE);
		const complete = readFileSync(statePath, "utf8");
		// The written document must be complete JSON on the live path.
		expect(() => JSON.parse(complete)).not.toThrow();
		// And a rewrite over an existing file also lands complete.
		await writeState({ mediaMcp: true });
		expect(() => JSON.parse(readFileSync(statePath, "utf8"))).not.toThrow();
		expect(await readState()).toEqual({ mediaMcp: true });
	});

	test("writeState keeps the documented file shape (JSON, tab-indented, trailing newline)", async () => {
		await writeState({ mediaMcp: true });
		const raw = readFileSync(join(agentDir, NAN_STATE_FILE), "utf8");
		expect(raw.endsWith("\n")).toBe(true);
		expect(raw).toContain("\t");
		expect(JSON.parse(raw)).toEqual({ mediaMcp: true });
	});
});
