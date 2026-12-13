import { useCallback, useEffect, useState } from "react";
import Head from "next/head";
import WORDS from "../data/words.json";
import {
  loadProgress, saveProgress, loadSettings, saveSettings,
  grade as gradeWord, resetAll, shuffle,
} from "../lib/progress";
import { createRound, answer, isDone, totalCards, roundView, firstPassTally, statusToSave, splitParts, PART_SIZE } from "../lib/session";
import { speak } from "../lib/speak";
import {
  LEVELS, buildLessons, lessonName, keysOf as keysOfLessons, lessonStats, lessonStatus, lessonCount,
  describeRange as describeLessonRange, resolvePracticeKeys,
} from "../lib/lessons";

// ── Static lesson index ─────────────────────────────────────
const BY_ID = Object.fromEntries(WORDS.map((w) => [w.id, w]));
const LESSONS = buildLessons(WORDS);
const LESSON_BY_KEY = Object.fromEntries(LESSONS.map((l) => [l.key, l]));
const keysOf = (level) => keysOfLessons(LESSONS, level);
const describeRange = (keys) => describeLessonRange(keys, LESSONS);

// Stored status names stay forget / remind / easy so saved progress keeps working;
// only the words people see changed.
const GRADES = [
  { status: "forget", label: "Forgot", key: "1", icon: ["M18 6 6 18", "m6 6 12 12"] },
  { status: "remind", label: "Unsure", key: "2", icon: ["M7.5 8a4.5 4.5 0 1 1 6.5 4c-1.3.7-2 1.6-2 3", "M12 20h.01"] },
  { status: "easy", label: "Know it", key: "3", icon: ["M20 6 9 17l-5-5"] },
];

// ── Icons (Lucide, stroke) ──────────────────────────────────
const Icon = ({ d, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.map((p, i) => <path key={i} d={p} />)}
  </svg>
);
const ICON_BACK = ["m15 18-6-6 6-6"];
const ICON_NEXT = ["m9 18 6-6-6-6"];
const ICON_SOUND = [
  "M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z",
  "M16 9a5 5 0 0 1 0 6",
  "M19.4 18.4a9 9 0 0 0 0-12.7",
];

const SpeakBtn = ({ text, label, small }) => (
  <button type="button" className={`speak${small ? " sm" : ""}`} aria-label={label}
    onClick={(e) => { e.stopPropagation(); speak(text); }}>
    <Icon d={ICON_SOUND} size={small ? 18 : 20} />
  </button>
);

const TopBar = ({ title, onBack, right }) => (
  <div className="top">
    <button type="button" className="icon-btn back" aria-label="Back" onClick={onBack}><Icon d={ICON_BACK} /></button>
    {typeof title === "string" ? <h1 className="page-title">{title}</h1> : title}
    {right ?? <span className="top-spacer" />}
  </div>
);

// ── App ─────────────────────────────────────────────────────
export default function App() {
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState({});
  const [settings, setSettings] = useState({ lastLesson: null, practice: null });
  const [screen, setScreen] = useState("home"); // home | study | practice | session
  const [level, setLevel] = useState(3);
  const [session, setSession] = useState(null);

  useEffect(() => {
    const s = loadSettings();
    setProgress(loadProgress());
    setSettings(s);
    if (s.lastLesson) setLevel(s.lastLesson.level);
    setReady(true);
  }, []);

  const updateSettings = (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
  };

  const practiceKeys = resolvePracticeKeys(settings, LESSONS);

  const startSession = (s) => { setSession({ flipped: false, added: 0, ...s }); setScreen("session"); };

  // Study: the words in the lesson you don't know yet (or all of them for Start over).
  const studyLesson = (l, { all = false } = {}) => {
    updateSettings({ lastLesson: { level: l.level, lesson: l.lesson } });
    const ids = all ? l.ids : l.ids.filter((id) => progress[id]?.status !== "easy");
    startSession({ kind: "study", lessonKey: l.key, title: lessonName(l.level, l.lesson), round: createRound(ids) });
  };

  // Practice: every word in the picked lessons, shuffled, in parts of about 50 words.
  const practicePart = (base, part) => {
    const many = base.parts.length > 1;
    startSession({ ...base, part, title: many ? `Practice · Part ${part + 1} of ${base.parts.length}` : "Practice",
      round: createRound(base.parts[part], { shuffled: false }) });
  };
  const practice = (keys) => {
    const ids = keys.flatMap((k) => LESSON_BY_KEY[k]?.ids || []);
    practicePart({ kind: "practice", keys, subtitle: describeRange(keys), parts: splitParts(shuffle(ids)) }, 0);
  };

  const onGrade = useCallback((status) => {
    const s = session;
    if (!s || !s.flipped || isDone(s.round)) return;
    const id = s.round.current;
    const round = answer(s.round, status);
    const nextProgress = gradeWord(progress, id, statusToSave(round, id, status));
    saveProgress(nextProgress);
    setProgress(nextProgress);
    // Cards this answer added to the round (Forgot +2, Unsure +1), shown next to the count.
    const added = totalCards(round) - totalCards(s.round);
    setSession({ ...s, round, flipped: false, added });
  }, [session, progress]);

  const flip = useCallback(() => setSession((s) => (s && !s.flipped ? { ...s, flipped: true } : s)), []);

  const leaveSession = () => { setScreen(session?.kind === "practice" ? "practice" : "study"); setSession(null); };

  // Keyboard in a session: Space/Enter flips, 1/2/3 grade, Esc leaves.
  useEffect(() => {
    if (screen !== "session" || !session) return;
    const onKey = (e) => {
      if (e.target.closest?.("select, input, textarea")) return;
      if (e.key === "Escape") return leaveSession();
      if (isDone(session.round)) return;
      if ((e.key === " " || e.key === "Enter") && !session.flipped) { e.preventDefault(); flip(); }
      const g = GRADES.find((x) => x.key === e.key);
      if (g && session.flipped) onGrade(g.status);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  let body = null;
  if (!ready) body = <HomeScreen last={null} goStudy={() => {}} goPractice={() => {}} reset={() => {}} />; // shown before saved progress loads
  else if (screen === "session" && session) {
    body = (
      <Session session={session} progress={progress} flip={flip} onGrade={onGrade} exit={leaveSession}
        again={() => session.kind === "practice" ? practice(session.keys) : studyLesson(LESSON_BY_KEY[session.lessonKey])}
        nextPart={() => practicePart(session, session.part + 1)}
        startOver={() => studyLesson(LESSON_BY_KEY[session.lessonKey], { all: true })} />
    );
  } else if (screen === "study") {
    body = <StudyList level={level} setLevel={setLevel} progress={progress} last={settings.lastLesson}
      open={(l) => studyLesson(l)} back={() => setScreen("home")} />;
  } else if (screen === "practice") {
    body = <PracticePicker keys={practiceKeys} setKeys={(keys) => updateSettings({ practice: keys })}
      start={() => practice(practiceKeys)} back={() => setScreen("home")} />;
  } else {
    body = (
      <HomeScreen last={settings.lastLesson} goStudy={() => setScreen("study")} goPractice={() => setScreen("practice")}
        reset={() => {
          if (window.confirm("Reset all progress on this device? This can't be undone.")) {
            resetAll(); setProgress({}); setSettings({ lastLesson: null, practice: null }); setLevel(3);
          }
        }} />
    );
  }

  return (
    <>
      <Head>
        <title>HSK Flashcard</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </Head>
      <main className="app">{body}</main>
    </>
  );
}

// ── Home ────────────────────────────────────────────────────
function HomeScreen({ last, goStudy, goPractice, reset }) {
  return (
    <div className="home">
      <header className="home-head">
        <h1>HSK Flashcard</h1>
        <div className="sub">Standard Course 3 and 4</div>
      </header>

      <button type="button" className="mode study" onClick={goStudy}>
        <span className="glyph han" aria-hidden="true">学</span>
        <span className="mode-title">Study</span>
        <span className="mode-desc">One lesson at a time. Words you forget come back more often.</span>
        {last && <span className="mode-pill">Last: {lessonName(last.level, last.lesson)}</span>}
      </button>

      <button type="button" className="mode practice" onClick={goPractice}>
        <span className="glyph han" aria-hidden="true">练</span>
        <span className="mode-title">Practice</span>
        <span className="mode-desc">Pick a range, like all of HSK 3, and shuffle it.</span>
      </button>

      <div className="home-foot">
        <span>Progress is saved on this device</span>
        <button type="button" className="link-btn" onClick={reset}>Reset progress</button>
      </div>
    </div>
  );
}

// ── Study: pick a lesson ────────────────────────────────────
function StudyList({ level, setLevel, progress, last, open, back }) {
  return (
    <>
      <TopBar title="Study" onBack={back} />
      <div className="tabs" role="tablist" aria-label="HSK level">
        {LEVELS.map((lv) => (
          <button key={lv} type="button" role="tab" className="tab" aria-selected={level === lv} onClick={() => setLevel(lv)}>
            HSK {lv}
          </button>
        ))}
      </div>
      <div className="lessons">
        {LESSONS.filter((l) => l.level === level).map((l) => {
          const total = l.ids.length;
          const c = lessonStats(l, progress);
          const st = lessonStatus(c, total);
          const isLast = last && last.level === l.level && last.lesson === l.lesson;
          return (
            <button key={l.key} type="button" className={`lesson${isLast ? " current" : ""}`} onClick={() => open(l)}>
              <span className="mid">
                <span className="name">Lesson {l.lesson}</span>
                <span className={`status ${st.tone}`}>{st.text}</span>
              </span>
              <span className="count">{lessonCount(c, total)}</span>
              <Icon d={ICON_NEXT} size={16} />
            </button>
          );
        })}
      </div>
    </>
  );
}

// ── Practice: pick a range ──────────────────────────────────
function PracticePicker({ keys, setKeys, start, back }) {
  const sel = new Set(keys);
  const total = keys.reduce((n, k) => n + LESSON_BY_KEY[k].ids.length, 0);
  const same = (ks) => ks.length === sel.size && ks.every((k) => sel.has(k));
  const quick = [
    { label: "All HSK 3", keys: keysOf(3) },
    { label: "All HSK 4", keys: keysOf(4) },
    { label: "Everything", keys: keysOf() },
  ];
  const toggle = (k) => {
    const s = new Set(sel);
    s.has(k) ? s.delete(k) : s.add(k);
    setKeys(keysOf().filter((x) => s.has(x)));
  };

  return (
    <div className="picker">
      <TopBar title="Practice" onBack={back} />
      <div className="chips">
        {quick.map((q) => (
          <button key={q.label} type="button" className="chip" aria-pressed={same(q.keys)} onClick={() => setKeys(q.keys)}>{q.label}</button>
        ))}
      </div>
      {LEVELS.map((lv) => (
        <section key={lv} className="level" aria-label={`HSK ${lv} lessons`}>
          <div className="level-head"><span>HSK {lv}</span><span className="sub">Lessons</span></div>
          <div className="grid">
            {LESSONS.filter((l) => l.level === lv).map((l) => (
              <button key={l.key} type="button" className="cell" aria-pressed={sel.has(l.key)}
                aria-label={`${lessonName(l.level, l.lesson)}, ${l.ids.length} words`} onClick={() => toggle(l.key)}>
                {l.lesson}
              </button>
            ))}
          </div>
        </section>
      ))}
      <div className="picker-bar">
        <div className="range">
          {total ? describeRange(keys) : "Pick at least one lesson"}
          {total > PART_SIZE && <span className="parts">In {Math.ceil(total / PART_SIZE)} parts of about {PART_SIZE} words</span>}
        </div>
        <button type="button" className="btn primary" disabled={!total} onClick={start}>
          {total ? `Shuffle ${total} words` : "Shuffle"}
        </button>
      </div>
    </div>
  );
}

// ── Session (Study round or Practice) ───────────────────────
function Session({ session, progress, flip, onGrade, exit, again, startOver, nextPart }) {
  const { title, round, flipped, kind, added } = session;
  const view = roundView(round);

  if (isDone(round)) {
    const tally = firstPassTally(round);
    let headline, sub, primary, secondary;
    if (kind === "study") {
      const l = LESSON_BY_KEY[session.lessonKey];
      headline = "Lesson done";
      sub = view.words ? `You know all ${l.ids.length} words in this lesson.` : `You already know all ${l.ids.length} words in this lesson.`;
      primary = { label: "Start over", onClick: startOver };
      secondary = { label: "Back to lessons", onClick: exit };
    } else {
      const { parts, part } = session;
      const next = parts[part + 1];
      if (next) {
        const left = parts.slice(part + 1).reduce((n, p) => n + p.length, 0);
        headline = `Part ${part + 1} of ${parts.length} done`;
        sub = `All ${view.words} words known. ${left} words left in ${session.subtitle}.`;
        primary = { label: `Next ${next.length} words`, onClick: nextPart };
        secondary = { label: "Stop here", onClick: exit };
      } else {
        headline = "Practice done";
        sub = parts.length > 1 ? `You went through all ${parts.length} parts of ${session.subtitle}.` : `${session.subtitle}: all ${view.words} words known.`;
        primary = { label: "Practice again", onClick: again };
        secondary = { label: "Change range", onClick: exit };
      }
    }
    return (
      <div className="done">
        <div className="done-head">
          <div className="sub">{title}</div>
          <h2>{headline}</h2>
          <div className="done-sub">{sub}</div>
        </div>
        {view.words > 0 && (
          <div className="tally-block">
            <div className="tally-k">First answers this round</div>
            <div className="tally">
              {GRADES.map((g) => (
                <div key={g.status} className={`t-${g.status}`}><span className="n">{tally[g.status]}</span><span className="l">{g.label}</span></div>
              ))}
            </div>
            <div className="note">{round.answered} cards in total</div>
          </div>
        )}
        <div className="stack">
          <button type="button" className="btn primary" onClick={primary.onClick}>{primary.label}</button>
          <button type="button" className="btn" onClick={secondary.onClick}>{secondary.label}</button>
        </div>
      </div>
    );
  }

  const w = BY_ID[round.current];
  // On a review card, say why the word is back so it doesn't look like a mistake.
  const againText = view.reason === "forget" ? "Again · you forgot this one"
    : view.reason === "remind" ? "Again · you were unsure"
    : "Again · one more time to be sure";
  // Long headwords (不但……而且……) shrink to fit the card instead of overflowing it.
  const fit = { "--chars": Math.max(w.h.length, 2) };

  return (
    <>
      <TopBar onBack={exit} title={<div className="label">{title}</div>}
        right={
          <div className="pos" aria-label={`Card ${view.card} of ${view.total}`}>
            {added > 0 && <span className="added" key={view.card}>+{added}</span>}
            <span>{`${view.card}/${view.total}`}</span>
          </div>
        } />
      {/* The bar fills with words known, so it only moves forward even when cards are added. */}
      <div className="progress" aria-label={`${view.known} of ${view.words} words known`}><span style={{ transform: `scaleX(${view.known / view.words})` }} /></div>

      <div
        className={`card${flipped ? "" : " front"}`}
        role={flipped ? undefined : "button"}
        tabIndex={flipped ? undefined : 0}
        aria-label={flipped ? undefined : "Show answer"}
        onClick={flipped ? undefined : flip}
      >
        {view.review && <div className="again">{againText}</div>}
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
            <Icon d={g.icon} size={20} />
            <span>{g.label}</span>
          </button>
        ))}
      </div>
      <div className="keys">Space to flip · 1 Forgot · 2 Unsure · 3 Know it</div>
    </>
  );
}
