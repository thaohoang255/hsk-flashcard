// The lesson index, lesson-list wording, and Practice ranges.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildLessons, keysOf, lessonName, lessonStats, lessonStatus, lessonCount, describeRange, resolvePracticeKeys,
} from "../lib/lessons.js";

const WORDS = JSON.parse(readFileSync(new URL("../data/words.json", import.meta.url), "utf8"));
const LESSONS = buildLessons(WORDS);
const lesson = (key) => LESSONS.find((l) => l.key === key);
const st = (status) => ({ status, seen: 1, lapses: 0, last: 0 });

test("there are 40 lessons: 20 for HSK 3 and 20 for HSK 4", () => {
  assert.equal(LESSONS.length, 40);
  assert.equal(keysOf(LESSONS, 3).length, 20);
  assert.equal(keysOf(LESSONS, 4).length, 20);
});

test("lessons run HSK 3 lesson 1 to 20, then HSK 4 lesson 1 to 20", () => {
  const expected = [3, 4].flatMap((lv) => Array.from({ length: 20 }, (_, i) => `${lv}-${i + 1}`));
  assert.deepEqual(keysOf(LESSONS), expected);
});

test("every word belongs to exactly one lesson", () => {
  const all = LESSONS.flatMap((l) => l.ids);
  assert.equal(all.length, WORDS.length);
  assert.equal(new Set(all).size, WORDS.length);
});

test("lessons are grouped even when words arrive out of order", () => {
  const ls = buildLessons([{ id: "b", level: 4, lesson: 1 }, { id: "a", level: 3, lesson: 2 }, { id: "c", level: 4, lesson: 1 }]);
  assert.deepEqual(ls.map((l) => l.key), ["3-2", "4-1"]);
  assert.deepEqual(ls[1].ids, ["b", "c"]);
});

test("lesson names read HSK 4 · Lesson 2", () => {
  assert.equal(lessonName(4, 2), "HSK 4 · Lesson 2");
});

test("lessonStats counts each status", () => {
  const l = { ids: ["a", "b", "c", "d", "e"] };
  const c = lessonStats(l, { a: st("easy"), b: st("easy"), c: st("remind"), d: st("forget") });
  assert.deepEqual(c, { easy: 2, remind: 1, forget: 1, fresh: 1 });
});

test("a word with an unknown saved status counts as new", () => {
  const c = lessonStats({ ids: ["a", "b"] }, { a: { status: "weird" } });
  assert.deepEqual(c, { easy: 0, remind: 0, forget: 0, fresh: 2 });
});

test("lessonStats works with no saved progress at all", () => {
  assert.deepEqual(lessonStats({ ids: ["a"] }, null), { easy: 0, remind: 0, forget: 0, fresh: 1 });
});

test("an untouched lesson reads Not started", () => {
  assert.equal(lessonStatus({ easy: 0, remind: 0, forget: 0, fresh: 15 }, 15).text, "Not started");
});

test("a finished lesson reads All 15 words known", () => {
  const s = lessonStatus({ easy: 15, remind: 0, forget: 0, fresh: 0 }, 15);
  assert.equal(s.text, "All 15 words known");
  assert.equal(s.tone, "is-done");
});

test("a lesson in progress lists forgot, unsure and new in that order", () => {
  const s = lessonStatus({ easy: 2, remind: 4, forget: 3, fresh: 5 }, 14);
  assert.equal(s.text, "3 forgot, 4 unsure, 5 new");
  assert.equal(s.tone, "is-active");
});

test("a lesson in progress leaves out the groups that are empty", () => {
  assert.equal(lessonStatus({ easy: 10, remind: 2, forget: 0, fresh: 0 }, 12).text, "2 unsure");
});

test("a lesson with no words is not shown as finished", () => {
  assert.notEqual(lessonStatus({ easy: 0, remind: 0, forget: 0, fresh: 0 }, 0).tone, "is-done");
});

test("the lesson count says 15 words before you start and 12/15 known after", () => {
  assert.equal(lessonCount({ easy: 0, remind: 0, forget: 0, fresh: 15 }, 15), "15 words");
  assert.equal(lessonCount({ easy: 12, remind: 3, forget: 0, fresh: 0 }, 15), "12/15 known");
});

test("one lesson reads HSK 4 lesson 1", () => {
  assert.equal(describeRange(["4-1"], LESSONS), "HSK 4 lesson 1");
});

test("scattered lessons are grouped into runs", () => {
  assert.equal(describeRange(["3-12", "3-2", "3-5", "3-6", "3-7"], LESSONS), "HSK 3 lessons 2, 5-7, 12");
});

test("all twenty HSK 3 lessons read All of HSK 3", () => {
  assert.equal(describeRange(keysOf(LESSONS, 3), LESSONS), "All of HSK 3");
});

test("both levels are joined with a plus", () => {
  assert.equal(describeRange([...keysOf(LESSONS, 3), "4-1", "4-2"], LESSONS), "All of HSK 3 + HSK 4 lessons 1-2");
});

test("every lesson reads All of HSK 3 and HSK 4", () => {
  assert.equal(describeRange(keysOf(LESSONS), LESSONS), "All of HSK 3 and HSK 4");
});

test("repeated keys do not count as picking everything", () => {
  const forty = Array(40).fill("3-1");
  assert.equal(describeRange(forty, LESSONS), "HSK 3 lesson 1");
});

test("an empty pick reads as nothing", () => {
  assert.equal(describeRange([], LESSONS), "");
});

test("Practice starts with the range you picked last time", () => {
  assert.deepEqual(resolvePracticeKeys({ practice: ["4-1", "4-2"], lastLesson: null }, LESSONS), ["4-1", "4-2"]);
});

test("without a saved pick, Practice covers everything up to the last lesson studied", () => {
  const keys = resolvePracticeKeys({ practice: null, lastLesson: { level: 4, lesson: 2 } }, LESSONS);
  assert.equal(keys.length, 22);
  assert.equal(keys.at(-1), "4-2");
});

test("on a first visit, Practice starts with all of HSK 3", () => {
  assert.deepEqual(resolvePracticeKeys({ practice: null, lastLesson: null }, LESSONS), keysOf(LESSONS, 3));
});

test("lessons in a saved pick that no longer exist are dropped", () => {
  assert.deepEqual(resolvePracticeKeys({ practice: ["4-1", "9-9", "3-99"], lastLesson: null }, LESSONS), ["4-1"]);
});
