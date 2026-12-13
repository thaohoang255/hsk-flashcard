// Progress lives in this browser's localStorage only. No account, no server.
//
// progress[wordId] = { status: "easy" | "remind" | "forget", seen, lapses, last }
// settings = { lastLesson: { level, lesson }, practice: ["4-1", "4-2"] }
//   lastLesson: the lesson last opened in Study; practice: the lessons picked for Practice

const PROGRESS_KEY = "hsk-progress-v1";
const SETTINGS_KEY = "hsk-settings-v1";

const read = (key, fallback) => {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const write = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked (private mode): the session still works, it just isn't saved.
  }
};

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// Anything that isn't a saved-progress object (null, a number, a list) counts as no progress.
export const loadProgress = () => {
  const p = read(PROGRESS_KEY, {});
  return isPlainObject(p) ? p : {};
};
export const saveProgress = (p) => write(PROGRESS_KEY, p);
export const loadSettings = () => {
  const raw = read(SETTINGS_KEY, {});
  const s = isPlainObject(raw) ? raw : {};
  // Earlier versions stored the furthest lesson as upTo.
  const last = s.lastLesson || s.upTo;
  return {
    lastLesson: isPlainObject(last) ? last : null,
    practice: Array.isArray(s.practice) ? s.practice.filter((k) => typeof k === "string") : null,
  };
};
export const saveSettings = (s) => write(SETTINGS_KEY, s);

export const grade = (progress, id, status) => {
  const cur = progress[id] || {};
  const seen = Number.isFinite(cur.seen) ? cur.seen : 0;
  const lapses = Number.isFinite(cur.lapses) ? cur.lapses : 0;
  return {
    ...progress,
    [id]: {
      status,
      seen: seen + 1,
      lapses: lapses + (status === "forget" ? 1 : 0),
      last: Date.now(),
    },
  };
};

export const resetAll = () => {
  window.localStorage.removeItem(PROGRESS_KEY);
  window.localStorage.removeItem(SETTINGS_KEY);
};

// Lessons are ordered HSK3 1–20, then HSK4 1–20.
export const lessonKey = (level, lesson) => level * 100 + lesson;

export const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
