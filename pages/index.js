import { useCallback, useEffect, useMemo, useState } from "react";
import Head from "next/head";
import WORDS from "../data/words.json";
import {
  loadProgress, saveProgress, loadSettings, saveSettings,
  grade as gradeWord, resetAll, lessonKey, shuffle,
} from "../lib/progress";
import { speak } from "../lib/speak";

// ── Static lesson index ─────────────────────────────────────
const BY_ID = Object.fromEntries(WORDS.map((w) => [w.id, w]));
const LESSONS = [];
for (const w of WORDS) {
  let l = LESSONS.find((x) => x.level === w.level && x.lesson === w.lesson);
  if (!l) LESSONS.push((l = { level: w.level, lesson: w.lesson, ids: [] }));
  l.ids.push(w.id);
}
LESSONS.sort((a, b) => lessonKey(a.level, a.lesson) - lessonKey(b.level, b.lesson));
const lessonName = (level, lesson) => `HSK ${level} · Lesson ${lesson}`;

const GRADES = [
  { status: "forget", label: "Forgot", key: "1" },
  { status: "remind", label: "Need to remind", key: "2" },
  { status: "easy", label: "Easy", key: "3" },
];
const REQUEUE_GAP = 4; // a forgotten card comes back after this many cards

// ── Icons (Lucide, stroke) ──────────────────────────────────
const Icon = ({ d, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.map((p, i) => <path key={i} d={p} />)}
  </svg>
);
const ICON_BACK = ["m15 18-6-6 6-6"];
const ICON_SOUND = [
  "M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z",
  "M16 9a5 5 0 0 1 0 6",
  "M19.4 18.4a9 9 0 0 0 0-12.7",
];
const ICON_SHUFFLE = [
  "m18 14 4 4-4 4", "m18 2 4 4-4 4",
  "M2 18h1.97a4 4 0 0 0 3.3-1.7l5.46-8.6A4 4 0 0 1 16.03 6H22",
  "M2 6h1.97a4 4 0 0 1 3.3 1.7l.4.6", "M22 18h-5.97a4 4 0 0 1-3.3-1.7l-.4-.6",
];

const SpeakBtn = ({ text, label, small }) => (
  <button type="button" className={`speak${small ? " sm" : ""}`} aria-label={label}
    onClick={(e) => { e.stopPropagation(); speak(text); }}>
    <Icon d={ICON_SOUND} size={small ? 18 : 20} />
  </button>
);

// ── App ─────────────────────────────────────────────────────
export default function Home() {
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState({});
  const [settings, setSettings] = useState({ upTo: null });
  const [level, setLevel] = useState(3);
  const [session, setSession] = useState(null);

  useEffect(() => {
    const s = loadSettings();
    setProgress(loadProgress());
    setSettings(s);
    if (s.upTo) setLevel(s.upTo.level);
    setReady(true);
  }, []);

  const upTo = settings.upTo || { level: 3, lesson: 1 };
  const setUpTo = (u) => {
    const next = { ...settings, upTo: u };
    setSettings(next);
    saveSettings(next);
  };

  const practiceIds = useMemo(() => {
    const max = lessonKey(upTo.level, upTo.lesson);
    return LESSONS.filter((l) => lessonKey(l.level, l.lesson) <= max).flatMap((l) => l.ids);
  }, [upTo.level, upTo.lesson]);

  const pile = (status) => WORDS.filter((w) => progress[w.id]?.status === status).map((w) => w.id);
  const forgotIds = ready ? pile("forget") : [];
  const remindIds = ready ? pile("remind") : [];

  const start = (title, ids, kind) =>
    setSession({ title, kind, queue: shuffle(ids), i: 0, flipped: false, requeued: [], results: {} });

  const openLesson = (l) => {
    if (lessonKey(l.level, l.lesson) > lessonKey(upTo.level, upTo.lesson) || !settings.upTo) {
      setUpTo({ level: l.level, lesson: l.lesson });
    }
    start(lessonName(l.level, l.lesson), l.ids, "study");
  };

  const onGrade = useCallback((status) => {
    const s = session;
    if (!s || !s.flipped || s.i >= s.queue.length) return;
    const id = s.queue[s.i];
    const nextProgress = gradeWord(progress, id, status);
    saveProgress(nextProgress);
    setProgress(nextProgress);
    let queue = s.queue;
    let requeued = s.requeued;
    if (status === "forget" && !requeued.includes(id)) {
      queue = [...queue];
      queue.splice(Math.min(s.i + 1 + REQUEUE_GAP, queue.length), 0, id);
      requeued = [...requeued, id];
    }
    // results keeps each word's latest grade, so a word forgotten then known counts once.
    setSession({ ...s, queue, requeued, i: s.i + 1, flipped: false, results: { ...s.results, [id]: status } });
  }, [session, progress]);

  const flip = useCallback(() => setSession((s) => (s && !s.flipped ? { ...s, flipped: true } : s)), []);

  // Keyboard: Space/Enter flips, 1/2/3 grades, Esc goes home.
  useEffect(() => {
    if (!session) return;
    const onKey = (e) => {
      if (e.target.closest?.("select, input, textarea")) return;
      if (e.key === "Escape") return setSession(null);
      const done = session.i >= session.queue.length;
      if (done) return;
      if ((e.key === " " || e.key === "Enter") && !session.flipped) { e.preventDefault(); flip(); }
      const g = GRADES.find((x) => x.key === e.key);
      if (g && session.flipped) onGrade(g.status);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, flip, onGrade]);

  return (
    <>
      <Head>
        <title>HSK Flashcard</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </Head>
      <main className="app">
        {!ready ? null : session ? (
          <Study session={session} progress={progress} flip={flip} onGrade={onGrade}
            exit={() => setSession(null)}
            reviewAgain={(ids) => start("Review again", ids, "review")} />
        ) : (
          <HomeScreen
            level={level} setLevel={setLevel} progress={progress}
            upTo={upTo} setUpTo={setUpTo} practiceCount={practiceIds.length}
            forgotIds={forgotIds} remindIds={remindIds}
            openLesson={openLesson}
            practice={() => start("Practice", practiceIds, "practice")}
            review={(status) => start(status === "forget" ? "Forgot" : "Need to remind", status === "forget" ? forgotIds : remindIds, status)}
            reset={() => {
              if (window.confirm("Reset all progress on this device? This can't be undone.")) {
                resetAll(); setProgress({}); setSettings({ upTo: null }); setLevel(3);
              }
            }}
          />
        )}
      </main>
    </>
  );
}

// ── Home ────────────────────────────────────────────────────
function HomeScreen({ level, setLevel, progress, upTo, setUpTo, practiceCount, forgotIds, remindIds, openLesson, practice, review, reset }) {
  const lessons = LESSONS.filter((l) => l.level === level);
  const upKey = lessonKey(upTo.level, upTo.lesson);

  return (
    <>
      <header className="home-head">
        <h1>HSK Flashcard</h1>
        <div className="sub">Standard Course 3 and 4 · progress is saved on this device</div>
      </header>

      <section className="section" aria-labelledby="review-h">
        <h2 id="review-h" className="section-title">Review</h2>
        <div className="piles">
          <button type="button" className={`pile forget${forgotIds.length ? "" : " is-empty"}`} onClick={() => review("forget")} disabled={!forgotIds.length}>
            <span className="n">{forgotIds.length}</span>
            <span className="l">Forgot</span>
            <span className="go">{forgotIds.length ? "Review now" : "Nothing yet"}</span>
          </button>
          <button type="button" className={`pile remind${remindIds.length ? "" : " is-empty"}`} onClick={() => review("remind")} disabled={!remindIds.length}>
            <span className="n">{remindIds.length}</span>
            <span className="l">Need to remind</span>
            <span className="go">{remindIds.length ? "Review now" : "Nothing yet"}</span>
          </button>
        </div>
      </section>

      <section className="section" aria-labelledby="practice-h">
        <h2 id="practice-h" className="section-title">Practice</h2>
        <button type="button" className="practice" onClick={practice}>
          <Icon d={ICON_SHUFFLE} />
          <span className="grow">
            <span className="t">Shuffle all words</span>
            <span className="d">Every lesson up to {lessonName(upTo.level, upTo.lesson)} · {practiceCount} words</span>
          </span>
        </button>
        <label className="range">
          <span>Up to</span>
          <select value={`${upTo.level}-${upTo.lesson}`}
            onChange={(e) => { const [lv, ls] = e.target.value.split("-").map(Number); setUpTo({ level: lv, lesson: ls }); }}>
            {LESSONS.map((l) => (
              <option key={`${l.level}-${l.lesson}`} value={`${l.level}-${l.lesson}`}>{lessonName(l.level, l.lesson)}</option>
            ))}
          </select>
        </label>
      </section>

      <section className="section" aria-labelledby="study-h">
        <h2 id="study-h" className="section-title">Study a lesson</h2>
        <div className="tabs" role="tablist">
          {[3, 4].map((lv) => (
            <button key={lv} type="button" role="tab" className="tab" aria-selected={level === lv} onClick={() => setLevel(lv)}>
              HSK {lv}
            </button>
          ))}
        </div>
        <div className="lessons">
          {lessons.map((l) => {
            const n = l.ids.length;
            const c = { easy: 0, remind: 0, forget: 0 };
            l.ids.forEach((id) => { const s = progress[id]?.status; if (s) c[s]++; });
            const current = lessonKey(l.level, l.lesson) === upKey;
            return (
              <button key={l.lesson} type="button" className={`lesson${current ? " current" : ""}`} onClick={() => openLesson(l)}>
                <span className="num">Lesson {l.lesson}</span>
                <span className="mid">
                  <span className="preview han">{l.ids.slice(0, 5).map((id) => BY_ID[id].h).join("  ")}</span>
                  <span className="bar" aria-hidden="true">
                    <span className="e" style={{ width: `${(c.easy / n) * 100}%` }} />
                    <span className="r" style={{ width: `${(c.remind / n) * 100}%` }} />
                    <span className="f" style={{ width: `${(c.forget / n) * 100}%` }} />
                  </span>
                </span>
                <span className="count">{c.easy}/{n}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="foot">
        <button type="button" className="link-btn" onClick={reset}>Reset progress</button>
      </div>
    </>
  );
}

// ── Study session ───────────────────────────────────────────
function Study({ session, flip, onGrade, exit, reviewAgain }) {
  const { title, queue, i, flipped, results } = session;
  const total = queue.length;

  if (!total) {
    return (
      <div className="empty">
        <p>No words here yet.</p>
        <button type="button" className="btn primary" onClick={exit}>Back home</button>
      </div>
    );
  }

  if (i >= total) {
    const tally = { easy: 0, remind: 0, forget: 0 };
    Object.values(results).forEach((st) => tally[st]++);
    const again = Object.keys(results).filter((id) => results[id] !== "easy");
    return (
      <div className="done">
        <div>
          <div className="sub">{title}</div>
          <h2>Done. Nice work!</h2>
        </div>
        <div className="tally">
          <div style={{ background: "var(--easy-bg)", color: "var(--easy)" }}><span className="n">{tally.easy}</span><span className="l">Easy</span></div>
          <div style={{ background: "var(--remind-bg)", color: "var(--remind)" }}><span className="n">{tally.remind}</span><span className="l">Need to remind</span></div>
          <div style={{ background: "var(--forget-bg)", color: "var(--forget)" }}><span className="n">{tally.forget}</span><span className="l">Forgot</span></div>
        </div>
        <div className="stack">
          {again.length > 0 && (
            <button type="button" className="btn primary" onClick={() => reviewAgain(again)}>
              Review {again.length === 1 ? "this word" : `these ${again.length} words`} again
            </button>
          )}
          <button type="button" className={`btn${again.length ? "" : " primary"}`} onClick={exit}>Back home</button>
        </div>
      </div>
    );
  }

  const w = BY_ID[queue[i]];
  // Long headwords (不但……而且……) shrink to fit the card instead of overflowing it.
  const fit = { "--chars": Math.max(w.h.length, 2) };

  return (
    <>
      <div className="top">
        <button type="button" className="icon-btn back" aria-label="Back home" onClick={exit}><Icon d={ICON_BACK} /></button>
        <div className="label">{title}</div>
        <div className="pos">{i + 1}/{total}</div>
      </div>
      <div className="progress" aria-hidden="true"><span style={{ transform: `scaleX(${i / total})` }} /></div>

      <div
        className={`card${flipped ? "" : " front"}`}
        role={flipped ? undefined : "button"}
        tabIndex={flipped ? undefined : 0}
        aria-label={flipped ? undefined : "Show answer"}
        onClick={flipped ? undefined : flip}
      >
        <div className="word han" lang="zh-CN" style={fit}>{w.h}</div>
        {!flipped ? (
          <div className="hint">Tap to show the answer</div>
        ) : (
          <div className="reveal">
            <div className="pinyin-row">
              <span className="pinyin">{w.p}</span>
              <SpeakBtn text={w.h} label="Play pronunciation" />
            </div>
            <div className="vi" lang="vi">{w.vi}</div>
            <div className="en">{w.en}{w.pos ? ` · ${w.pos}` : ""}</div>
            <div className="example">
              <div className="txt">
                <div className="k">Example</div>
                <div className="zh han" lang="zh-CN">{w.ex}</div>
                <div className="py">{w.exp}</div>
                <div className="tr" lang="vi">{w.exvi}</div>
              </div>
              <SpeakBtn text={w.ex} label="Play example sentence" small />
            </div>
          </div>
        )}
      </div>

      <div className="grades">
        {GRADES.map((g) => (
          <button key={g.status} type="button" className={`grade ${g.status}`} disabled={!flipped} onClick={() => onGrade(g.status)}>
            {g.label}
          </button>
        ))}
      </div>
      <div className="keys">Space to flip · 1 Forgot · 2 Need to remind · 3 Easy</div>
    </>
  );
}
