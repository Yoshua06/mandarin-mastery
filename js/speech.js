// Mandarin Chinese (zh-CN) Speech Synthesis helper using the browser Web Speech API.

let cachedVoice = null;

function pickChineseVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  // Prefer natural Mainland Simplified Mandarin voices (Tingting, Meijia, Xiaoxiao, Google 普通话)
  const preferredOrder = [
    (v) => /zh[-_]CN/i.test(v.lang) && /tingting|xiaoxiao|google|yunjian|sinji/i.test(v.name),
    (v) => /zh[-_]CN/i.test(v.lang),
    (v) => /zh[-_]Hans/i.test(v.lang),
    (v) => /^zh/i.test(v.lang),
  ];

  for (const matcher of preferredOrder) {
    const found = voices.find(matcher);
    if (found) {
      cachedVoice = found;
      return found;
    }
  }
  return null;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoice = null;
    pickChineseVoice();
  };
}

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakMandarin(text, { slow = false } = {}) {
  if (!text || !isSpeechSupported()) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = slow ? 0.62 : 0.94;
    utterance.pitch = 1.0;

    const voice = cachedVoice || pickChineseVoice();
    if (voice) utterance.voice = voice;

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
