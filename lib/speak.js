// Pronunciation through the browser's built-in Chinese voice (no server, works offline on most phones).

let zhVoice = null;

const pickVoice = () => {
  const voices = window.speechSynthesis?.getVoices() || [];
  zhVoice =
    voices.find((v) => v.lang === "zh-CN") ||
    voices.find((v) => v.lang.replace("_", "-").startsWith("zh-CN")) ||
    voices.find((v) => v.lang.startsWith("zh")) ||
    null;
};

if (typeof window !== "undefined" && window.speechSynthesis) {
  pickVoice();
  window.speechSynthesis.onvoiceschanged = pickVoice;
}

export const canSpeak = () =>
  typeof window !== "undefined" && !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== "undefined";

export const speak = (text, rate = 0.8) => {
  if (!canSpeak()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-CN";
  u.rate = rate;
  if (zhVoice) u.voice = zhVoice;
  window.speechSynthesis.speak(u);
};
