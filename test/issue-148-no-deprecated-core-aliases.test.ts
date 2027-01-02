import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * No deprecated pi-provider-core exports in src/ (issue #148 re-scope, 2027-01-02).
 *
 * pi-provider-core 1.12.3 marks every legacy provider-named export as an
 * `@deprecated` alias of its canonical twin, expiring "the minute a consumed
 * symbol requires it". Consuming only canonical names keeps every future core
 * release auto-pin-safe. This guard fails when src/ binds one of the
 * deprecated aliases from the core module, so the adoption decision can never
 * silently rot. Repo-local helpers that merely share a name (gpu/cli.ts' local
 * regex parser, the provider-factory wrapper) are this package's own code and
 * are not core imports.
 */

const DEPRECATED_NAMES = [
	"createNanCompatibleProvider",
	"NanCompatibleProviderOptions",
	"NAN_COMPAT_API",
	"NanChatApi",
	"fetchNanCompatibleModels",
	"validateNanImageSize",
	"resolveNanImageSize",
	"CreateNanImagesApiOptions",
	"isGenericNanBadRequest",
	"parseNanCliVersion",
	"loadQdiv0Config",
	"parseQdiv0Config",
	"QDIV0_CONFIG_FILE",
	"configFileName",
	"withQdiv0PlatformFeatures",
	"registerQdiv0AutoRouter",
	"resolveNanApiKey",
];

/**
 * The core-module binding set of one file: names bound by any
 * `import ... from "pi-provider-core"` / `export ... from "pi-provider-core"`.
 * Re-exports through a repo-local module (e.g. index.ts re-exporting the
 * provider-factory wrapper) do not count — the name must come from the core
 * module itself to be a deprecated consumption.
 */
function coreModuleBindings(text: string): Set<string> {
	const bindings = new Set<string>();
	for (const match of text.matchAll(
		/(?:import|export)\s*(?:type\s*)?\{([^}]*)\}\s*from\s*"pi-provider-core(?:\/[^"]*)?"/g,
	)) {
		for (const raw of match[1]!.split(",")) {
			const cleaned = raw.trim().replace(/^type\s+/, "");
			if (!cleaned) continue;
			const name = cleaned.split(/\s+as\s+/)[0]!.trim();
			if (name) bindings.add(name);
		}
	}
	return bindings;
}

function tsFiles(dir: string): string[] {
	const out: string[] = [];
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) out.push(...tsFiles(p));
		else if (name.endsWith(".ts")) out.push(p);
	}
	return out;
}

describe("core deprecated-alias guard (issue #148 re-scope)", () => {
	test("src/ binds none of pi-provider-core's deprecated aliases from the core module", () => {
		const offenders: string[] = [];
		for (const file of tsFiles("src")) {
			const text = readFileSync(file, "utf8");
			const bound = coreModuleBindings(text);
			for (const name of DEPRECATED_NAMES) {
				if (bound.has(name)) offenders.push(`${file}: ${name}`);
			}
		}
		expect(offenders).toEqual([]);
	});
});
