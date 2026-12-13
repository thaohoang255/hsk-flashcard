// One round of Study or Practice.
//
// 1. First pass: every word once, shuffled. Nothing comes back during this pass.
//    Forgot and Unsure only mark the word as still to learn.
// 2. Review (like Anki's learning steps): the words still to learn keep coming back until each
//    one is known. Forgot needs Know it twice in a row; Unsure needs it once.
//      Forgot  → needs 2 more Know it, comes back after about 3 other cards
//      Unsure  → needs at least 1 more Know it, comes back after about 6 other cards
//      Know it → one step closer; done when nothing is left
// The round ends when every word is done.
//
// A round is a plain object so it can be tested and replayed:
//   { order, pos, answered, learn: { id: { need, due, seq } }, first: { id: grade },
//     last: { id: grade }, seq, current }
import { shuffle } from "./progress.js";

export const NEED = { forget: 2, remind: 1 }; // Know it answers still needed after each grade
export const GAP = { forget: 3, remind: 6, easy: 5 }; // about how many cards before a review word is back

// The next card: the rest of the first pass, then the review word that is due soonest.
// Never the word just answered, unless it is the only one left.
const pickNext = (r, justAnswered) => {
  if (r.pos < r.order.length) return r.order[r.pos];
  const waiting = Object.entries(r.learn)
    .sort(([, a], [, b]) => a.due - b.due || a.seq - b.seq)
    .map(([id]) => id);
  if (!waiting.length) return null;
  return waiting.find((id) => id !== justAnswered) ?? waiting[0];
};

export const createRound = (ids, { shuffled = true } = {}) => {
  const unique = [...new Set(ids)];
  const order = shuffled ? shuffle(unique) : unique;
  const r = { order, pos: 0, answered: 0, learn: {}, first: {}, last: {}, seq: 0, current: null };
  r.current = pickNext(r, null);
  return r;
};

// Practice splits a big range into parts of about 50 words, as even as possible
// (120 words gives 40 + 40 + 40, not 50 + 50 + 20). Each part is its own round.
export const PART_SIZE = 50;
export const splitParts = (ids, size = PART_SIZE) => {
  const unique = [...new Set(ids)];
  if (!unique.length) return [];
  const count = Math.ceil(unique.length / size);
  const parts = [];
  let start = 0;
  for (let p = 0; p < count; p++) {
    const len = Math.floor(unique.length / count) + (p < unique.length % count ? 1 : 0);
    parts.push(unique.slice(start, start + len));
    start += len;
  }
  return parts;
};

export const inFirstPass = (r) => r.pos < r.order.length;
export const isDone = (r) => r.current === null;

// Cards in the round: answered so far, plus the rest of the first pass, plus every Know it
// still needed. It grows when you press Forgot (+2) or Unsure (+1).
export const totalCards = (r) =>
  r.answered + (r.order.length - r.pos) + Object.values(r.learn).reduce((n, l) => n + l.need, 0);

export const answer = (r, grade) => {
  const id = r.current;
  if (id === null || !["forget", "remind", "easy"].includes(grade)) return r;
  const next = { ...r, learn: { ...r.learn }, last: { ...r.last, [id]: grade }, answered: r.answered + 1, seq: r.seq + 1 };
  if (inFirstPass(r)) {
    next.first = { ...r.first, [id]: grade };
    next.pos = r.pos + 1;
    // Missed words wait for the review, in the order you missed them.
    if (grade !== "easy") next.learn[id] = { need: NEED[grade], due: r.pos - r.order.length, seq: next.seq };
  } else {
    const need = r.learn[id].need;
    const due = next.answered + GAP[grade];
    if (grade === "forget") next.learn[id] = { need: NEED.forget, due, seq: next.seq };
    else if (grade === "remind") next.learn[id] = { need: Math.max(need, NEED.remind), due, seq: next.seq };
    else if (need > 1) next.learn[id] = { need: need - 1, due, seq: next.seq };
    else delete next.learn[id];
  }
  next.current = pickNext(next, id);
  return next;
};

// What to save for a word after an answer. Know it on a word that still needs another Know it
// in this round is saved as Unsure, so leaving early doesn't mark a half-learned word as known.
export const statusToSave = (after, id, grade) => (grade === "easy" && after.learn[id] ? "remind" : grade);

// What the screen shows: card n of total, words known so far, and whether this card is a review.
export const roundView = (r) => ({
  card: Math.min(r.answered + 1, totalCards(r)),
  total: totalCards(r),
  words: r.order.length,
  known: Object.keys(r.first).length - Object.keys(r.learn).length,
  review: !inFirstPass(r) && r.current !== null,
  reason: r.current !== null ? r.last[r.current] : undefined,
});

// How you did the first time you saw each word, for the end-of-round summary.
export const firstPassTally = (r) => {
  const t = { forget: 0, remind: 0, easy: 0 };
  Object.values(r.first).forEach((g) => { t[g]++; });
  return t;
};
