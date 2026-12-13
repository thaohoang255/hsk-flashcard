// A round of Study or Practice: first pass through every word, then Anki-style review
// until every word is known.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRound, answer, isDone, inFirstPass, totalCards, roundView, firstPassTally } from "../lib/session.js";

const ids = (n) => Array.from({ length: n }, (_, i) => `w${i}`);
const G = ["forget", "remind", "easy"];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const fixed = (n) => createRound(ids(n), { shuffled: false });

// Play a round to the end. grade(id, nthShowing, round) decides each answer.
const play = (r, grade, max = 5000) => {
  const shown = [], counts = {};
  while (!isDone(r)) {
    const id = r.current;
    counts[id] = (counts[id] || 0) + 1;
    shown.push({ id, view: roundView(r), first: inFirstPass(r) });
    r = answer(r, grade(id, counts[id], r));
    if (shown.length > max) throw new Error("round did not end");
  }
  return { r, shown, counts };
};

test("a round starts at the first word with nothing answered", () => {
  const r = fixed(5);
  assert.equal(r.current, "w0");
  assert.deepEqual(roundView(r), { card: 1, total: 5, words: 5, known: 0, review: false, reason: undefined });
});

test("the first pass shows every word once, in shuffled order", () => {
  const { shown } = play(createRound(ids(30)), (id, n) => (n === 1 ? "forget" : "easy"));
  const firstPass = shown.filter((s) => s.first).map((s) => s.id);
  assert.equal(firstPass.length, 30);
  assert.equal(new Set(firstPass).size, 30);
});

test("nothing comes back during the first pass, whatever you press", () => {
  const { shown } = play(createRound(ids(20)), (id, n) => (n > 5 ? "easy" : pick(G)));
  const firstPass = shown.filter((s) => s.first).map((s) => s.id);
  assert.equal(new Set(firstPass).size, firstPass.length);
});

test("a forgotten word only comes back after every word has been seen once", () => {
  const { shown } = play(fixed(10), (id, n) => (id === "w0" && n === 1 ? "forget" : "easy"));
  assert.deepEqual(shown.map((s) => s.id).slice(0, 11), [...ids(10), "w0"]);
});

test("knowing every word the first time ends the round after one pass", () => {
  const { r, shown } = play(createRound(ids(12)), () => "easy");
  assert.equal(shown.length, 12);
  assert.equal(r.answered, 12);
});

test("Forgot adds two cards to the count, Unsure adds one, Know it adds none", () => {
  let r = fixed(5);
  r = answer(r, "forget"); assert.equal(totalCards(r), 7);
  r = answer(r, "remind"); assert.equal(totalCards(r), 8);
  r = answer(r, "easy"); assert.equal(totalCards(r), 8);
});

test("a word forgotten once and then known shows three times in all", () => {
  const { counts } = play(fixed(6), (id, n) => (id === "w2" && n === 1 ? "forget" : "easy"));
  assert.equal(counts.w2, 3);
});

test("a word you were unsure of and then knew shows twice", () => {
  const { counts } = play(fixed(6), (id, n) => (id === "w2" && n === 1 ? "remind" : "easy"));
  assert.equal(counts.w2, 2);
});

test("Forgot needs Know it twice in a row: forgetting again starts it over", () => {
  const seq = ["forget", "easy", "forget", "easy", "easy"];
  const { counts } = play(fixed(4), (id, n) => (id === "w0" ? seq[n - 1] : "easy"));
  assert.equal(counts.w0, 5);
});

test("Unsure on a review keeps the word in the round", () => {
  const seq = ["remind", "remind", "remind", "easy"];
  const { counts } = play(fixed(4), (id, n) => (id === "w1" ? seq[n - 1] : "easy"));
  assert.equal(counts.w1, 4);
});

test("Unsure on a forgotten word does not count as a step forward", () => {
  const seq = ["forget", "remind", "easy", "easy"];
  const { counts } = play(fixed(4), (id, n) => (id === "w0" ? seq[n - 1] : "easy"));
  assert.equal(counts.w0, 4);
});

test("the round ends only when every word's last answer is Know it", () => {
  for (let t = 0; t < 300; t++) {
    const { r, shown } = play(createRound(ids(1 + Math.floor(Math.random() * 25))), (id, n) => (n > 6 ? "easy" : pick(G)));
    new Set(shown.map((s) => s.id)).forEach((id) => assert.equal(r.last[id], "easy"));
  }
});

test("the count you see always matches the cards you actually get", () => {
  for (let t = 0; t < 300; t++) {
    const { r, shown } = play(createRound(ids(1 + Math.floor(Math.random() * 25))), (id, n) => (n > 5 ? "easy" : pick(G)));
    assert.equal(shown.at(-1).view.total, r.answered);
    shown.forEach((s, i) => assert.equal(s.view.card, i + 1));
  }
});

test("on the first pass the count grows by exactly what each answer adds", () => {
  let r = createRound(ids(15));
  while (inFirstPass(r)) {
    const before = totalCards(r), g = pick(G);
    r = answer(r, g);
    assert.equal(totalCards(r) - before, { forget: 2, remind: 1, easy: 0 }[g]);
  }
});

test("the same word never shows twice in a row while other words are waiting", () => {
  for (let t = 0; t < 300; t++) {
    const { shown } = play(createRound(ids(2 + Math.floor(Math.random() * 20))), (id, n) => (n > 5 ? "easy" : pick(G)));
    shown.forEach((s, i) => {
      if (i && s.id === shown[i - 1].id) {
        const v = s.view; // only allowed when it was the last word left
        assert.ok(v.known >= v.words - 1, `repeat of ${s.id} while others were waiting`);
      }
    });
  }
});

test("a word forgotten on review comes back after at least three other cards when others are waiting", () => {
  const once = new Set();
  const { shown } = play(fixed(10), (id, n) => {
    if (n === 1) return "forget";
    if (id === "w0" && !once.has(id)) { once.add(id); return "forget"; }
    return "easy";
  });
  const at = shown.map((s) => s.id).reduce((a, id, i) => (id === "w0" ? [...a, i] : a), []);
  assert.ok(at[2] - at[1] > 3, `came back after ${at[2] - at[1] - 1} cards`);
});

test("review words come back in the order you missed them", () => {
  const { shown } = play(fixed(8), (id, n) => (n === 1 && ["w2", "w5", "w7"].includes(id) ? "forget" : "easy"));
  assert.deepEqual(shown.slice(8, 11).map((s) => s.id), ["w2", "w5", "w7"]);
});

test("review cards are marked, first-pass cards are not", () => {
  const { shown } = play(fixed(3), (id, n) => (id === "w1" && n === 1 ? "forget" : "easy"));
  assert.deepEqual(shown.map((s) => s.view.review), [false, false, false, true, true]);
  assert.equal(shown[3].view.reason, "forget");
  assert.equal(shown[4].view.reason, "easy");
});

test("the known count only goes up and ends at the number of words", () => {
  const { shown, r } = play(createRound(ids(20)), (id, n) => (n > 3 ? "easy" : pick(G)));
  shown.forEach((s, i) => i && assert.ok(s.view.known >= shown[i - 1].view.known));
  assert.equal(roundView(r).known, 20);
});

test("an empty round is already done", () => {
  const r = createRound([]);
  assert.equal(isDone(r), true);
  assert.equal(totalCards(r), 0);
});

test("a one-word round works, including forgetting it", () => {
  const { counts, shown } = play(createRound(["a"]), (id, n) => (n === 1 ? "forget" : "easy"));
  assert.equal(counts.a, 3);
  assert.equal(shown.length, 3);
});

test("repeated ids in a pick are studied once", () => {
  assert.equal(createRound(["a", "b", "a", "b", "c"]).order.length, 3);
});

test("answering does not change the round it is given", () => {
  const r = fixed(3);
  const copy = structuredClone(r);
  answer(r, "forget");
  assert.deepEqual(r, copy);
});

test("an unknown answer is ignored", () => {
  const r = fixed(3);
  assert.equal(answer(r, "maybe"), r);
});

test("answering a finished round does nothing", () => {
  const { r } = play(fixed(2), () => "easy");
  assert.equal(answer(r, "forget"), r);
});

test("the first-pass summary counts each word once", () => {
  const { r } = play(fixed(6), (id, n) => (n === 1 ? G[+id.slice(1) % 3] : "easy"));
  assert.deepEqual(firstPassTally(r), { forget: 2, remind: 2, easy: 2 });
});

test("HSK 4 lesson 2: 35 words, 16 forgotten once, starts at /35 and ends after 67 cards", () => {
  const list = ids(35);
  const forgot = new Set(list.slice(0, 16));
  const { shown, r } = play(createRound(list), (id, n) => (forgot.has(id) && n === 1 ? "forget" : "easy"));
  assert.equal(shown[0].view.total, 35);
  assert.equal(r.answered, 35 + 16 * 2);
});

test("every round ends, even for someone who keeps getting words wrong for a while", () => {
  for (let t = 0; t < 200; t++) {
    const { r } = play(createRound(ids(1 + Math.floor(Math.random() * 40))), (id, n) => (n > 8 ? "easy" : pick(["forget", "forget", "remind"])));
    assert.equal(isDone(r), true);
  }
});

test("a long practice of 345 words finishes and every word ends known", () => {
  const { r } = play(createRound(ids(345)), (id, n) => (n > 2 ? "easy" : pick(G)));
  assert.equal(roundView(r).known, 345);
});

test("leaving early: a forgotten word known once is saved as Unsure, not known", async () => {
  const { statusToSave } = await import("../lib/session.js");
  let r = fixed(3);
  r = answer(r, "forget"); r = answer(r, "easy"); r = answer(r, "easy"); // first pass
  const after = answer(r, "easy"); // w0 known once, still needs one more
  assert.equal(statusToSave(after, "w0", "easy"), "remind");
  const done = answer(after, "easy"); // w0 known twice
  assert.equal(statusToSave(done, "w0", "easy"), "easy");
  assert.equal(statusToSave(r, "w1", "forget"), "forget");
});

test("Practice parts: about 50 words each, as even as possible, every word once", async () => {
  const { splitParts } = await import("../lib/session.js");
  for (const n of [0, 1, 49, 50, 51, 99, 100, 101, 120, 345, 627, 1042]) {
    const parts = splitParts(ids(n));
    assert.equal(parts.length, Math.ceil(n / 50), `${n} words`);
    assert.deepEqual(parts.flat(), ids(n));
    const sizes = parts.map((p) => p.length);
    if (n) assert.ok(Math.max(...sizes) <= 50 && Math.max(...sizes) - Math.min(...sizes) <= 1, `${n}: ${sizes}`);
  }
  assert.deepEqual(splitParts(ids(120)).map((p) => p.length), [40, 40, 40]);
  assert.equal(splitParts(["a", "a", "b"]).flat().length, 2);
});
