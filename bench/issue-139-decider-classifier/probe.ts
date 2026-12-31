/**
 * Issue #139 probe — the classifier catalog contract, re-derived instead of
 * recalled (the same receipt-first discipline as the #70 probe; the unit-class
 * probes run inside the suite, this file is the standalone contract checker).
 *
 * Reads only shipped catalog/facts data and asserts what the classifier split
 * must hold:
 *
 * 1. The generated classifier entry equals its MANUAL_OVERRIDES source verbatim
 *    (field-for-field, `notes` carrying the override note) with no extra field,
 *    and carries no `detail` note (`MODEL_DETAIL_NOTES` must not name it).
 * 2. `NAN_CLASSIFIER_MODELS` holds the decision model and only it;
 *    `NAN_GENERATED_MODELS` carries no classifier row; the meta is the union
 *    (26 ids, no duplicate).
 * 3. `NAN_MODEL_FACTS` keys the union; the decide row carries
 *    `billingClass: "decision"`, cost 12/0/1.2/0, context 262,144,
 *    input text+image, endpoints `/v1/decisions` + `/v1/systemone` and the
 *    2026-12-29 provenance; `NAN_MODEL_FACTS_META.sources["issue-139"]`
 *    resolves.
 * 4. `NON_CHAT_MODEL_IDS["qwen4-35b-a3b-decide"]` cites
 *    https://nan.builders/docs/api with its check date.
 *
 * Run from the repository root:
 *
 *   bun bench/issue-139-decider-classifier/probe.ts
 *
 * A violated cell prints under `FAIL:` and the caller reads the output; the
 * printed verdict is the receipt (the same convention the #70 probe uses).
 */
import { MANUAL_OVERRIDES, MODEL_DETAIL_NOTES } from "/home/agent/projects/pi-nan-provider/scripts/manual-overrides.ts";
import {
	GENERATED_CATALOG_META,
	NAN_GENERATED_MODELS,
	NAN_CLASSIFIER_MODELS,
} from "/home/agent/projects/pi-nan-provider/scripts/models.generated.ts";
import { NAN_MODEL_FACTS, NAN_MODEL_FACTS_META } from "/home/agent/projects/pi-nan-provider/src/model-facts.ts";
import { NON_CHAT_MODEL_IDS } from "/home/agent/projects/pi-nan-provider/src/fetch-models.ts";

const DECIDE = "qwen4-35b-a3b-decide";
const all = [...NAN_GENERATED_MODELS, ...NAN_CLASSIFIER_MODELS];
const fail: string[] = [];

// B1: classifier generated entry == override minus note, no extra field
const entry = NAN_CLASSIFIER_MODELS.find((m) => m.id === DECIDE)!;
if (!entry) fail.push("no classifier entry");
const ovr = MANUAL_OVERRIDES[DECIDE]!;
const expected: Record<string, unknown> = { id: DECIDE, ...JSON.parse(JSON.stringify(ovr)) };
delete expected.note;
// The generated entry carries `notes` ([override.note verbatim]) and its own
// field order, so compare field-by-field instead of serialized text.
for (const [field, value] of Object.entries(expected)) {
	if (JSON.stringify((entry as unknown as Record<string, unknown>)[field]) !== JSON.stringify(value)) {
		fail.push(`classifier entry.${field} != override`);
	}
}
const extras = Object.keys(entry).filter((k) => k !== "notes" && !(k in expected));
if (extras.length > 0) fail.push(`classifier entry carries extra fields: ${extras.join(",")}`);
if (JSON.stringify(entry.notes) !== JSON.stringify([ovr.note])) fail.push("classifier notes != override.note");
const modelDetailNotes = Object.keys(MODEL_DETAIL_NOTES).filter((k) => k === DECIDE);
if (modelDetailNotes.length !== 0) fail.push("classifier must not carry a detail note");

// B2: ids and counts
if (NAN_GENERATED_MODELS.some((m) => m.id === DECIDE)) fail.push("decide id in NAN_GENERATED_MODELS");
if (NAN_CLASSIFIER_MODELS.length !== 1) fail.push(`NAN_CLASSIFIER_MODELS.length=${NAN_CLASSIFIER_MODELS.length}`);
if (!GENERATED_CATALOG_META.models.includes(DECIDE)) fail.push("meta.models missing decide");
const metaCount = Number((GENERATED_CATALOG_META as any).modelCount ?? (GENERATED_CATALOG_META as any).count ?? NaN);
if (metaCount !== all.length) fail.push(`meta count ${metaCount} != ${all.length}`);
const dupes = all.length !== new Set(all.map((m) => m.id)).size;
if (dupes) fail.push("duplicate ids across lists");
if (NAN_GENERATED_MODELS.some((m) => (m as any).type === "classifier")) fail.push("chat list carries classifier row");
const metaSet = new Set<string>(GENERATED_CATALOG_META.models);
if (metaSet.size !== GENERATED_CATALOG_META.models.length) fail.push("meta.models has duplicates");
for (const m of all as readonly { id: string }[]) {
	const id: string = m.id;
	if (!metaSet.has(id)) fail.push(`meta.models missing ${id}`);
}

// Facts record: 26 keys, decide row shape
const fk = Object.keys(NAN_MODEL_FACTS).sort();
const expectIds = all.map((m) => m.id).sort();
if (JSON.stringify(fk) !== JSON.stringify(expectIds)) {
	const fkx = fk.filter((k) => !expectIds.includes(k));
	const fkm = expectIds.filter((k) => !fk.includes(k));
	fail.push(`facts keys != catalog ids: extra=${JSON.stringify(fkx)} missing=${JSON.stringify(fkm)}`);
}
const facts: any = NAN_MODEL_FACTS[DECIDE];
if (facts.billingClass !== "decision") fail.push("billingClass");
if (JSON.stringify(facts.cost) !== '{"input":12,"output":0,"cacheRead":1.2,"cacheWrite":0}') fail.push("facts.cost");
if (facts.contextWindow !== 262144) fail.push("facts.contextWindow");
if (JSON.stringify(facts.input) !== '["text","image"]') fail.push("facts.input");
if (!facts.notes.join("\n").includes("/v1/decisions") || !facts.notes.join("\n").includes("/v1/systemone"))
	fail.push("facts.notes endpoints");
if (!facts.notes.join("\n").includes("2026-12-29")) fail.push("facts.notes date");
const src = (NAN_MODEL_FACTS_META as any).sources?.["issue-139"];
if (!src || !String(src).includes("2026-12-29")) fail.push(`META.sources["issue-139"] = ${JSON.stringify(src)}`);

// NON_CHAT row citation
const reason = NON_CHAT_MODEL_IDS[DECIDE];
if (!reason || !reason.includes("2026-12-29") || !reason.includes("nan.builders/docs/api"))
	fail.push(`NON_CHAT row: ${reason}`);

console.log(fail.length ? "FAIL:\n" + fail.join("\n") : "CONTRACT PROBES OK");
