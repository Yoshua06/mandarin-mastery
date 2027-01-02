import type { Lesson } from '#lib/types/domain';

/**
 * Picks the lesson a learner should do next: an in-progress lesson in the active phase,
 * otherwise the first unstarted one there, otherwise the first unfinished lesson anywhere.
 * Expects lessons already sorted in curriculum order.
 */
export function findNextLesson(sortedLessons: Lesson[], activePhaseId: string): Lesson | undefined {
	return (
		sortedLessons.find((l) => l.phaseId === activePhaseId && l.status === 'in_progress') ||
		sortedLessons.find((l) => l.phaseId === activePhaseId && l.status === 'not_started') ||
		sortedLessons.find((l) => l.status !== 'completed') ||
		sortedLessons[0]
	);
}

export interface PlanBlockLink {
	href: string;
	label: string;
}

// Ordered: more specific keywords first so e.g. "Ear Quiz" doesn't match the generic "Lesson" rule.
const PLAN_LINK_RULES: Array<{ test: RegExp; link: PlanBlockLink }> = [
	{ test: /pinyin (chart|sound)|sound traps/i, link: { href: '/practice?tab=pinyin', label: 'Pinyin Chart' } },
	{ test: /\bear\b|tone[- ]pair|tone quiz/i, link: { href: '/practice?tab=ear', label: 'Ear Trainer' } },
	{ test: /character|radical/i, link: { href: '/practice?tab=characters', label: 'Characters' } },
	{ test: /flashcard/i, link: { href: '/practice?tab=flashcards', label: 'Flashcards' } },
	{ test: /typing|shadow|voice|record/i, link: { href: '/practice?tab=typing', label: 'Typing & Voice' } },
	{ test: /grammar/i, link: { href: '/stories?tab=grammar', label: 'Grammar' } },
	{ test: /story|reread|dialogue|essay|reader/i, link: { href: '/stories?tab=stories', label: 'Stories' } },
	{ test: /vocab bank|personal words/i, link: { href: '/practice?tab=vocab', label: 'Vocab Bank' } },
	{ test: /handbook|vault|materials/i, link: { href: '/vault', label: 'Vault' } },
	{ test: /lesson|checklist/i, link: { href: '/lessons', label: 'Lessons' } }
];

/** Maps a free-text schedule block (e.g. "0–10m: Blind Ear Quiz") to the in-app tool it refers to. */
export function planBlockLink(text: string): PlanBlockLink | null {
	const body = text.replace(/^[^:]*\d+m:\s*/, '');
	for (const rule of PLAN_LINK_RULES) {
		if (rule.test.test(body)) return rule.link;
	}
	return null;
}

/** Splits "0–10m: Do something" into a time label and the activity text. */
export function splitPlanBlock(text: string): { time: string; task: string } {
	const match = text.match(/^(\d+\s*[–-]\s*\d+\s*m)\s*:\s*(.*)$/);
	if (!match) return { time: '', task: text };
	return { time: match[1].replace('m', ' min'), task: match[2] };
}
