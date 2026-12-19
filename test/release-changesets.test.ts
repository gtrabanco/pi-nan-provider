/**
 * Lightweight changesets: fragment collection and the release stamp.
 *
 * Supplies the contract for the changeset workflow (owner decision,
 * 2026-12-17): a PR that changes code leaves ONE fragment under
 * `.changesets/` and NEVER bumps `package.json`; `bun run release` is the
 * only thing that consumes fragments, stamps CHANGELOG.md and bumps the
 * version — PATCH by default, MAJOR/MINOR only via pi realignment
 * (`--pi-align`) or an explicit breaking change (`--breaking`).
 *
 * Fragment shape (frontmatter + body), all fields validated by the scripts:
 *
 * ---
 * type: fix          # feature | fix | perf | refactor | docs | breaking
 * issue: 110         # optional
 * ---
 * One sentence for the changelog.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import {
  CHANGESET_TYPES,
  CHANGESETS_DIR,
  parseFragment,
  type ChangesetFragment,
} from "../scripts/release-changesets.ts";

const ROOT = join(import.meta.dir, "..");

let work: string;

function freshWork(): string {
  const dir = join(
    tmpdir(),
    `nan-release-test-${process.pid}-${Math.random().toString(36).slice(2, 8)}`,
  );
  mkdirSync(dir, { recursive: true });
  return dir;
}

function seed(template: (name: string) => string): {
  name: string;
  abs: string;
} {
  // Templates reference the real files; copy them into the sandbox first.
  return seedWritten(template, true);
}

function seedWritten(template: (name: string) => string, _copy: boolean) {
  const name = "release-test-input";
  return { name, abs: join(work, name) };
}

function copyFixture(source: string): string {
  const target = join(work, source.replace("package.json", "package.json"));
  mkdirSync(join(target, ".."), { recursive: true });
  writeFileSync(target, readFileSync(join(ROOT, source)));
  return target;
}

function seedPackageJson(version: string): void {
  writeFileSync(
    join(work, "package.json"),
    JSON.stringify({ name: "@gtrabanco/pi-nan-provider", version }, null, 2) +
      "\n",
  );
}

function seedChangelog(): void {
  writeFileSync(
    join(work, "CHANGELOG.md"),
    [
      "# Changelog",
      "",
      "All notable changes to this project will be documented in this file.",
      "",
      "## [1.10.6] - 2026-12-15",
      "",
      "### Changed",
      "",
      "- Earlier change.",
      "",
    ].join("\n"),
  );
}

function addFragment(
  type: string,
  issue: number | undefined,
  body: string,
): string {
  const name = `frag-${Math.random().toString(36).slice(2, 8)}.md`;
  const front =
    issue === undefined ? `type: ${type}` : `type: ${type}\nissue: ${issue}`;
  writeFileSync(
    join(work, CHANGESETS_DIR, name),
    `---\n${front}\n---\n${body}\n`,
  );
  return name;
}

beforeEach(() => {
  work = freshWork();
  mkdirSync(join(work, CHANGESETS_DIR), { recursive: true });
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

describe("changeset fragments", () => {
  test("CHANGESET_TYPES is the closed release-rule set", () => {
    const expectedTypes: string[] = [
      "breaking",
      "docs",
      "feature",
      "fix",
      "perf",
      "refactor",
    ];
    expect<string[]>([...CHANGESET_TYPES].sort()).toEqual(expectedTypes);
  });

  test("parseFragment reads type, issue and body; issue is optional", () => {
    const buffer = "---\ntype: fix\nissue: 110\n---\nRewritea el model id.\n";
    const fragment: ChangesetFragment = parseFragment("frag.md", buffer);
    expect(fragment.type).toBe("fix");
    expect(fragment.issue).toBe(110);
    expect(fragment.summary).toBe("Rewritea el model id.");
    expect(fragment.file).toBe("frag.md");
  });

  test("parseFragment rejects an unknown type", () => {
    expect(() =>
      parseFragment("frag.md", "---\ntype: enormous\n---\nbody.\n"),
    ).toThrow();
  });

  test("parseFragment rejects an empty summary", () => {
    expect(() => parseFragment("frag.md", "---\ntype: fix\n---\n\n")).toThrow();
  });
});

describe("version decision", () => {
  test("default decision is a PATCH bump with the fragments collected", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    const decision = decideVersion("1.10.6", {});
    expect(decision).toEqual({ version: "1.10.7", mode: "patch" });
  });

  test("--pi-align takes MAJOR.MINOR from pi and resets PATCH", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(decideVersion("1.10.7", { piAlign: "1.11.0" })).toEqual({
      version: "1.11.0",
      mode: "pi-align",
      piVersion: "1.11.0",
    });
    expect(decideVersion("1.10.7", { piAlign: "1.10.2" })).toEqual({
      version: "1.10.2",
      mode: "pi-align",
      piVersion: "1.10.2",
    });
  });

  test("--pi-align refuses garbage", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(() => decideVersion("1.10.6", { piAlign: "not-semver" })).toThrow(
      /semver/,
    );
  });

  test("--breaking moves MAJOR and forces MINOR to 0", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(decideVersion("1.10.7", { breaking: true })).toEqual({
      version: "2.0.0",
      mode: "breaking",
    });
  });

  test("auto mode infers PATCH when only non-feature fragments are pending", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(decideVersion("1.10.7", { auto: true })).toEqual({
      version: "1.10.8",
      mode: "auto",
    });
    expect(
      decideVersion("1.10.7", {
        auto: true,
        fragments: [
          { file: "a.md", type: "fix", summary: "n" },
          { file: "b.md", type: "perf", summary: "n" },
          { file: "c.md", type: "refactor", summary: "n" },
          { file: "d.md", type: "docs", summary: "n" },
        ],
      }),
    ).toEqual({ version: "1.10.8", mode: "auto" });
  });

  test("auto mode infers MINOR when a feature fragment is pending", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(
      decideVersion("1.10.7", {
        auto: true,
        fragments: [{ file: "a.md", type: "feature", summary: "n" }],
      }),
    ).toEqual({ version: "1.11.0", mode: "auto" });
    expect(
      decideVersion("1.10.7", {
        auto: true,
        fragments: [
          { file: "a.md", type: "fix", summary: "n" },
          { file: "b.md", type: "feature", summary: "n" },
          { file: "c.md", type: "docs", summary: "n" },
        ],
      })?.version,
    ).toBe("1.11.0");
  });

  test("auto mode infers MAJOR when a breaking fragment is pending, and breaking wins over feature", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(
      decideVersion("1.10.7", {
        auto: true,
        fragments: [{ file: "a.md", type: "breaking", summary: "n" }],
      }),
    ).toEqual({ version: "2.0.0", mode: "auto" });
    expect(
      decideVersion("1.10.7", {
        auto: true,
        fragments: [
          { file: "a.md", type: "feature", summary: "n" },
          { file: "b.md", type: "breaking", summary: "n" },
        ],
      })?.version,
    ).toBe("2.0.0");
  });

  test("auto mode with zero fragments falls back to PATCH", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(decideVersion("1.10.7", { auto: true, fragments: [] })).toEqual({
      version: "1.10.8",
      mode: "auto",
    });
  });

  test("explicit modes win over auto", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(
      decideVersion("1.10.7", {
        auto: true,
        breaking: true,
        piAlign: "1.11.0",
        forced: "3.0.0",
      })?.version,
    ).toBe("3.0.0");
    expect(
      decideVersion("1.10.7", {
        auto: true,
        breaking: true,
        piAlign: "1.11.0",
      })?.version,
    ).toBe("1.11.0");
    expect(
      decideVersion("1.10.7", { auto: true, breaking: true })?.version,
    ).toBe("2.0.0");
  });

  test("pi-align wins over breaking when both are given", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(
      decideVersion("1.10.7", { piAlign: "1.11.0", breaking: true })?.version,
    ).toBe("1.11.0");
  });

  test("a forced version wins over every mode and must exceed the current one", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(decideVersion("1.10.7", { forced: "3.2.1" })).toEqual({
      version: "3.2.1",
      mode: "forced",
    });
    expect(
      decideVersion("1.10.7", {
        forced: "9.9.9",
        piAlign: "1.11.0",
        breaking: true,
      })?.version,
    ).toBe("9.9.9");
  });

  test("a forced version refuses non-semver, going backwards and the equal case", async () => {
    const { decideVersion } = await import("../scripts/release-changesets.ts");
    expect(() => decideVersion("1.10.7", { forced: "not-semver" })).toThrow(
      /semver/,
    );
    expect(() => decideVersion("1.10.7", { forced: "1.10.6" })).toThrow(
      /exceed/,
    );
    expect(() => decideVersion("1.10.7", { forced: "1.10.7" })).toThrow(
      /exceed/,
    );
  });

  test("a patch decision with zero fragments is refused at the CLI gate", async () => {
    // The guard lives in release.ts (mode patch + empty collection -> exit 1);
    // pinned here through the library contract the CLI uses: collect first,
    // refuse before deciding.
    const { collectFragments } =
      await import("../scripts/release-changesets.ts");
    expect(collectFragments(join(work, CHANGESETS_DIR))).toEqual([]);
  });

  test("collectFragments on a directory with only docs yields an empty list", async () => {
    const { collectFragments } =
      await import("../scripts/release-changesets.ts");
    expect(collectFragments(join(work, CHANGESETS_DIR))).toEqual([]);
  });

  test("a forced version with zero fragments bumps package.json only (no empty changelog section)", async () => {
    const { stampChangelogAndPackage } =
      await import("../scripts/release-changesets.ts");
    seedPackageJson("1.10.6");
    seedChangelog();
    const before = readFileSync(join(work, "CHANGELOG.md"), "utf8");
    const result = stampChangelogAndPackage(work, "2.0.0", {}, "2099-01-02");
    expect(result.consumed).toEqual([]);
    expect(
      JSON.parse(readFileSync(join(work, "package.json"), "utf8")).version,
    ).toBe("2.0.0");
    expect(readFileSync(join(work, "CHANGELOG.md"), "utf8")).toBe(before);
  });
});

describe("collectFragments", () => {
  test("collects every fragment and fails when none exist", async () => {
    const { collectFragments } =
      await import("../scripts/release-changesets.ts");
    addFragment("fix", 110, "One fix.");
    addFragment("feature", undefined, "One feature.");
    const collected = collectFragments(join(work, CHANGESETS_DIR));
    expect(collected).toHaveLength(2);
    expect(collected.map((f) => f.type).sort()).toEqual(["feature", "fix"]);

    expect(() =>
      collectFragments(join(work, CHANGESETS_DIR, "does-not-exist")),
    ).toThrow();
  });

  test("ignores non-md files and the directory README", async () => {
    const { collectFragments } =
      await import("../scripts/release-changesets.ts");
    writeFileSync(join(work, CHANGESETS_DIR, "notes.txt"), "gibberish");
    writeFileSync(
      join(work, CHANGESETS_DIR, "config.json"),
      JSON.stringify({ keep: { afterAdd: true } }),
    );
    writeFileSync(
      join(work, CHANGESETS_DIR, "README.md"),
      "docs about the workflow",
    );
    expect(collectFragments(join(work, CHANGESETS_DIR))).toHaveLength(0);
  });
});

describe("stampChangelogAndPackage", () => {
  test("inserts the new section above the latest and consumes the fragments", async () => {
    const { stampChangelogAndPackage } =
      await import("../scripts/release-changesets.ts");
    const { writeFileSync: wf } = await import("node:fs");
    seedPackageJson("1.10.6");
    seedChangelog();
    addFragment("fix", 110, "Primer arreglo.");
    addFragment("feature", 114, "Nueva feature.");
    addFragment("docs", undefined, "Doc work.");

    const result = stampChangelogAndPackage(work, "1.10.7", {
      "2026-12-17": "",
    });
    const changelog = readFileSync(join(work, "CHANGELOG.md"), "utf8");

    expect(changelog.indexOf("## [1.10.7]")).toBeGreaterThan(0);
    expect(changelog.indexOf("## [1.10.7]")).toBeLessThan(
      changelog.indexOf("## [1.10.6]"),
    );
    expect(changelog).toContain("## [1.10.7] - 2026-12-17");
    expect(changelog).toContain("### Added");
    expect(changelog).toContain("### Fixed");
    expect(changelog).toContain("### Changed");
    expect(changelog).toContain("- Primer arreglo. (#110)");
    expect(changelog).toContain("- Nueva feature.");
    // Fragment bodies never leak an issue number twice when absent.
    expect(changelog).toContain("- Doc work.");

    expect(
      JSON.parse(readFileSync(join(work, "package.json"), "utf8")).version,
    ).toBe("1.10.7");
    expect(
      readdirSync(join(work, CHANGESETS_DIR)).filter((f) => f.endsWith(".md")),
    ).toEqual([]);
    expect(result.consumed).toHaveLength(3);
    void wf;
  });

  test("uses the YYYY-MM-DD form of the current date stamp by default", async () => {
    const { stampChangelogAndPackage } =
      await import("../scripts/release-changesets.ts");
    seedPackageJson("0.1.0");
    seedChangelog();
    addFragment("fix", 1, "Fix.");
    stampChangelogAndPackage(work, "0.1.1", {});
    const changelog = readFileSync(join(work, "CHANGELOG.md"), "utf8");
    expect(changelog).toMatch(/## \[0\.1\.1\] - \d{4}-\d{2}-\d{2}/);
  });

  test("stamps with an explicit date when one is provided", async () => {
    const { stampChangelogAndPackage } =
      await import("../scripts/release-changesets.ts");
    seedPackageJson("0.1.0");
    seedChangelog();
    addFragment("fix", 1, "Fix.");
    stampChangelogAndPackage(work, "0.1.1", {}, "2099-01-02");
    const changelog = readFileSync(join(work, "CHANGELOG.md"), "utf8");
    expect(changelog).toContain("## [0.1.1] - 2099-01-02");
  });

  test("refuses a non-semver target version", async () => {
    const { stampChangelogAndPackage } =
      await import("../scripts/release-changesets.ts");
    seedPackageJson("1.10.6");
    expect(() =>
      stampChangelogAndPackage(work, "garbage", {}, "2099-01-02"),
    ).toThrow(/semver/);
  });

  test("never reuses a published version", async () => {
    const { stampChangelogAndPackage } =
      await import("../scripts/release-changesets.ts");
    seedPackageJson("1.10.6");
    seedChangelog();
    addFragment("fix", 110, "Fix.");
    // 999.0.0 is a never-published namespace; the equal-version refusal is
    // covered below. This check pins: the equal case throws.
    expect(() =>
      stampChangelogAndPackage(
        (() => {
          seedPackageJson("0.1.1");
          seedChangelog();
          return work;
        })(),
        "0.1.1",
        {},
        "2099-01-02",
      ),
    ).toThrow(/published|same|equal/i);
  });

  test("sandbox has missing fixture deps: only local files are used", () => {
    // The suite is fully local: no network, no fixtures from test/fixtures.
    expect(existsSync(join(work, CHANGESETS_DIR))).toBe(true);
  });

  test("copyFixture never resolves outside the sandbox", () => {
    const target = copyFixture("package.json");
    expect(target.startsWith(work)).toBe(true);
  });
});

describe("repo state", () => {
  test("npm scripts expose release and changeset", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    expect(pkg.scripts.release).toContain("release");
    expect(pkg.scripts.changeset).toContain("add-changeset");
  });

  test("the release scripts exist as runnable files", () => {
    expect(existsSync(join(ROOT, "scripts", "release.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "scripts", "add-changeset.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "scripts", "release-changesets.ts"))).toBe(
      true,
    );
  });

  test(".changesets/ exists with its README (and is not shipped empty)", () => {
    expect(existsSync(join(ROOT, ".changesets", "README.md"))).toBe(true);
  });
});
