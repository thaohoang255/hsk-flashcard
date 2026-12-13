// Lesson index and the words shown about lessons and practice ranges.
// Pure functions (no React, no storage) so they can be unit tested.
import { lessonKey } from "./progress.js";

export const LEVELS = [3, 4];

// Group words into lessons, ordered HSK 3 lessons 1–20, then HSK 4 lessons 1–20.
export const buildLessons = (words) => {
  const byKey = new Map();
  for (const w of words) {
    const key = `${w.level}-${w.lesson}`;
    if (!byKey.has(key)) byKey.set(key, { level: w.level, lesson: w.lesson, key, ids: [] });
    byKey.get(key).ids.push(w.id);
  }
  return [...byKey.values()].sort((a, b) => lessonKey(a.level, a.lesson) - lessonKey(b.level, b.lesson));
};

export const lessonName = (level, lesson) => `HSK ${level} · Lesson ${lesson}`;

// Lesson keys ("3-1", …) for one level, or for every level when level is left out.
export const keysOf = (lessons, level) =>
  lessons.filter((l) => level === undefined || l.level === level).map((l) => l.key);

const STATUSES = ["easy", "remind", "forget"];

// Counts of a lesson's words by status. Anything unrecognised counts as new.
export const lessonStats = (lesson, progress) => {
  const c = { easy: 0, remind: 0, forget: 0, fresh: 0 };
  lesson.ids.forEach((id) => {
    const s = progress?.[id]?.status;
    c[STATUSES.includes(s) ? s : "fresh"]++;
  });
  return c;
};

export const lessonStatus = (c, total) => {
  if (total > 0 && c.easy === total) return { text: `All ${total} words known`, tone: "is-done" };
  if (c.fresh === total) return { text: "Not started", tone: "" };
  const parts = [];
  if (c.forget) parts.push(`${c.forget} forgot`);
  if (c.remind) parts.push(`${c.remind} unsure`);
  if (c.fresh) parts.push(`${c.fresh} new`);
  return { text: parts.join(", "), tone: "is-active" };
};

// What the lesson list shows on the right: "15 words" before you start, "12/15 known" after.
export const lessonCount = (c, total) => (c.fresh === total ? `${total} words` : `${c.easy}/${total} known`);

// A practice range in words: "All of HSK 3 + HSK 4 lessons 1-2".
export const describeRange = (keys, lessons) => {
  // Ignore repeats and keys that aren't real lessons before deciding it's "everything".
  const valid = new Set(keysOf(lessons));
  const picked = [...new Set(keys)].filter((k) => valid.has(k));
  if (picked.length && picked.length === valid.size) return "All of HSK 3 and HSK 4";
  return LEVELS.map((lv) => {
    const ns = picked.filter((k) => k.startsWith(`${lv}-`)).map((k) => +k.split("-")[1]).sort((a, b) => a - b);
    if (!ns.length) return null;
    if (ns.length === keysOf(lessons, lv).length) return `All of HSK ${lv}`;
    const runs = [];
    let a = ns[0], b = ns[0];
    for (const n of ns.slice(1)) {
      if (n === b + 1) b = n; else { runs.push(a === b ? `${a}` : `${a}-${b}`); a = b = n; }
    }
    runs.push(a === b ? `${a}` : `${a}-${b}`);
    return `HSK ${lv} lesson${ns.length > 1 ? "s" : ""} ${runs.join(", ")}`;
  }).filter(Boolean).join(" + ");
};

// The lessons Practice starts with: the saved pick (minus anything that no longer exists),
// otherwise every lesson up to the last one studied, otherwise all of HSK 3.
export const resolvePracticeKeys = (settings, lessons) => {
  const valid = keysOf(lessons);
  if (Array.isArray(settings?.practice)) {
    const saved = new Set(settings.practice);
    return valid.filter((k) => saved.has(k));
  }
  const last = settings?.lastLesson;
  if (last && Number.isFinite(last.level) && Number.isFinite(last.lesson)) {
    const upTo = lessonKey(last.level, last.lesson);
    return lessons.filter((l) => lessonKey(l.level, l.lesson) <= upTo).map((l) => l.key);
  }
  return keysOf(lessons, 3);
};
