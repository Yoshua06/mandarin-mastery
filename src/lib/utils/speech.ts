// Mandarin Chinese (zh-CN) Speech Synthesis helper using the browser Web Speech API.

let cachedVoice: SpeechSynthesisVoice | null = null;
let sequenceToken = 0;
let sequenceTimer: ReturnType<typeof setTimeout> | null = null;

function pickChineseVoice(): SpeechSynthesisVoice | null {
	if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
	const voices = window.speechSynthesis.getVoices() || [];
	if (!voices.length) return null;

	const preferredOrder: Array<(v: SpeechSynthesisVoice) => boolean> = [
		(v) =>
			/zh[-_]CN/i.test(v.lang) &&
			/tingting|xiaoxiao|xiaoyi|yunjian|yunxi|yunyang|huihui|kangkang|yaoyao|google/i.test(v.name),
		(v) => /zh[-_]CN/i.test(v.lang),
		(v) => /zh[-_]Hans/i.test(v.lang),
		(v) => /zh[-_]SG/i.test(v.lang),
		// Avoid picking Cantonese (zh-HK / yue) when practicing Mandarin tones
		(v) => /^zh/i.test(v.lang) && !/HK|yue|cantonese/i.test(`${v.lang} ${v.name}`)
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

export function isSpeechSupported(): boolean {
	return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export type ChineseVoiceStatus = 'unsupported' | 'missing' | 'available';

export interface ChineseVoiceInfo {
	status: ChineseVoiceStatus;
	voiceName: string | null;
}

/**
 * Resolves whether the browser can pronounce Mandarin. Browsers load their voice
 * list lazily, so we wait briefly for `voiceschanged` before concluding a voice is missing.
 */
export function detectChineseVoice(timeoutMs = 2000): Promise<ChineseVoiceInfo> {
	if (!isSpeechSupported()) return Promise.resolve({ status: 'unsupported', voiceName: null });

	const resolveNow = (): ChineseVoiceInfo | null => {
		const voices = window.speechSynthesis.getVoices() || [];
		if (!voices.length) return null;
		const voice = pickChineseVoice();
		return voice
			? { status: 'available', voiceName: voice.name }
			: { status: 'missing', voiceName: null };
	};

	const immediate = resolveNow();
	if (immediate) return Promise.resolve(immediate);

	return new Promise((resolve) => {
		let settled = false;
		const finish = () => {
			if (settled) return;
			settled = true;
			window.speechSynthesis.removeEventListener?.('voiceschanged', onChange);
			resolve(resolveNow() || { status: 'missing', voiceName: null });
		};
		const onChange = () => {
			if (resolveNow()) finish();
		};
		window.speechSynthesis.addEventListener?.('voiceschanged', onChange);
		setTimeout(finish, timeoutMs);
	});
}

export function stopMandarinSpeech(): void {
	sequenceToken += 1;
	if (sequenceTimer) {
		clearTimeout(sequenceTimer);
		sequenceTimer = null;
	}
	if (!isSpeechSupported()) return;
	try {
		window.speechSynthesis.cancel();
	} catch {
		// ignore
	}
}

function createMandarinUtterance(text: string, { slow = false } = {}): SpeechSynthesisUtterance {
	const utterance = new SpeechSynthesisUtterance(text);
	utterance.lang = 'zh-CN';
	utterance.rate = slow ? 0.62 : 0.94;
	utterance.pitch = 1.0;

	const voice = cachedVoice || pickChineseVoice();
	if (voice) utterance.voice = voice;
	return utterance;
}

export function speakMandarin(
	text: string,
	{ slow = false, onEnd }: { slow?: boolean; onEnd?: () => void } = {}
): boolean {
	if (!text || !isSpeechSupported()) return false;
	try {
		const token = ++sequenceToken;
		if (sequenceTimer) {
			clearTimeout(sequenceTimer);
			sequenceTimer = null;
		}
		window.speechSynthesis.cancel();
		const utterance = createMandarinUtterance(text, { slow });
		if (onEnd) {
			utterance.onend = () => {
				if (token === sequenceToken) onEnd();
			};
			utterance.onerror = () => {
				if (token === sequenceToken) onEnd();
			};
		}
		window.speechSynthesis.speak(utterance);
		return true;
	} catch {
		return false;
	}
}

export function speakMandarinSequence(
	lines: string[],
	{
		slow = false,
		onLineStart,
		onComplete
	}: {
		slow?: boolean;
		onLineStart?: (index: number) => void;
		onComplete?: () => void;
	} = {}
): boolean {
	if (!Array.isArray(lines) || lines.length === 0 || !isSpeechSupported()) return false;
	try {
		const token = ++sequenceToken;
		if (sequenceTimer) {
			clearTimeout(sequenceTimer);
			sequenceTimer = null;
		}
		window.speechSynthesis.cancel();

		const playAt = (index: number) => {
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
				sequenceTimer = setTimeout(() => {
					sequenceTimer = null;
					playAt(index + 1);
				}, 220);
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
