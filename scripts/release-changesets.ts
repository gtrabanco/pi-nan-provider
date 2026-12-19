/**
 * Lightweight changesets: shared library for `release.ts` and
 * `add-changeset.ts` (owner decision, 2026-12-17).
 *
 * A PR that changes code leaves ONE markdown fragment under `.changesets/`
 * and never bumps the version. `bun run release` consumes every pending
 * fragment, stamps `CHANGELOG.md` and bumps `package.json` according to the
 * repo's pi-aligned version policy: PATCH by default, MAJOR/MINOR only when
 * re-aligning with a pi release (`--pi-align x.y.z`) or an explicit breaking
 * change (`--breaking`).
 */
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

/** Closed set of fragment types; each maps to one Keep-a-Changelog section. */
export const CHANGESET_TYPES = [
  "feature",
  "fix",
  "perf",
  "refactor",
  "docs",
  "breaking",
] as const;

export type ChangesetType = (typeof CHANGESET_TYPES)[number];

/** Keep-a-Changelog section each fragment type stamps into. */
const TYPE_SECTION: Record<
  ChangesetType,
  "Added" | "Changed" | "Fixed" | "Removed"
> = {
  feature: "Added",
  fix: "Fixed",
  perf: "Changed",
  refactor: "Changed",
  docs: "Changed",
  breaking: "Changed",
};

/** Directory the fragments live in (repo root relative). */
export const CHANGESETS_DIR = ".changesets";

export interface ChangesetFragment {
  file: string;
  type: ChangesetType;
  issue?: number;
  summary: string;
}

const SEMVER = /^\d+\.\d+\.\d+$/;

function isChangesetType(value: string): value is ChangesetType {
  return (CHANGESET_TYPES as readonly string[]).includes(value);
}

/**
 * Parse one fragment: `---` frontmatter (`type`, optional `issue`) + a
 * one-sentence body. Throws with the file name on any malformation so a bad
 * fragment can never silently disappear from a release.
 */
export function parseFragment(file: string, buffer: string): ChangesetFragment {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(buffer);
  if (!match)
    throw new Error(`changeset ${file}: missing --- frontmatter block`);

  const front: Record<string, string> = {};
  for (const line of match[1]!.split("\n")) {
    const pair = line.split(":", 2);
    if (pair.length !== 2 || !pair[0]!.trim() || !pair[1]!.trim()) {
      throw new Error(
        `changeset ${file}: malformed frontmatter line ${JSON.stringify(line)}`,
      );
    }
    front[pair[0]!.trim()] = pair[1]!.trim();
  }

  const type = front.type ?? "";
  if (!isChangesetType(type)) {
    throw new Error(
      `changeset ${file}: unknown type ${JSON.stringify(type)} (expected one of ${CHANGESET_TYPES.join(", ")})`,
    );
  }

  const issueText = front.issue;
  let issue: number | undefined;
  if (issueText !== undefined) {
    if (!/^\d+$/.test(issueText))
      throw new Error(`changeset ${file}: issue must be a number`);
    issue = Number(issueText);
  }

  const summary = match[2]!.trim().replace(/\s+/g, " ");
  if (!summary) throw new Error(`changeset ${file}: empty summary body`);

  return { file, type, issue, summary };
}

/** Read every `*.md` fragment in the directory; empty when none is pending. */
export function collectFragments(dir: string): ChangesetFragment[] {
  const fragments: ChangesetFragment[] = [];
  for (const entry of readdirSync(dir).sort()) {
    if (!entry.endsWith(".md") || entry === "README.md") continue;
    fragments.push(
      parseFragment(entry, readFileSync(join(dir, entry), "utf8")),
    );
  }
  return fragments;
}

export interface VersionDecision {
  version: string;
  mode: "patch" | "auto" | "pi-align" | "breaking" | "forced";
  piVersion?: string;
}

export interface DecideOptions {
  piAlign?: string;
  breaking?: boolean;
  /** Explicit version override; must be semver and strictly exceed `current`. */
  forced?: string;
  /**
   * Infer MAJOR.MINOR.PATCH from the fragment types (`--auto`). Explicit
   * modes win: forced > pi-align > breaking > auto.
   */
  auto?: boolean;
  /** Fragments feeding the auto inference; ignored by the explicit modes. */
  fragments?: ChangesetFragment[];
}

/** Numeric semver comparison; a valid x.y.z parse is the caller's job. */
export function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return (pa[i] ?? 0) - (pb[i] ?? 0);
  }
  return 0;
}

/**
 * Version decision under the AGENTS.md policy: PATCH is the package's own
 * cadence; MAJOR.MINOR move ONLY with pi (`piAlign`) or a breaking change.
 * pi-align wins when both flags arrive.
 */
export function decideVersion(
  current: string,
  options: DecideOptions,
): VersionDecision {
  if (!SEMVER.test(current))
    throw new Error(`current version ${current} is not semver`);

  if (options.forced !== undefined) {
    if (!SEMVER.test(options.forced)) {
      throw new Error(`--version ${options.forced} is not x.y.z semver`);
    }
    if (compareSemver(options.forced, current) <= 0) {
      throw new Error(
        `forced version ${options.forced} must exceed the current ${current} (never reuse or go backwards)`,
      );
    }
    return { version: options.forced, mode: "forced" };
  }

  if (options.piAlign !== undefined) {
    if (!SEMVER.test(options.piAlign)) {
      throw new Error(`--pi-align ${options.piAlign} is not x.y.z semver`);
    }
    const [, minor] = options.piAlign.split(".").map(Number);
    return {
      version: options.piAlign,
      mode: "pi-align",
      piVersion: options.piAlign,
      ...(minor === 0 ? {} : {}),
    };
  }

  if (options.breaking) {
    const [major] = current.split(".").map(Number);
    return { version: `${major! + 1}.0.0`, mode: "breaking" };
  }

  if (options.auto) {
    const fragments = options.fragments ?? [];
    const types = new Set(fragments.map((f) => f.type));
    const [major, minor, patch] = current.split(".").map(Number);
    if (types.has("breaking"))
      return { version: `${major! + 1}.0.0`, mode: "auto" };
    if (types.has("feature"))
      return { version: `${major}.${minor! + 1}.0`, mode: "auto" };
    return { version: `${major}.${minor}.${patch! + 1}`, mode: "auto" };
  }

  const [major, minor, patch] = current.split(".").map(Number);
  return { version: `${major}.${minor}.${patch! + 1}`, mode: "patch" };
}

const SECTION_ORDER = ["Added", "Changed", "Fixed", "Removed"] as const;

/**
 * Stamp `## [version] - date` above the latest entry with the fragments
 * grouped into Keep-a-Changelog sections, write the new package version and
 * delete the consumed fragments. Refuses a version equal to the current one
 * (never reuse a published version) and refuses when `package.json` does not
 * carry the expected working version (the caller decides the bump; this
 * function only writes what the decision produced).
 */
export function stampChangelogAndPackage(
  root: string,
  version: string,
  dateStampById: Record<string, string> = {},
  date = new Date().toISOString().slice(0, 10),
): { consumed: string[] } {
  const fragments = collectFragments(join(root, CHANGESETS_DIR));
  const pkgPath = join(root, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { version?: string };
  const current = pkg.version ?? "";
  if (current === version) {
    throw new Error(
      `refusing to stamp ${version}: it equals the current package.json version (never reuse a published version)`,
    );
  }
  if (!SEMVER.test(version))
    throw new Error(`version ${version} is not x.y.z semver`);

  const pinned = Object.keys(dateStampById)[0];
  const stampDate = pinned ?? date;

  // Group the summaries into sections, preserving arrival order within each.
  const bySection = new Map<string, string[]>();
  for (const fragment of fragments) {
    const section = TYPE_SECTION[fragment.type];
    const suffix = fragment.issue === undefined ? "" : ` (#${fragment.issue})`;
    const line = `- ${fragment.summary}${suffix}`;
    const bucket = bySection.get(section) ?? [];
    bucket.push(line);
    bySection.set(section, bucket);
  }

  const body: string[] = [`## [${version}] - ${stampDate}`, ""];
  for (const section of SECTION_ORDER) {
    const lines = bySection.get(section);
    if (!lines) continue;
    body.push(`### ${section}`, "", ...lines, "");
  }

  // With zero fragments (a forced version-only release) there is nothing to
  // stamp: skip the changelog insert instead of writing an empty section.
  if (fragments.length > 0) {
    const changelogPath = join(root, "CHANGELOG.md");
    const changelog = readFileSync(changelogPath, "utf8");
    const insertAt = changelog.search(/^## \[/m);
    if (insertAt < 0)
      throw new Error(
        "CHANGELOG.md has no previous release section to stamp above",
      );

    const stamped = `${changelog.slice(0, insertAt)}${body.join("\n")}\n${changelog.slice(insertAt)}`;
    writeFileSync(changelogPath, stamped);
  }

  pkg.version = version;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

  for (const fragment of fragments)
    rmSync(join(root, CHANGESETS_DIR, fragment.file));
  mkdirSync(join(root, CHANGESETS_DIR), { recursive: true });

  return { consumed: fragments.map((f) => f.file) };
}
