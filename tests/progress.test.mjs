// Saved progress and settings (localStorage), grading, and small helpers.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  loadProgress, saveProgress, loadSettings, saveSettings, grade, resetAll, lessonKey, shuffle,
} from "../lib/progress.js";

const memoryStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    has: (k) => m.has(k),
  };
};

beforeEach(() => { globalThis.window = { localStorage: memoryStorage() }; });
const store = () => globalThis.window.localStorage;

test("loadProgress is empty on a first visit", () => {
  assert.deepEqual(loadProgress(), {});
});

test("saved progress loads back the same", () => {
  const p = { "3-01-0001": { status: "easy", seen: 2, lapses: 0, last: 1 } };
  saveProgress(p);
  assert.deepEqual(loadProgress(), p);
});

test("corrupted progress JSON falls back to empty", () => {
  store().setItem("hsk-progress-v1", "{not json");
  assert.deepEqual(loadProgress(), {});
});

test("progress stored as the text null falls back to empty", () => {
  store().setItem("hsk-progress-v1", "null");
  assert.deepEqual(loadProgress(), {});
});

test("progress stored as a number or a list falls back to empty", () => {
  store().setItem("hsk-progress-v1", "42");
  assert.deepEqual(loadProgress(), {});
  store().setItem("hsk-progress-v1", "[1,2]");
  assert.deepEqual(loadProgress(), {});
});

test("loading on the server (no window) returns empty progress", () => {
  delete globalThis.window;
  assert.deepEqual(loadProgress(), {});
  assert.deepEqual(loadSettings(), { lastLesson: null, practice: null });
});

test("saving does not throw when storage is full or blocked", () => {
  globalThis.window = { localStorage: { setItem() { throw new Error("QuotaExceededError"); }, getItem: () => null } };
  assert.doesNotThrow(() => saveProgress({ a: 1 }));
  assert.doesNotThrow(() => saveSettings({ lastLesson: null }));
});

test("loadSettings defaults to no last lesson and no practice pick", () => {
  assert.deepEqual(loadSettings(), { lastLesson: null, practice: null });
});

test("settings from the old version (upTo) become lastLesson", () => {
  store().setItem("hsk-settings-v1", JSON.stringify({ upTo: { level: 4, lesson: 2 } }));
  assert.deepEqual(loadSettings().lastLesson, { level: 4, lesson: 2 });
});

test("lastLesson wins over an old upTo", () => {
  store().setItem("hsk-settings-v1", JSON.stringify({ upTo: { level: 3, lesson: 1 }, lastLesson: { level: 4, lesson: 5 } }));
  assert.deepEqual(loadSettings().lastLesson, { level: 4, lesson: 5 });
});

test("a practice pick that is not a list is ignored", () => {
  store().setItem("hsk-settings-v1", JSON.stringify({ practice: "3-1" }));
  assert.equal(loadSettings().practice, null);
});

test("grading a new word records one view and no lapse", () => {
  const p = grade({}, "w", "easy");
  assert.equal(p.w.status, "easy");
  assert.equal(p.w.seen, 1);
  assert.equal(p.w.lapses, 0);
});

test("grading Forgot counts a lapse", () => {
  let p = grade({}, "w", "forget");
  p = grade(p, "w", "forget");
  p = grade(p, "w", "remind");
  assert.equal(p.w.seen, 3);
  assert.equal(p.w.lapses, 2);
  assert.equal(p.w.status, "remind");
});

test("grading returns a new object and leaves the old one alone", () => {
  const before = { w: { status: "remind", seen: 1, lapses: 0, last: 1 } };
  const copy = structuredClone(before);
  const after = grade(before, "w", "easy");
  assert.notEqual(after, before);
  assert.deepEqual(before, copy);
});

test("grading one word keeps every other word", () => {
  const p = grade({ a: { status: "easy", seen: 1, lapses: 0, last: 1 } }, "b", "forget");
  assert.deepEqual(Object.keys(p).sort(), ["a", "b"]);
  assert.equal(p.a.status, "easy");
});

test("grading stamps the time", () => {
  const t = Date.now();
  const p = grade({}, "w", "easy");
  assert.ok(p.w.last >= t && p.w.last <= Date.now());
});

test("grading an entry saved without counters still gives numbers", () => {
  const p = grade({ w: { status: "remind" } }, "w", "forget");
  assert.equal(p.w.seen, 1);
  assert.equal(p.w.lapses, 1);
});

test("Reset removes progress and settings but nothing else", () => {
  saveProgress({ a: 1 });
  saveSettings({ lastLesson: null });
  store().setItem("other-app", "keep");
  resetAll();
  assert.equal(store().has("hsk-progress-v1"), false);
  assert.equal(store().has("hsk-settings-v1"), false);
  assert.equal(store().getItem("other-app"), "keep");
});

test("lessonKey puts every HSK 3 lesson before HSK 4 lesson 1", () => {
  assert.ok(lessonKey(3, 20) < lessonKey(4, 1));
  assert.ok(lessonKey(4, 1) < lessonKey(4, 2));
  assert.ok(lessonKey(3, 9) < lessonKey(3, 10));
});

test("shuffle keeps every item exactly once", () => {
  const items = Array.from({ length: 50 }, (_, i) => i);
  assert.deepEqual([...shuffle(items)].sort((a, b) => a - b), items);
});

test("shuffle does not change the list it is given", () => {
  const items = [1, 2, 3, 4, 5];
  shuffle(items);
  assert.deepEqual(items, [1, 2, 3, 4, 5]);
});
