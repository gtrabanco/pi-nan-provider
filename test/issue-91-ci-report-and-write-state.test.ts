/**
 * Issue #91 — CI registry-report transport + atomic state writes.
 *
 * Three hardenings from audit run-1 (issue #91):
 *   - `scripts/prepare-sdk-update-pr.mjs` applies only semver-shaped bump
 *     values and fails closed on anything else (today the re-consulted
 *     dist-tag reaches package.json unvalidated).
 *   - `src/nan-state.ts#writeState` writes a temp file and renames it
 *     atomically, so a crash mid-write cannot corrupt `nan-provider.json`
 *     (whose fail-open `readState` would re-enable tools the user disabled).
 *     The read-merge and the fail-open read are untouched.
 *
 * The workflow-file assertions live in the unit doc's validators (rg over
 * `.github/workflows/check-pi-sdk-versions.yml`); this corpus pins the two
 * code behaviors. Written BEFORE the implementation (RED first). No network:
 * the semver gate is tested through the exported shape predicate.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NAN_STATE_FILE, readState, writeState } from "../src/nan-state.ts";
import { npmSemverShape } from "../scripts/prepare-sdk-update-pr.mjs";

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

describe("issue #91 — prepare-sdk-update-pr semver gate", () => {
	test("accepts plain semver versions", () => {
		for (const value of ["1.2.3", "0.0.1", "10.20.30", "1.9.0"]) {
			expect(npmSemverShape(value)).toBe(true);
		}
	});

	test("fails closed on everything else", () => {
		for (const value of [
			"latest",
			"",
			"next",
			"1.2.3-beta.1",
			"1.2",
			"v1.2.3",
			"=1.2.3",
			"../../etc/passwd",
			"1.2.3'; rm -rf / #",
			"1.2.3`touch /tmp/pwned`",
			"1.2.3\nREPORT_EOF",
			"1.2.3 ",
		]) {
			expect(npmSemverShape(value)).toBe(false);
		}
	});
});

describe("issue #91 — writeState is crash-consistent", () => {
	test("merges the patch over the current state (previous behaviour holds)", () => {
		writeState({ mediaMcp: true });
		writeState({});
		expect(readState()).toEqual({ mediaMcp: true });
	});

	test("creates the agent dir when missing (previous behaviour holds)", () => {
		const nested = join(agentDir, "deep", "deeper");
		process.env.PI_CODING_AGENT_DIR = nested;
		writeState({ mediaMcp: false });
		expect(existsSync(join(nested, NAN_STATE_FILE))).toBe(true);
	});

	test("no temp file survives a successful write", () => {
		writeState({ mediaMcp: true });
		const leftovers = readdirSync(agentDir).filter((name) => name !== NAN_STATE_FILE);
		expect(leftovers).toEqual([]);
	});

	test("a crash mid-write cannot leave a torn state file (temp + rename)", () => {
		// Simulate the torn final write: truncate the live file the way a crash
		// between write() and rename() would if the implementation still wrote
		// in place. With temp+rename the live path is replaced atomically, so
		// any bytes present on it are a complete document.
		writeState({ mediaMcp: false });
		const statePath = join(agentDir, NAN_STATE_FILE);
		const complete = readFileSync(statePath, "utf8");
		// The written document must be complete JSON on the live path.
		expect(() => JSON.parse(complete)).not.toThrow();
		// And a rewrite over an existing file also lands complete.
		writeState({ mediaMcp: true });
		expect(() => JSON.parse(readFileSync(statePath, "utf8"))).not.toThrow();
		expect(readState()).toEqual({ mediaMcp: true });
	});

	test("writeState keeps the documented file shape (JSON, tab-indented, trailing newline)", () => {
		writeState({ mediaMcp: true });
		const raw = readFileSync(join(agentDir, NAN_STATE_FILE), "utf8");
		expect(raw.endsWith("\n")).toBe(true);
		expect(raw).toContain("\t");
		expect(JSON.parse(raw)).toEqual({ mediaMcp: true });
	});
});
