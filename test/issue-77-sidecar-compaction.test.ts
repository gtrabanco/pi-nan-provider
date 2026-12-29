/**
 * Regression corpus — issue #77 (bounded evidence sidecars).
 * https://github.com/gtrabanco/pi-nan-provider/issues/77
 *
 * The #77 sinks (`nan-http-attempts.jsonl`, `nan-response-rays.jsonl`,
 * `nan-mid-convo-system.jsonl`, and since issue #103 also
 * `nan-feedback-sends.jsonl`) stopped being
 * bounded in practice: `compact()` kept exactly `maxLines` rows, so the next
 * append made `lines = maxLines + 1` and compacted again. Once the file reached
 * its cap, **every record rewrote the whole file** — measured at 253–1003 ms
 * per record on a 27 MB / 50 000-line attempts sidecar, i.e. a per-turn stall
 * for every real session and the dominant cost of `bun test`.
 *
 * The fix keeps the hard cap and the newest-row contract while amortizing the
 * rewrite: a compact trims 10 % below the cap, so exactly `compactAt -
 * keepAfterCompact` records pass before the next rewrite.
 */

import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sidecarCompactionPlan } from "../src/nan-sidecar.ts";
import { createHttpAttemptFileSink } from "../src/nan-sidecar.ts";
import { createResponseRayFileSink } from "../src/nan-sidecar.ts";
import { createMidConvoCollapseFileSink } from "../src/mid-convo-system.ts";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

type Writer = { record(entry: unknown): void };

function scratch(): string {
	return mkdtempSync(join(tmpdir(), "nan77-sidecar-"));
}

function lines(path: string): Array<{ n: number }> {
	return readFileSync(path, "utf8")
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as { n: number });
}

/** One writer per sidecar, so every sink is measured against the same plan. */
const SINKS: Array<{ name: string; file: string; make: (path: string, maxLines: number) => Writer }> = [
	{
		name: "http-attempts",
		file: "nan-http-attempts.jsonl",
		make: (path, maxLines) => createHttpAttemptFileSink(path, { maxLines }) as unknown as Writer,
	},
	{
		name: "response-rays",
		file: "nan-response-rays.jsonl",
		make: (path, maxLines) => createResponseRayFileSink(path, { maxLines }) as unknown as Writer,
	},
	{
		name: "mid-convo-system",
		file: "nan-mid-convo-system.jsonl",
		make: (path, maxLines) => createMidConvoCollapseFileSink(path, { maxLines }) as unknown as Writer,
	},
];

describe("issue #77 — the compaction plan amortizes the rewrite", () => {
	test("a full 50k-line sidecar lets 5,000 records pass per rewrite, not one per record", () => {
		const plan = sidecarCompactionPlan(50_000);
		expect(plan.compactAt).toBe(50_000);
		expect(plan.keepAfterCompact).toBe(45_000);
		expect(plan.compactAt - plan.keepAfterCompact).toBe(5_000);

		const small = sidecarCompactionPlan(5_000);
		expect(small.compactAt).toBe(5_000);
		expect(small.keepAfterCompact).toBe(4_500);
		expect(small.compactAt - small.keepAfterCompact).toBe(500);
	});

	test("every cap keeps at least one row after a compact (no empty-file rewrite)", () => {
		for (const maxLines of [1, 2, 3, 9, 10, 11, 100, 5_000, 50_000]) {
			const plan = sidecarCompactionPlan(maxLines);
			expect(plan.compactAt).toBe(maxLines);
			expect(plan.keepAfterCompact).toBeGreaterThanOrEqual(1);
			expect(plan.keepAfterCompact).toBeLessThanOrEqual(maxLines);
		}
	});

	for (const sink of SINKS) {
		test(`${sink.name}: a compact trims to the plan's watermark and the next record does not rewrite`, () => {
			const dir = scratch();
			try {
				const path = join(dir, sink.file);
				const writer = sink.make(path, 10);
				for (let n = 1; n <= 10; n += 1) writer.record({ n });

				// The 11th record overflows: compact to the plan's watermark (9 rows, newest kept).
				writer.record({ n: 11 });
				expect(lines(path).map((row) => row.n)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11]);

				// The 12th record fits under the cap again: no rewrite, so the oldest row stays put.
				writer.record({ n: 12 });
				expect(lines(path).map((row) => row.n)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});

		test(`${sink.name}: the hard cap is never exceeded and the newest row always survives`, () => {
			const dir = scratch();
			try {
				const path = join(dir, sink.file);
				const writer = sink.make(path, 10);
				for (let n = 1; n <= 40; n += 1) {
					writer.record({ n });
					const rows = lines(path);
					expect(rows.length).toBeLessThanOrEqual(10);
					expect(rows[rows.length - 1]!.n).toBe(n);
				}
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});
	}
});
