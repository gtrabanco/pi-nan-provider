/**
 * Contract check for issue #94: `typebox` must be declared by this package
 * (devDependencies, pinned to the exact version pi pins) instead of riding
 * transitively through `@earendil-works/pi-coding-agent`.
 *
 * What this pins:
 *   - the declaration exists and carries the exact pin pi uses, so the
 *     own-tree copy and the host copy are the same version;
 *   - the specifier resolves from this package's own tree (own declaration,
 *     not a foreign hoist);
 *   - the schema surface the tools build with is intact.
 *
 * pi's loader aliases bare `typebox` for extensions on every runtime
 * (VIRTUAL_MODULES in Bun/binary/source, jiti aliases in dist-Node), so the
 * declaration is a packaging-hygiene contract for the two surfaces that
 * resolve from this package's own tree — `tsc` and this suite — not a
 * runtime dependency on the installed copy.
 */

import { describe, expect, test } from "bun:test";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const pkgRoot = join(import.meta.dir, "..");

describe("issue #94 — typebox is declared by this package", () => {
	test("devDependencies declares typebox pinned to the exact version pi pins", () => {
		const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
			devDependencies?: Record<string, string>;
		};
		expect(pkg.devDependencies?.typebox).toBe("1.3.27");
	});

	test("the specifier resolves into this package's own dependency tree", () => {
		const resolved = require.resolve("typebox");
		expect(resolved).toContain(`${pkgRoot.replace(/\\/g, "/")}/node_modules/typebox`);
	});

	test("the installed copy is the version the declaration pins", () => {
		const installed = JSON.parse(
			readFileSync(join(pkgRoot, "node_modules", "typebox", "package.json"), "utf8"),
		) as { version: string };
		expect(installed.version).toBe("1.3.27");
	});

	test("the schema surface the tools build with is intact (previous behaviour holds)", async () => {
		const { Type } = await import("typebox");
		const schema = Type.Object({ file: Type.String() });
		expect(typeof schema).toBe("object");
		const { nanMediaTools } = await import("../src/nan-tool-defs.ts");
		expect(nanMediaTools().length).toBe(5);
	});
});
