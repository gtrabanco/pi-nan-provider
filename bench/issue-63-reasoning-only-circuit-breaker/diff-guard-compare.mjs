import { readFileSync } from "node:fs";
const base = JSON.parse(readFileSync("/tmp/nan63-base.json", "utf8"));
const change = JSON.parse(readFileSync("/tmp/nan63-change.json", "utf8"));

const structural = (m) =>
	Array.isArray(m)
		? m.map(structural)
		: m && typeof m === "object" && "errorMessage" in m
			? { ...m, errorMessage: "<text>", retryable: "<class>" }
			: m;

let structuralDiffs = 0;
const rows = [];
for (const name of Object.keys(base)) {
	const same = JSON.stringify(structural(base[name])) === JSON.stringify(structural(change[name]));
	if (!same) structuralDiffs++;
	const b = Array.isArray(base[name]) ? base[name].filter((x) => x && typeof x === "object" && "retryable" in x) : [];
	const c = Array.isArray(change[name])
		? change[name].filter((x) => x && typeof x === "object" && "retryable" in x)
		: [];
	rows.push({
		scenario: name,
		structural: same ? "identical" : "DIFFERS",
		base_retryable: b.map((x) => x.retryable).join(",") || "-",
		change_retryable: c.map((x) => x.retryable).join(",") || "-",
		base_error: b[0]?.errorMessage ?? "-",
		change_error: c[0]?.errorMessage ?? "-",
	});
}
console.log(
	rows
		.map(
			(r) =>
				`${r.structural.padEnd(9)} | ${r.scenario.padEnd(44)} | base(${r.base_retryable}) change(${r.change_retryable})`,
		)
		.join("\n"),
);
console.log("\nstructural differences:", structuralDiffs);
