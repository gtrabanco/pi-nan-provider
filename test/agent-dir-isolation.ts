/**
 * Agent-dir isolation for the test suite (preloaded via `bunfig.toml`, issue
 * #77). https://github.com/gtrabanco/pi-nan-provider/issues/77
 *
 * The wire suites build the real provider with no sink options, so the default
 * file sinks resolve `getAgentDir()` and append evidence rows. Without this
 * preload they land in the developer's own `~/.pi/agent/` sidecars — fake rows in
 * real evidence — and every suite pays the file's cost (a full 50 000-line
 * sidecar used to rewrite itself on every record).
 *
 * `PI_CODING_AGENT_DIR` is read by pi on every `getAgentDir()` call, so pointing
 * it at a per-process temp dir isolates every default path without touching
 * `src/`.
 *
 * Deleting the variable must not escape the isolation: suites clear it as
 * cleanup (issue #35's `afterEach`, the MCP host test), and the fallback would
 * be the developer's real agent dir. The env guard below keeps the isolation as
 * the fallback, so a cleared variable still resolves inside the temp dir, while
 * an explicit `process.env.PI_CODING_AGENT_DIR = <scratch>` from a test keeps
 * working.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const AGENT_DIR_ISOLATION_PREFIX = "pi-nan-agent-";

const AGENT_DIR_ENV = "PI_CODING_AGENT_DIR";

export interface AgentDirIsolation {
	dir: string;
	cleanup: () => void;
}

/** A fresh temp dir that stands in for pi's agent dir, removable on demand. */
export function createIsolatedAgentDir(): AgentDirIsolation {
	const dir = mkdtempSync(join(tmpdir(), AGENT_DIR_ISOLATION_PREFIX));
	return {
		dir,
		cleanup: () => {
			try {
				rmSync(dir, { recursive: true, force: true });
			} catch {
				// Best-effort: a leftover temp dir must never fail the suite.
			}
		},
	};
}

let isolation: AgentDirIsolation | undefined;

/** The process-wide isolated agent dir, created on first use and removed on exit. */
export function isolatedAgentDir(): string {
	if (!isolation) {
		isolation = createIsolatedAgentDir();
		process.env[AGENT_DIR_ENV] = isolation.dir;
		process.on("exit", () => isolation?.cleanup());
	}
	return isolation.dir;
}

function installFallbackGuard(fallback: () => string): void {
	const target = process.env;
	process.env = new Proxy(target, {
		get(env, key) {
			if (key === AGENT_DIR_ENV) {
				const current = Reflect.get(env, key) as string | undefined;
				return current ?? fallback();
			}
			return Reflect.get(env, key);
		},
		set(env, key, value) {
			Reflect.set(env, key, value);
			return true;
		},
		// A suite that clears the variable as cleanup must not fall back to the
		// developer's real agent dir: the isolation is restored instead.
		deleteProperty(env, key) {
			if (key === AGENT_DIR_ENV) {
				Reflect.set(env, key, fallback());
				return true;
			}
			return Reflect.deleteProperty(env, key);
		},
		has(env, key) {
			if (key === AGENT_DIR_ENV) return true;
			return Reflect.has(env, key);
		},
	});
}

isolatedAgentDir();
installFallbackGuard(() => isolatedAgentDir());
