// Study rounds and Practice queues: which cards come up, how often, and in what order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStudyRound, buildPractice, applyGrade, REPEATS } from "../lib/session.js";

const count = (q, id) => q.filter((x) => x === id).length;
const noBackToBack = (q) => q.every((x, i) => i === 0 || x !== q[i - 1]);
const ids = (n) => Array.from({ length: n }, (_, i) => `w${i}`);
const st = (status) => ({ status, seen: 1, lapses: 0, last: 0 });
const STATUSES = ["forget", "remind", "easy"];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

test("new words appear once in a study round", () => {
  const q = buildStudyRound(ids(10), {});
  assert.equal(q.length, 10);
  ids(10).forEach((id) => assert.equal(count(q, id), 1));
});

test("Unsure words appear twice in a study round", () => {
  const q = buildStudyRound(ids(6), Object.fromEntries(ids(6).map((id) => [id, st("remind")])));
  ids(6).forEach((id) => assert.equal(count(q, id), REPEATS.remind));
});

test("Forgot words appear three times in a study round", () => {
  const q = buildStudyRound(ids(6), Object.fromEntries(ids(6).map((id) => [id, st("forget")])));
  ids(6).forEach((id) => assert.equal(count(q, id), REPEATS.forget));
});

test("Know it words are left out of a study round", () => {
  const q = buildStudyRound(["a", "b", "c"], { a: st("easy"), b: st("remind") });
  assert.equal(count(q, "a"), 0);
  assert.ok(q.includes("b") && q.includes("c"));
});

test("a mixed lesson has the right number of cards", () => {
  const p = { w0: st("forget"), w1: st("forget"), w2: st("remind"), w3: st("easy") };
  const q = buildStudyRound(ids(8), p); // 2×3 + 1×2 + 4 new = 12
  assert.equal(q.length, 12);
});

test("a lesson where every word is known gives an empty round", () => {
  assert.deepEqual(buildStudyRound(["a", "b"], { a: st("easy"), b: st("easy") }), []);
});

test("an empty lesson gives an empty round", () => {
  assert.deepEqual(buildStudyRound([], {}), []);
});

test("a study round never shows the same word twice in a row", () => {
  for (let t = 0; t < 500; t++) {
    const list = ids(1 + Math.floor(Math.random() * 12));
    const p = Object.fromEntries(list.map((id) => [id, st(pick(STATUSES))]));
    assert.ok(noBackToBack(buildStudyRound(list, p)));
  }
});

test("a single forgotten word still comes up", () => {
  const q = buildStudyRound(["a", "b"], { a: st("forget"), b: st("easy") });
  assert.ok(q.includes("a"));
  assert.ok(noBackToBack(q));
});

test("building a round does not change the inputs", () => {
  const list = ids(5), p = { w0: st("forget") };
  const l2 = [...list], p2 = structuredClone(p);
  buildStudyRound(list, p);
  assert.deepEqual(list, l2);
  assert.deepEqual(p, p2);
});

test("a word with an unknown saved status is treated as new", () => {
  const q = buildStudyRound(["a"], { a: { status: "weird" } });
  assert.deepEqual(q, ["a"]);
});

test("practice shows every picked word exactly once", () => {
  const list = ids(40);
  const q = buildPractice(list);
  assert.equal(q.length, 40);
  assert.deepEqual([...q].sort(), [...list].sort());
});

test("Know it removes that word's later repeats", () => {
  const q = applyGrade(["a", "b", "a", "c", "a"], 0, "a", "easy");
  assert.deepEqual(q, ["a", "b", "c"]);
});

test("Know it does not touch cards already shown", () => {
  const q = applyGrade(["a", "b", "a", "b"], 2, "a", "easy");
  assert.deepEqual(q.slice(0, 3), ["a", "b", "a"]);
});

test("Unsure leaves the rest of the round as it was", () => {
  const q0 = ["a", "b", "c", "a"];
  assert.deepEqual(applyGrade(q0, 0, "a", "remind"), q0);
});

test("Forgot brings a word back after four more cards", () => {
  const q = applyGrade(["a", "b", "c", "d", "e", "f", "g"], 0, "a", "forget");
  assert.deepEqual(q, ["a", "b", "c", "d", "e", "a", "f", "g"]);
});

test("Forgot does not add a copy when the word is still coming up", () => {
  const q0 = ["a", "b", "c", "a"];
  assert.deepEqual(applyGrade(q0, 0, "a", "forget"), q0);
});

test("Forgot on the very last card lets the round end", () => {
  const q = applyGrade(["b", "a"], 1, "a", "forget");
  assert.deepEqual(q, ["b", "a"]);
});

test("Forgot stops bringing a word back after three showings", () => {
  const q = applyGrade(["a", "b", "a", "c", "a", "d"], 4, "a", "forget");
  assert.equal(count(q, "a"), 3);
});

test("Forgot near the end puts the word at the end of the round", () => {
  const q = applyGrade(["a", "b", "c"], 0, "a", "forget");
  assert.deepEqual(q, ["a", "b", "c", "a"]);
});

test("Know it never leaves two copies of a word side by side", () => {
  const q = applyGrade(["x", "a", "x", "a"], 0, "x", "easy");
  assert.ok(noBackToBack(q));
});

test("grading does not change the queue it is given", () => {
  const q0 = ["a", "b", "a"];
  applyGrade(q0, 0, "a", "easy");
  assert.deepEqual(q0, ["a", "b", "a"]);
});

test("every study round ends, whatever you press", () => {
  for (let t = 0; t < 1000; t++) {
    const list = ids(1 + Math.floor(Math.random() * 30));
    const p = Object.fromEntries(list.map((id) => [id, st(pick(STATUSES))]));
    let q = buildStudyRound(list, p), i = 0;
    while (i < q.length) { q = applyGrade(q, i, q[i], pick(STATUSES)); i++; assert.ok(i < 400, "round did not end"); }
  }
});

test("no word is shown more than three times in a round, even if always forgotten", () => {
  for (let t = 0; t < 300; t++) {
    const list = ids(1 + Math.floor(Math.random() * 10));
    const p = Object.fromEntries(list.map((id) => [id, st(pick(STATUSES))]));
    let q = buildStudyRound(list, p), i = 0;
    while (i < q.length) { q = applyGrade(q, i, q[i], "forget"); i++; }
    list.forEach((id) => assert.ok(count(q, id) <= 3));
    assert.ok(noBackToBack(q));
  }
});

test("a word forgotten in Practice comes back once in the same run", () => {
  let q = ["a", "b", "c", "d", "e", "f"];
  q = applyGrade(q, 0, "a", "forget");
  assert.equal(count(q, "a"), 2);
});
