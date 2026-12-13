// The vocabulary itself: counts, ids, and that every card has what it needs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const WORDS = JSON.parse(readFileSync(new URL("../data/words.json", import.meta.url), "utf8"));
const HAN = /\p{Script=Han}/u;
const FIELDS = ["id", "h", "p", "pos", "en", "vi", "ex", "exp", "exvi"];
const REQUIRED = FIELDS.filter((f) => f !== "pos"); // phrases like 每天 have no part of speech; the card then leaves it off
const bad = (list) => list.slice(0, 10).map((w) => `${w.id} ${w.h}`).join("; ");

test("there are 1,042 words", () => {
  assert.equal(WORDS.length, 1042);
});

test("HSK 3 has 345 words and HSK 4 has 697", () => {
  assert.equal(WORDS.filter((w) => w.level === 3).length, 345);
  assert.equal(WORDS.filter((w) => w.level === 4).length, 697);
});

test("every word id is unique", () => {
  assert.equal(new Set(WORDS.map((w) => w.id)).size, WORDS.length);
});

test("every id matches its level and lesson", () => {
  const off = WORDS.filter((w) => !new RegExp(`^${w.level}-${String(w.lesson).padStart(2, "0")}-\\d{4}$`).test(w.id));
  assert.deepEqual(off, [], bad(off));
});

test("levels are 3 or 4 and lessons run 1 to 20", () => {
  const off = WORDS.filter((w) => ![3, 4].includes(w.level) || !(w.lesson >= 1 && w.lesson <= 20) || !Number.isInteger(w.lesson));
  assert.deepEqual(off, [], bad(off));
});

test("every lesson has at least 10 words", () => {
  const n = {};
  WORDS.forEach((w) => { n[`${w.level}-${w.lesson}`] = (n[`${w.level}-${w.lesson}`] || 0) + 1; });
  assert.equal(Object.keys(n).length, 40);
  Object.entries(n).forEach(([k, v]) => assert.ok(v >= 10, `${k} has ${v} words`));
});

test("every card has all its text filled in", () => {
  const off = WORDS.filter((w) => REQUIRED.some((f) => typeof w[f] !== "string" || !w[f].trim()) || typeof w.pos !== "string");
  assert.deepEqual(off, [], bad(off));
});

test("no text has stray spaces at either end", () => {
  const off = WORDS.filter((w) => FIELDS.some((f) => typeof w[f] === "string" && w[f] !== w[f].trim()));
  assert.deepEqual(off, [], bad(off));
});

test("every headword is written in Chinese characters", () => {
  const off = WORDS.filter((w) => !HAN.test(w.h));
  assert.deepEqual(off, [], bad(off));
});

test("pinyin, meanings and translations contain no Chinese characters", () => {
  // A meaning may point to a related word in brackets, like 既 "both... and... (with 又)".
  const outsideBrackets = (s) => s.replace(/[（(][^)）]*[)）]/g, "");
  const off = WORDS.filter((w) => ["p", "exp", "exvi"].some((f) => HAN.test(w[f])) || ["en", "vi"].some((f) => HAN.test(outsideBrackets(w[f]))));
  assert.deepEqual(off, [], bad(off));
});

test("every pinyin has at least one tone mark or is a neutral-tone particle", () => {
  const tone = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/;
  const off = WORDS.filter((w) => !tone.test(w.p) && w.pos !== "part.");
  assert.deepEqual(off, [], bad(off));
});

test("every example sentence uses its word", () => {
  // 秋(天) may appear as 秋 or 秋天; 不但……而且…… appears in pieces.
  const parts = (h) => h.replace(/[（(][^)）]*[)）]/g, "").split(/…+|\.{3,}/).map((s) => s.trim()).filter(Boolean);
  // Separable verbs can be split: 洗澡 → 洗个澡, 打折 → 打八折.
  const split = (p) => new RegExp([...p].join("[^。，！？]{0,3}"));
  const off = WORDS.filter((w) => !parts(w.h).every((p) => w.ex.includes(p) || split(p).test(w.ex)));
  assert.deepEqual(off, [], bad(off));
});

test("every example sentence ends with Chinese punctuation", () => {
  const off = WORDS.filter((w) => !/[。！？!?…”」]$/.test(w.ex));
  assert.deepEqual(off, [], bad(off));
});

test("every example pinyin starts with a capital letter", () => {
  const off = WORDS.filter((w) => !/^[“"「]?\p{Lu}/u.test(w.exp));
  assert.deepEqual(off, [], bad(off));
});

test("no word appears twice with the same meaning in one level", () => {
  const seen = new Set(), dup = [];
  WORDS.forEach((w) => { const k = `${w.level}|${w.h}|${w.en}`; if (seen.has(k)) dup.push(w); seen.add(k); });
  assert.deepEqual(dup, [], bad(dup));
});

test("examples use simplified characters, not traditional ones", () => {
  const trad = /[們這來說個會時對學習為麼還過點後裡兒見現經從開關問題愛車書買賣語話謝讓]/;
  const off = WORDS.filter((w) => trad.test(w.ex) || trad.test(w.h));
  assert.deepEqual(off, [], bad(off));
});

test("no card says undefined or null", () => {
  const off = WORDS.filter((w) => FIELDS.some((f) => /\b(undefined|null|NaN)\b/.test(w[f])));
  assert.deepEqual(off, [], bad(off));
});

test("Vietnamese meanings are written in Vietnamese, not left in English", () => {
  const off = WORDS.filter((w) => w.vi.trim().toLowerCase() === w.en.trim().toLowerCase());
  assert.deepEqual(off, [], bad(off));
});

test("example pinyin is roughly as long as the sentence", () => {
  // One syllable per character: catch pinyin that belongs to another sentence.
  const off = WORDS.filter((w) => {
    const chars = [...w.ex].filter((c) => HAN.test(c)).length;
    const syl = w.exp.split(/[\s'’-]+/).filter((s) => /\p{L}/u.test(s)).length;
    return syl < chars * 0.4 || syl > chars * 1.6;
  });
  assert.deepEqual(off, [], bad(off));
});
