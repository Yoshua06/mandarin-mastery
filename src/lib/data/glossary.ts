// Plain-language glossary for self-taught learners who are new to Chinese-learning jargon.
// Used by the Start Here guide and by inline <Term> tooltips across the app.

export interface GlossaryEntry {
	id: string;
	term: string;
	zh?: string;
	short: string;
	long: string;
}

export const GLOSSARY: GlossaryEntry[] = [
	{
		id: 'mandarin',
		term: 'Mandarin',
		zh: '普通话',
		short: 'The standard spoken Chinese language used in mainland China, Taiwan and Singapore.',
		long: 'Mandarin is the language you are learning to speak and understand. "Chinese" usually refers to Mandarin unless someone says Cantonese, Hokkien, etc.'
	},
	{
		id: 'hanzi',
		term: 'Hanzi (characters)',
		zh: '汉字',
		short: 'Chinese characters — the symbols used to write Chinese.',
		long: 'Each character is one syllable and usually carries meaning. You don’t need an alphabet: you learn characters gradually, a few at a time, starting with the most common ones.'
	},
	{
		id: 'simplified',
		term: 'Simplified Chinese',
		zh: '简体字',
		short: 'The modern character set used in mainland China and Singapore.',
		long: 'HanziPath teaches Simplified characters. Taiwan and Hong Kong use Traditional characters, which look more complex but share the same pronunciation in Mandarin.'
	},
	{
		id: 'pinyin',
		term: 'Pinyin',
		zh: '拼音',
		short: 'Chinese sounds written with the Latin (English) alphabet, plus tone marks.',
		long: 'Pinyin tells you how to pronounce a character, e.g. 你好 = nǐ hǎo. It is also how you type Chinese on a phone or computer. Some letters sound different from English (q ≈ "ch", x ≈ "sh", c ≈ "ts").'
	},
	{
		id: 'tones',
		term: 'Tones',
		zh: '声调',
		short: 'The pitch pattern of a syllable. Changing the tone changes the meaning.',
		long: 'Mandarin has 4 tones plus a light "neutral" tone: 1st ā (high & flat), 2nd á (rising), 3rd ǎ (low), 4th à (falling sharply). mā (妈, mother) and mǎ (马, horse) are different words!'
	},
	{
		id: 'tone-sandhi',
		term: 'Tone sandhi',
		short: 'Rules where a tone changes depending on the next syllable.',
		long: 'Example: two 3rd tones in a row — the first one becomes a 2nd tone, so 你好 nǐ hǎo is spoken ní hǎo. There are only a handful of these rules and HanziPath teaches them in Phase 0.'
	},
	{
		id: 'radical',
		term: 'Radical',
		zh: '部首',
		short: 'A building-block part of a character that often hints at its meaning.',
		long: 'For example 氵 (water) appears in 河 (river), 海 (sea) and 洗 (wash). Learning ~20 common radicals makes new characters much easier to remember.'
	},
	{
		id: 'hsk',
		term: 'HSK',
		zh: '汉语水平考试',
		short: 'The official Chinese proficiency exam. Levels 1 (beginner) to 9 (near-native).',
		long: 'You don’t have to take the exam — HanziPath uses HSK levels as a simple yardstick for "how much Chinese do I know?". HSK 1–2 ≈ survival basics, HSK 3–4 ≈ everyday conversation, HSK 5+ ≈ professional.'
	},
	{
		id: 'cefr',
		term: 'CEFR (A1–C2)',
		short: 'The international scale used for all languages: A1, A2 (beginner) → B1, B2 (intermediate) → C1, C2 (advanced).',
		long: 'If you have learned another language in school, you may already know your level on this scale. It lets you compare your Chinese with your other languages.'
	},
	{
		id: 'phase',
		term: 'Phase',
		short: 'One stage of the HanziPath roadmap. Phase 0 is for total beginners.',
		long: 'There are 7 phases (0–6). Each has lessons, a target vocabulary size and "exit milestones" — a checklist that tells you when you’re ready to move on.'
	},
	{
		id: 'measure-word',
		term: 'Measure word',
		zh: '量词',
		short: 'A small word used between a number and a noun, like "a cup of" in English.',
		long: 'In Chinese you can’t say "two coffee" — you say 两杯咖啡 (two cup coffee). 个 (gè) is the most common, general-purpose measure word.'
	},
	{
		id: 'srs',
		term: 'Flashcards / SRS',
		short: 'Spaced Repetition System: cards you know well come back less often, hard ones come back sooner.',
		long: 'Rate each card honestly (Again / Good / Easy). A few minutes of flashcards a day is the most efficient way to remember vocabulary long-term.'
	},
	{
		id: 'shadowing',
		term: 'Shadowing',
		short: 'Listening to a sentence and immediately repeating it aloud, copying the rhythm and tones.',
		long: 'Use the Typing & Voice tab to record yourself and compare with the native audio. It’s one of the fastest ways to improve pronunciation without a teacher.'
	},
	{
		id: 'graded-story',
		term: 'Graded story',
		short: 'A short reading written only with words suitable for your level.',
		long: 'Start with Pinyin and English turned ON, then turn them OFF on later passes to train real reading.'
	},
	{
		id: 'chengyu',
		term: 'Chengyu',
		zh: '成语',
		short: 'Four-character idioms, like 一目了然 ("clear at a glance").',
		long: 'Common in business and formal Chinese. They appear from Phase 4 onward — you can ignore them as a beginner.'
	}
];

export const GLOSSARY_BY_ID: Record<string, GlossaryEntry> = Object.fromEntries(
	GLOSSARY.map((g) => [g.id, g])
);
