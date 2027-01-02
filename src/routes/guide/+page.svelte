<script lang="ts">
	import { goto } from '$app/navigation';
	import { GLOSSARY } from '#lib/data/glossary';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { sortLessonsByCurriculum } from '#lib/utils/state-utils';
	import { findNextLesson } from '#lib/utils/guidance';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import VoiceCheckPanel from '#lib/components/VoiceCheckPanel.svelte';
	import PageMeta from '#lib/components/PageMeta.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	let sortedLessons = $derived(
		sortLessonsByCurriculum(workspace.state.lessons, workspace.state.phases)
	);
	let nextLesson = $derived(
		findNextLesson(sortedLessons, workspace.state.profile.activePhaseId || 'phase-0')
	);
	let hasStarted = $derived(
		workspace.completedLessonsCount > 0 || workspace.state.studyLogs.length > 0
	);

	const KEYBOARD_STEPS: Array<{ os: string; steps: string }> = [
		{
			os: 'Windows',
			steps:
				'Settings → Time & language → Language & region → Add a language → “Chinese (Simplified, China)”. This adds Microsoft Pinyin. Switch keyboards with Win + Space.'
		},
		{
			os: 'macOS',
			steps:
				'System Settings → Keyboard → Text Input → Edit… → + → Chinese, Simplified → “Pinyin – Simplified”. Switch with Ctrl + Space or the 🌐 key.'
		},
		{
			os: 'iPhone / iPad',
			steps:
				'Settings → General → Keyboard → Keyboards → Add New Keyboard → Chinese, Simplified → “Pinyin – QWERTY”. Tap 🌐 to switch.'
		},
		{
			os: 'Android',
			steps:
				'Open Gboard settings → Languages → Add keyboard → Chinese (Simplified) → Pinyin. Long-press the space bar or tap 🌐 to switch.'
		},
		{
			os: 'Chromebook',
			steps:
				'Settings → Advanced → Languages and inputs → Inputs → Add input methods → “Pinyin”. Switch with Ctrl + Shift + Space.'
		},
		{
			os: 'Linux',
			steps:
				'Install Fcitx5 with the Chinese add-ons (or IBus with libpinyin) from your package manager, then add the “Pinyin” input method.'
		}
	];

	const APP_MAP: Array<{ icon: IconName; title: string; href: string; what: string }> = [
		{
			icon: 'clock',
			title: 'Today',
			href: '/',
			what: 'Your home base: what to study next, a 30-minute focus timer, today’s plan and your streak.'
		},
		{
			icon: 'bookmark',
			title: 'Lessons',
			href: '/lessons',
			what: 'The step-by-step course. Do lessons in order — each one tells you exactly what to click and practise.'
		},
		{
			icon: 'book',
			title: 'Stories & Grammar',
			href: '/stories',
			what: 'Short readings with audio for your level, plus clear grammar explanations with examples.'
		},
		{
			icon: 'languages',
			title: 'Practice',
			href: '/practice',
			what: 'Tools: sound chart, tone listening quiz, character explorer, your word list, flashcards, typing and voice recording.'
		},
		{
			icon: 'folder',
			title: 'Materials Vault',
			href: '/vault',
			what: 'Built-in study handbooks to read, plus a place for your own notes and files.'
		},
		{
			icon: 'calendar',
			title: 'Weekly Plan',
			href: '/schedule',
			what: 'A suggested 30-minute routine for every day of the week, matched to your level.'
		}
	];

	const FAQ: Array<{ q: string; a: string }> = [
		{
			q: 'Do I need an account?',
			a: 'No. Everything works immediately and your progress is saved in this browser. Creating a free account is optional — it backs up your progress and lets you continue on another device.'
		},
		{
			q: 'I have never studied Chinese. Is this for me?',
			a: 'Yes. Phase 0 assumes zero knowledge. You start with sounds and tones, then your first words, then simple conversations. No prior knowledge of characters is needed.'
		},
		{
			q: 'How long does it take?',
			a: 'At 30 minutes a day, most people finish Phase 0 in about a month and reach comfortable travel conversation (Phase 1) in under a year. Consistency matters more than long sessions.'
		},
		{
			q: 'Simplified or Traditional characters?',
			a: 'HanziPath teaches Simplified characters (used in mainland China and Singapore). The spoken Mandarin is the same everywhere, so your listening and speaking skills transfer fully.'
		},
		{
			q: 'Do I need to speak English?',
			a: 'Explanations are in simple English. If English isn’t your first language, your browser’s built-in “Translate page” feature works on all explanation text — the Chinese examples and audio stay unchanged.'
		},
		{
			q: 'What if I miss a day?',
			a: 'Just continue where you left off. Your next lesson is always shown at the top of the Today page.'
		}
	];

	function startLesson() {
		if (nextLesson) ui.openLessonDrawer(nextLesson.id);
		else void goto('/lessons');
	}
</script>

<PageMeta
	title="Start Here: Learn Mandarin as a Beginner · HanziPath"
	description="How to start learning Mandarin Chinese today: check your audio, follow the lessons in order, study 30 minutes a day, and set up a Chinese keyboard."
/>

<div class="page-header">
	<div class="page-header-copy">
		<h1 class="page-title">Start Here: How to learn with HanziPath</h1>
		<p class="page-subtitle">
			A free, self-paced Mandarin Chinese course for complete beginners. Everything you need is
			built in — follow these 4 steps and you’ll know exactly what to do every day.
		</p>
	</div>
</div>

<ol class="start-steps">
	<li class="card start-step" id="audio">
		<div class="start-step-num">1</div>
		<div class="start-step-body">
			<h2 class="card-title">Check that Chinese audio works</h2>
			<p class="card-desc">
				Mandarin is a tonal language, so hearing it is essential. This takes 30 seconds.
			</p>
			<VoiceCheckPanel />
		</div>
	</li>

	<li class="card start-step">
		<div class="start-step-num">2</div>
		<div class="start-step-body">
			<h2 class="card-title">Follow the lessons in order</h2>
			<p class="card-desc">
				Each lesson is about 30 minutes and gives you a checklist of small steps (“listen to this”,
				“repeat that”). Tick each step as you go, then press <strong>Complete &amp; next</strong> at
				the bottom.
			</p>
			<div class="start-step-actions">
				<button type="button" class="btn btn-primary" onclick={startLesson}>
					<Icon name="play" size={13} />
					{hasStarted ? 'Continue' : 'Start'}: {nextLesson?.title || 'Lesson 1'}
				</button>
				<a href="/lessons" class="btn btn-ghost">See all lessons</a>
			</div>
		</div>
	</li>

	<li class="card start-step">
		<div class="start-step-num">3</div>
		<div class="start-step-body">
			<h2 class="card-title">Study a little every day</h2>
			<p class="card-desc">
				Short daily practice beats long weekend sessions. Open the <strong>Today</strong> page, press
				<strong>Start timer</strong>, follow today’s plan, then log your minutes to keep your streak.
				You can change the daily goal in <em>Settings</em>.
			</p>
			<div class="start-step-actions">
				<a href="/" class="btn">Go to Today</a>
				<a href="/schedule" class="btn btn-ghost">See the weekly plan</a>
			</div>
		</div>
	</li>

	<li class="card start-step">
		<div class="start-step-num">4</div>
		<div class="start-step-body">
			<h2 class="card-title">Move up when you’re ready</h2>
			<p class="card-desc">
				The course has 7 phases, from Phase 0 (total beginner) to Phase 6 (near-native). At the end of
				each phase there is a short checklist of milestones. When you can tick them all, switch to the
				next phase on the Lessons page.
			</p>
		</div>
	</li>
</ol>

<section class="card guide-section" id="keyboard">
	<h2 class="card-title">Optional: type in Chinese</h2>
	<p class="card-desc">
		You don’t need this on day 1 — come back when a lesson asks you to type. You type Chinese by
		writing Pinyin (e.g. <code>nihao</code>) and picking the right characters (你好) from a list.
	</p>
	<details class="help-details">
		<summary>How to add a Chinese Pinyin keyboard</summary>
		<ul class="os-steps">
			{#each KEYBOARD_STEPS as item (item.os)}
				<li><strong>{item.os}:</strong> {item.steps}</li>
			{/each}
		</ul>
	</details>
</section>

<section class="guide-section">
	<h2 class="section-title">What’s in the app</h2>
	<div class="app-map-grid">
		{#each APP_MAP as item (item.href)}
			<a class="app-map-card" href={item.href}>
				<span class="app-map-icon"><Icon name={item.icon} size={18} /></span>
				<span>
					<strong>{item.title}</strong>
					<span class="app-map-what">{item.what}</span>
				</span>
			</a>
		{/each}
	</div>
</section>

<section class="guide-section" id="glossary">
	<h2 class="section-title">Glossary: words you’ll see</h2>
	<p class="card-desc" style="margin-bottom:12px;">
		Throughout the app, underlined words like <span class="term-demo">HSK</span> can be tapped for a
		quick explanation.
	</p>
	<dl class="glossary-list">
		{#each GLOSSARY as g (g.id)}
			<div class="glossary-item" id="glossary-{g.id}">
				<dt>
					{g.term}
					{#if g.zh}<span class="glossary-zh" lang="zh-CN">{g.zh}</span>{/if}
				</dt>
				<dd>
					<p>{g.short}</p>
					<p class="glossary-long">{g.long}</p>
				</dd>
			</div>
		{/each}
	</dl>
</section>

<section class="guide-section" id="faq">
	<h2 class="section-title">Common questions</h2>
	<div class="faq-list">
		{#each FAQ as item (item.q)}
			<details class="help-details faq-item">
				<summary>{item.q}</summary>
				<p>{item.a}</p>
			</details>
		{/each}
	</div>
</section>
