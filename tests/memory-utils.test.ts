import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeDate, rrfMerge, parseCitations, formatEvidence, entryTextForExtraction } from "../lib/memory-utils.ts";

test("normalizeDate handles partial and invalid dates", () => {
  assert.equal(normalizeDate("2021"), "2021-01-01");
  assert.equal(normalizeDate("2021-07"), "2021-07-01");
  assert.equal(normalizeDate("2021-07-14"), "2021-07-14");
  assert.equal(normalizeDate("2021-02-30"), null);
  assert.equal(normalizeDate("2021-13"), null);
  assert.equal(normalizeDate("last summer"), null);
  assert.equal(normalizeDate(null), null);
});

test("rrfMerge rewards items ranked well in several lists", () => {
  const merged = rrfMerge([["a", "b", "c"], ["c", "a", "d"]]);
  assert.equal(merged[0], "a");
  assert.deepEqual(new Set(merged), new Set(["a", "b", "c", "d"]));
});

test("parseCitations finds single and grouped markers once", () => {
  assert.deepEqual(parseCitations("I loved it [M2]. Also [M1, M3] and again [M2]."), [2, 1, 3]);
  assert.deepEqual(parseCitations("No evidence here."), []);
});

test("formatEvidence numbers memories and shows provenance", () => {
  const out = formatEvidence([
    { id: "x", kind: "event", content: "Hiked with Sam", provenance: "explicit", confidence: 0.9, occurred_on: "2024-05-01", occurred_text: null, entry_date: "2024-05-02", people: ["Sam"] },
  ]);
  assert.match(out, /^\[M1\] \(event; explicit; confidence 0.90; happened: 2024-05-01; recorded 2024-05-02 \| people: Sam\)/);
  assert.equal(formatEvidence([]), "(no relevant memories found)");
});

test("entryTextForExtraction keeps original text and appends only answered follow-ups", () => {
  const t = entryTextForExtraction("Original.", [{ question: "Who?", answer: "Sam" }, { question: "Skip?", answer: " " }]);
  assert.match(t, /^Original\./);
  assert.match(t, /Q: Who\?\nA: Sam/);
  assert.doesNotMatch(t, /Skip/);
});
