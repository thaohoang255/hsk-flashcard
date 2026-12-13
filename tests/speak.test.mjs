// Pronunciation through the browser's speech engine, with a fake engine standing in.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

let n = 0;
const fresh = () => import(`../lib/speak.js?case=${++n}`); // the module picks a voice when it loads

const fakeBrowser = (voices = []) => {
  const calls = [];
  const synth = {
    getVoices: () => voices,
    cancel: () => calls.push("cancel"),
    speak: (u) => calls.push(u),
    onvoiceschanged: null,
  };
  globalThis.window = { speechSynthesis: synth };
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  return { synth, calls, said: () => calls.filter((c) => c !== "cancel") };
};

afterEach(() => { delete globalThis.window; delete globalThis.SpeechSynthesisUtterance; });

test("speech is off when there is no browser", async () => {
  const { canSpeak } = await fresh();
  assert.equal(canSpeak(), false);
});

test("speak does nothing, and does not crash, without a browser", async () => {
  const { speak } = await fresh();
  assert.doesNotThrow(() => speak("你好"));
});

test("speak reads the text in Mandarin at a slower pace", async () => {
  const b = fakeBrowser();
  const { speak } = await fresh();
  speak("你好");
  const [u] = b.said();
  assert.equal(u.text, "你好");
  assert.equal(u.lang, "zh-CN");
  assert.equal(u.rate, 0.8);
});

test("speak can use another pace", async () => {
  const b = fakeBrowser();
  const { speak } = await fresh();
  speak("你好", 1);
  assert.equal(b.said()[0].rate, 1);
});

test("a new tap stops what is still being read", async () => {
  const b = fakeBrowser();
  const { speak } = await fresh();
  speak("一");
  speak("二");
  assert.deepEqual(b.calls.map((c) => (c === "cancel" ? c : c.text)), ["cancel", "一", "cancel", "二"]);
});

test("a mainland Chinese voice is chosen over others", async () => {
  const zhCN = { lang: "zh-CN", name: "Tingting" };
  const b = fakeBrowser([{ lang: "en-US" }, { lang: "zh-TW" }, zhCN]);
  const { speak } = await fresh();
  speak("好");
  assert.equal(b.said()[0].voice, zhCN);
});

test("Android-style zh_CN and other Chinese voices are used when there is no zh-CN", async () => {
  const zh_CN = { lang: "zh_CN" };
  let b = fakeBrowser([{ lang: "en-US" }, zh_CN]);
  (await fresh()).speak("好");
  assert.equal(b.said()[0].voice, zh_CN);
  const zhTW = { lang: "zh-TW" };
  b = fakeBrowser([{ lang: "en-US" }, zhTW]);
  (await fresh()).speak("好");
  assert.equal(b.said()[0].voice, zhTW);
});

test("a voice that loads late is picked up", async () => {
  const voices = [];
  const b = fakeBrowser(voices);
  const { speak } = await fresh();
  const late = { lang: "zh-CN" };
  voices.push(late);
  b.synth.onvoiceschanged();
  speak("好");
  assert.equal(b.said()[0].voice, late);
});

test("speak does not crash in a browser that has speech but no utterance class", async () => {
  fakeBrowser();
  delete globalThis.SpeechSynthesisUtterance;
  const { speak } = await fresh();
  assert.doesNotThrow(() => speak("你好"));
});
