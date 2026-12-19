#!/usr/bin/env bun
/**
 * Release stamp — lightweight changesets (owner decision, 2026-12-17).
 *
 * Consumes every pending `.changesets/*.md` fragment, stamps `CHANGELOG.md`
 * and bumps `package.json`. CI publishes only when the version differs from
 * npm, so this is the only command that ever moves the version.
 *
 * Version decision (AGENTS.md policy):
 *   (no flags)         PATCH (+0.0.1) — the package's own cadence
 *   --auto             infer MAJOR/MINOR/PATCH from the fragment types:
 *                      any breaking -> MAJOR; else any feature -> MINOR;
 *                      else PATCH. Explicit flags always win.
 *   --pi-align x.y.z   MAJOR.MINOR = pi's release line, PATCH = 0; use only
 *                      after re-verifying against that pi release
 *   --breaking         MAJOR +1, MINOR.PATCH = 0
 *   --version x.y.z    forced explicit version (owner override, 2026-12-17);
 *                      must be semver and strictly exceed the current one
 *   --date YYYY-MM-DD  override the changelog stamp (default: today, UTC)
 *   --dry-run          print the decision and the changelog body, write nothing
 */
import { parseArgs } from "node:util";
import { join } from "node:path";
import {
  collectFragments,
  decideVersion,
  stampChangelogAndPackage,
} from "./release-changesets.ts";
import { readFileSync } from "node:fs";

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    "confirm-pi-align": { type: "boolean", default: false },
    "pi-align": { type: "string" },
    breaking: { type: "boolean", default: false },
    auto: { type: "boolean", default: false },
    version: { type: "string" },
    date: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
  strict: true,
});

const root = join(import.meta.dir, "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  version: string;
};
const fragments = collectFragments(join(root, ".changesets"));

const decision = decideVersion(pkg.version, {
  piAlign: values["pi-align"],
  breaking: values.breaking,
  auto: values.auto,
  fragments,
  forced: values.version,
});

// An empty PATCH release has nothing to stamp and would silently waste a
// published version; only a forced version or an explicit mode may proceed
// without fragments (owner override path, CI "skip_changesets"/"--version").
// --auto must also refuse: inferring from zero fragments is a silent PATCH.
if (
  fragments.length === 0 &&
  (decision.mode === "patch" || decision.mode === "auto")
) {
  console.error(
    "release: no pending changesets — nothing to stamp for a PATCH release.",
  );
  console.error(
    "  Leave a fragment with `bun run changeset ...`, or force a version with --version.",
  );
  process.exit(1);
}

const modeNote =
  decision.mode === "pi-align"
    ? `pi-align: MAJOR.MINOR follow pi ${decision.piVersion}; re-verify against that release BEFORE publishing`
    : decision.mode === "breaking"
      ? "breaking: MAJOR bump"
      : decision.mode === "forced"
        ? "forced by --version (owner override)"
        : decision.mode === "auto"
          ? "auto: inferred from the fragment types"
          : "patch cadence";

console.log(`release: ${fragments.length} pending fragment(s)`);
console.log(`release: v${pkg.version} -> v${decision.version} (${modeNote})`);
for (const fragment of fragments)
  console.log(`  - [${fragment.type}] ${fragment.summary}`);

if (values["dry-run"]) {
  console.log("release: dry-run, nothing written");
  process.exit(0);
}

if (
  values["pi-align"] !== undefined &&
  decision.mode === "pi-align" &&
  !values["confirm-pi-align"]
) {
  console.error(
    "release: refuse-by-default. A pi realignment must be confirmed for THIS pi release:",
  );
  console.error(
    "  re-run with --confirm-pi-align after the re-verification gate is green.",
  );
  process.exit(1);
}

const dateRe = /^\d{4}-\d{2}-\d{2}$/;
if (values.date !== undefined && !dateRe.test(values.date)) {
  console.error(`release: --date ${values.date} is not YYYY-MM-DD`);
  process.exit(1);
}

const { consumed } = stampChangelogAndPackage(
  root,
  decision.version,
  {},
  values.date ?? new Date().toISOString().slice(0, 10),
);

console.log(
  `release: stamped CHANGELOG.md with ${consumed.length} fragment(s)`,
);
console.log(`release: package.json -> ${decision.version}`);
console.log(
  "release: next steps — update both README version badges, run `bun run fmt`, commit, push (pre-push gate) and let CI publish.",
);
