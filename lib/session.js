// Builds and updates the card queue for a Study round or a Practice run.
import { shuffle } from "./progress.js";

export const REPEATS = { forget: 3, remind: 2 }; // times a word appears in one Study round
const REQUEUE_GAP = 4; // a card marked Forgot comes back after this many cards

// Study round: every word not yet Easy. New words once, Need to remind twice, Forgot three times.
// Built as passes (all, then remind+forgot, then forgot) so repeats of one word are spread out.
export const buildStudyRound = (ids, progress) => {
  const statusOf = (id) => progress[id]?.status;
  const open = ids.filter((id) => statusOf(id) !== "easy");
  const passes = [
    open,
    open.filter((id) => (REPEATS[statusOf(id)] || 1) >= 2),
    open.filter((id) => (REPEATS[statusOf(id)] || 1) >= 3),
  ];
  const queue = [];
  for (const pass of passes) {
    const p = shuffle(pass);
    if (p.length > 1 && p[0] === queue[queue.length - 1]) p.push(p.shift());
    queue.push(...p);
  }
  // Never show the same word twice in a row. When only one or two words are left,
  // rotating can't separate their repeats, so the back-to-back copy is dropped.
  return noRepeats(queue);
};

const noRepeats = (list) => list.filter((id, i) => id !== list[i - 1]);

// Practice: every selected word once, shuffled.
export const buildPractice = (ids) => shuffle(ids);

// After grading the card at position i:
// Easy drops the word's later repeats. Forgot brings it back once more, as long as it has been
// shown fewer than REPEATS.forget times this round and another card can sit in between
// (so a round always ends, and the same card never shows twice in a row).
export const applyGrade = (queue, i, id, status) => {
  const before = queue.slice(0, i + 1);
  let after = queue.slice(i + 1);
  if (status === "easy") after = after.filter((x) => x !== id);
  const shown = before.filter((x) => x === id).length;
  if (status === "forget" && !after.includes(id) && shown < REPEATS.forget && after.length > 0) {
    after = [...after];
    after.splice(Math.min(REQUEUE_GAP, after.length), 0, id);
  }
  // Dropping a word's repeats can leave another word's two copies side by side.
  return [...before.slice(0, -1), ...noRepeats([id, ...after])];
};
