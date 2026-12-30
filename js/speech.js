// Mandarin Chinese (zh-CN) Speech Synthesis helper using the browser Web Speech API.

let cachedVoice = null;
let sequenceToken = 0;

function pickChineseVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  // Prefer natural Mainland Simplified Mandarin voices (Tingting, Xiaoxiao, Google 普通话, Yunjian)
  const preferredOrder = [
    (v) => /zh[-_]CN/i.test(v.lang) && /tingting|xiaoxiao|google|yunjian|sinji|huihui/i.test(v.name),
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
  const refreshVoices = () => {
    cachedVoice = null;
    pickChineseVoice();
  };
  if (typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
  } else {
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }
}

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopMandarinSpeech() {
  sequenceToken += 1;
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

function createMandarinUtterance(text, { slow = false } = {}) {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = slow ? 0.62 : 0.94;
  utterance.pitch = 1.0;

  const voice = cachedVoice || pickChineseVoice();
  if (voice) utterance.voice = voice;
  return utterance;
}

export function speakMandarin(text, { slow = false, onEnd = null } = {}) {
  if (!text || !isSpeechSupported()) return false;
  try {
    sequenceToken += 1;
    window.speechSynthesis.cancel();
    const utterance = createMandarinUtterance(text, { slow });
    if (onEnd) {
      utterance.onend = () => onEnd();
      utterance.onerror = () => onEnd();
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function speakMandarinSequence(lines, { slow = false, onLineStart = null, onComplete = null } = {}) {
  if (!Array.isArray(lines) || lines.length === 0 || !isSpeechSupported()) return false;
  try {
    const token = ++sequenceToken;
    window.speechSynthesis.cancel();

    const playAt = (index) => {
      if (token !== sequenceToken) return;
      if (index >= lines.length) {
        onComplete?.();
        return;
      }

      const text = String(lines[index] || '').trim();
      if (!text) {
        playAt(index + 1);
        return;
      }

      const utterance = createMandarinUtterance(text, { slow });
      onLineStart?.(index);

      utterance.onend = () => {
        if (token !== sequenceToken) return;
        setTimeout(() => playAt(index + 1), 220);
      };
      utterance.onerror = () => {
        if (token !== sequenceToken) return;
        onComplete?.();
      };

      window.speechSynthesis.speak(utterance);
    };

    playAt(0);
    return true;
  } catch {
    onComplete?.();
    return false;
  }
}
