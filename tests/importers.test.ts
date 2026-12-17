import { test } from "node:test";
import assert from "node:assert/strict";
import { parseChatGPT, parseClaude, parseGoogleActivity, chunkDocument, detectJson } from "../lib/importers.ts";

const gpt = [{
  id: "c1", title: "Trip planning", create_time: 1700000000,
  mapping: {
    a: { message: { author: { role: "system" }, content: { parts: ["sys"] }, create_time: 1 } },
    b: { message: { author: { role: "user" }, content: { parts: ["I'm planning a trip to Lisbon with my partner Sam"] }, create_time: 2 } },
    c: { message: { author: { role: "assistant" }, content: { parts: ["Great! Here are ideas"] }, create_time: 3 } },
    d: { message: { author: { role: "user" }, content: { parts: ["We love seafood"] }, create_time: 4 } },
    e: { message: null },
  },
}, { id: "c2", title: "x", create_time: 1, mapping: { a: { message: { author: { role: "user" }, content: { parts: ["hi"] } } } } }];

test("parseChatGPT keeps only user turns, in order, and skips trivial chats", () => {
  const items = parseChatGPT(gpt);
  assert.equal(items.length, 1);
  assert.equal(items[0].external_id, "chatgpt:c1");
  assert.equal(items[0].date, "2023-11-14");
  assert.match(items[0].text, /Lisbon[\s\S]*seafood/);
  assert.doesNotMatch(items[0].text, /Great! Here/);
});

test("parseClaude reads human messages from text or content blocks", () => {
  const items = parseClaude([{ uuid: "u1", name: "Career", created_at: "2025-03-02T10:00:00Z", chat_messages: [
    { sender: "human", text: "", content: [{ type: "text", text: "Should I leave my job at Acme to start a bakery?" }] },
    { sender: "assistant", text: "Let's think" },
  ] }]);
  assert.equal(items.length, 1);
  assert.equal(items[0].date, "2025-03-02");
  assert.match(items[0].text, /bakery/);
});

test("parseGoogleActivity groups by day and dedupes", () => {
  const items = parseGoogleActivity([
    { header: "Search", title: "Searched for marathon training plan", time: "2024-06-01T08:00:00Z" },
    { header: "Search", title: "Searched for marathon training plan", time: "2024-06-01T09:00:00Z" },
    { header: "Search", title: "Searched for vegan recipes", time: "2024-06-02T09:00:00Z" },
  ], "Google Search");
  assert.equal(items.length, 2);
  assert.equal(items[0].text.split("\n").length, 1);
});

test("chunkDocument splits long documents into stable parts", () => {
  const long = Array.from({ length: 40 }, (_, i) => `Paragraph ${i} `.repeat(40)).join("\n\n");
  const a = chunkDocument("memoir.txt", long);
  const b = chunkDocument("memoir.txt", long);
  assert.ok(a.length > 1);
  assert.deepEqual(a.map((x) => x.external_id), b.map((x) => x.external_id));
  assert.ok(a.every((x) => x.text.length <= 6100));
});

test("detectJson recognizes each export", () => {
  assert.equal(detectJson(gpt, "conversations.json")?.source, "chatgpt");
  assert.equal(detectJson([{ chat_messages: [] }], "conversations.json")?.source, "claude");
  assert.equal(detectJson([{ header: "Gemini Apps", title: "Prompted x", time: "2024-01-01T00:00:00Z" }], "Gemini Apps/MyActivity.json")?.source, "google");
  assert.equal(detectJson({ a: 1 }, "x.json"), null);
});

import { eventsToDays } from "../lib/calendar-format.ts";

test("eventsToDays groups events, skips declined/cancelled, never includes attendee names", () => {
  const days = eventsToDays([
    { id: "1", summary: "Dinner with Maya", start: { dateTime: "2026-12-01T19:00:00-05:00" }, end: { dateTime: "2026-12-01T21:00:00-05:00" }, location: "Luigi's",
      attendees: [{ self: true, responseStatus: "accepted" }, { displayName: "Maya Secret", responseStatus: "accepted" }] },
    { id: "2", summary: "Skipped", start: { dateTime: "2026-12-01T09:00:00Z" }, attendees: [{ self: true, responseStatus: "declined" }] },
    { id: "3", summary: "Gone", status: "cancelled", start: { date: "2026-12-02" } },
    { id: "4", summary: "Trip to Lisbon", start: { date: "2026-12-03" } },
  ]);
  assert.equal(days.length, 2);
  assert.match(days[0].text, /19:00–21:00 Dinner with Maya @ Luigi's \(with 1 other\)/);
  assert.doesNotMatch(days[0].text, /Secret|Skipped/);
  assert.equal(days[1].external_id, "gcal:2026-12-03");
  assert.match(days[1].text, /All day Trip to Lisbon/);
});
