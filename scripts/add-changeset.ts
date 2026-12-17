#!/usr/bin/env bun
/**
 * add-changeset — create one `.changesets/*.md` fragment for the current PR.
 *
 * Non-interactive (agent-friendly) with flags, or two prompts without them:
 *
 *   bun run changeset --type fix --issue 110 --text "Rewritea el model id de los twins"
 *   bun run changeset            # asks for type, then text
 *
 * The version is NEVER touched here; `bun run release` stamps and bumps.
 */
import { parseArgs } from "node:util";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import {
  CHANGESETS_DIR,
  CHANGESET_TYPES,
  parseFragment,
  type ChangesetType,
} from "./release-changesets.ts";

const root = join(import.meta.dir, "..");

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    type: { type: "string" },
    issue: { type: "string" },
    text: { type: "string" },
  },
  strict: true,
});

async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

let type = values.type;
if (type === undefined) {
  const hint = CHANGESET_TYPES.join(", ");
  const answer = await ask(`type (${hint}): `);
  if (!answer) {
    console.error("changeset: a type is required");
    process.exit(1);
  }
  type = answer;
}
if (!(CHANGESET_TYPES as readonly string[]).includes(type)) {
  console.error(
    `changeset: unknown type "${type}" (expected one of ${CHANGESET_TYPES.join(", ")})`,
  );
  process.exit(1);
}

let summary = values.text;
if (summary === undefined) {
  summary = await ask("summary (one sentence for the changelog): ");
}
summary = summary?.trim().replace(/\s+/g, " ");
if (!summary) {
  console.error("changeset: an empty summary is not a changeset");
  process.exit(1);
}

const issueRaw = values.issue;
let issue: number | undefined;
if (issueRaw !== undefined) {
  if (!/^\d+$/.test(issueRaw)) {
    console.error(`changeset: --issue ${issueRaw} is not a number`);
    process.exit(1);
  }
  issue = Number(issueRaw);
}

const front =
  issue === undefined ? `type: ${type}` : `type: ${type}\nissue: ${issue}`;
const content = `---\n${front}\n---\n${summary}\n`;

const dir = join(root, CHANGESETS_DIR);
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

// Validate through the same parser the release will use — a fragment that
// cannot be parsed must fail at creation, not at release time.
const slug = randomBytes(4).toString("hex");
const name = `${new Date().toISOString().slice(0, 10)}-${type}-${slug}.md`;
const file = join(dir, name);
writeFileSync(file, content);

try {
  parseFragment(name, content);
} catch (error) {
  console.error(
    `changeset: BUG — just-written fragment failed validation: ${error}`,
  );
  process.exit(1);
}

console.log(`changeset: wrote ${CHANGESETS_DIR}/${name}`);
console.log(
  `changeset: ${type}${issue === undefined ? "" : ` (#${issue})`} — ${summary}`,
);
console.log(
  "changeset: version untouched; `bun run release` will stamp and bump",
);
void ({} as ChangesetType);
