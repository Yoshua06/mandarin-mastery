<script lang="ts">
	import { onDestroy } from 'svelte';
	import { GRADED_STORIES, SHADOW_PROMPTS, TYPING_DRILLS } from '#lib/data/learning-content';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { speakMandarin } from '#lib/utils/speech';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	let inputMode = $state<'pinyin' | 'hanzi'>(
		workspace.state.profile.activePhaseId === 'phase-0' ? 'pinyin' : 'hanzi'
	);
	let userPickedMode = $state(false);
	let phaseFilter = $state('all');
	let typingIndex = $state(0);
	let showHint = $state(true);
	let answerInput = $state('');
	let isComposing = $state(false);
	let result = $state<{ ok: boolean; msg: string } | null>(null);
	let inputEl: HTMLInputElement | undefined = $state();

	$effect(() => {
		if (workspace.hydrated && !userPickedMode) {
			inputMode = workspace.state.profile.activePhaseId === 'phase-0' ? 'pinyin' : 'hanzi';
		}
	});

	let shadowIdx = $state(0);
	let isRecording = $state(false);
	let startingRecording = $state(false);
	let lastRecordingUrl = $state<string | null>(null);

	let mediaRecorder: MediaRecorder | null = null;
	let activeStream: MediaStream | null = null;
	let recordingChunks: Blob[] = [];
	let destroyed = false;

	let drills = $derived.by(() => {
		if (phaseFilter === 'all') return TYPING_DRILLS;
		const filtered = TYPING_DRILLS.filter((d) => d.phaseId === phaseFilter);
		return filtered.length ? filtered : TYPING_DRILLS;
	});

	let safeTypingIdx = $derived(typingIndex % drills.length);
	let drill = $derived(drills[safeTypingIdx]);
	let shadowSource = $state('core');
	let shadowPrompts = $derived(
		GRADED_STORIES.find((s) => s.id === shadowSource)?.lines ?? SHADOW_PROMPTS
	);
	let shadow = $derived(shadowPrompts[shadowIdx % shadowPrompts.length]);

	function normalizePinyin(raw: string): string {
		return raw
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]/g, '');
	}

	function cleanupRecording() {
		if (mediaRecorder && mediaRecorder.state !== 'inactive') {
			try {
				mediaRecorder.onstop = null;
				mediaRecorder.stop();
			} catch {
				// ignore
			}
		}
		if (activeStream) {
			activeStream.getTracks().forEach((t) => t.stop());
			activeStream = null;
		}
		mediaRecorder = null;
		isRecording = false;
	}

	onDestroy(() => {
		destroyed = true;
		cleanupRecording();
		if (lastRecordingUrl) {
			URL.revokeObjectURL(lastRecordingUrl);
			lastRecordingUrl = null;
		}
	});

	function play(text: string, slow = false) {
		const ok = speakMandarin(text, { slow });
		if (!ok) ui.showToast('Speech synthesis unavailable in this browser.', 'error');
	}

	function switchInputMode(mode: 'pinyin' | 'hanzi') {
		userPickedMode = true;
		inputMode = mode;
		result = null;
		answerInput = '';
		inputEl?.focus();
	}

	function handleTypingSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (isComposing) return;
		if (result?.ok) {
			typingIndex = (safeTypingIdx + 1) % drills.length;
			result = null;
			answerInput = '';
			inputEl?.focus();
			return;
		}
		const val = answerInput.trim();
		const isExactHanzi = val === drill.expected;
		const isMatchingPinyin =
			inputMode === 'pinyin' &&
			val.length > 0 &&
			(normalizePinyin(val) === normalizePinyin(drill.hint) ||
				normalizePinyin(val) === normalizePinyin(drill.pinyin));

		if (isExactHanzi || isMatchingPinyin) {
			result = {
				ok: true,
				msg: `Correct! ${drill.expected} (${drill.pinyin}) — press Enter for next word.`
			};
			play(drill.expected);
		} else if (inputMode === 'pinyin') {
			result = {
				ok: false,
				msg: `Try typing "${drill.hint}" (${drill.pinyin} → ${drill.expected}). You typed "${val || '(empty)'}".`
			};
		} else {
			result = {
				ok: false,
				msg: `Expected "${drill.expected}" (${drill.pinyin}). You typed "${val || '(empty)'}". Switch to a Chinese Pinyin keyboard or use Pinyin Mode above.`
			};
		}
		inputEl?.focus();
	}

	function revealAnswer() {
		result = { ok: true, msg: `Answer: ${drill.expected} (${drill.pinyin})` };
		play(drill.expected);
	}

	function skipWord() {
		typingIndex = (safeTypingIdx + 1) % drills.length;
		result = null;
		answerInput = '';
		inputEl?.focus();
	}

	async function toggleRecording() {
		if (isRecording && mediaRecorder) {
			mediaRecorder.stop();
			return;
		}
		if (startingRecording) return;
		if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
			ui.showToast('Microphone recording is not supported in this browser.', 'error');
			return;
		}
		startingRecording = true;
		try {
			const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
			if (destroyed) {
				stream.getTracks().forEach((t) => t.stop());
				return;
			}
			activeStream = stream;
			recordingChunks = [];
			mediaRecorder = new MediaRecorder(stream);
			const mimeType = mediaRecorder.mimeType || 'audio/webm';
			mediaRecorder.ondataavailable = (ev) => {
				if (ev.data.size > 0) recordingChunks.push(ev.data);
			};
			mediaRecorder.onstop = () => {
				stream.getTracks().forEach((t) => t.stop());
				activeStream = null;
				if (!destroyed) {
					if (lastRecordingUrl) URL.revokeObjectURL(lastRecordingUrl);
					lastRecordingUrl = URL.createObjectURL(new Blob(recordingChunks, { type: mimeType }));
				}
				isRecording = false;
				mediaRecorder = null;
			};
			mediaRecorder.start();
			isRecording = true;
		} catch (err) {
			const msg = err instanceof Error ? err.message : 'Permission denied';
			ui.showToast(`Mic access denied: ${msg}`, 'error');
		} finally {
			startingRecording = false;
		}
	}
</script>

<div class="typing-card">
	<div
		style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;"
	>
		<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
			<span class="badge badge-vermilion">Typing Drill ({safeTypingIdx + 1}/{drills.length})</span>
			<select
				class="select"
				style="padding:3px 8px;font-size:12px;"
				aria-label="Filter typing drills by phase"
				value={phaseFilter}
				onchange={(e) => {
					phaseFilter = (e.currentTarget as HTMLSelectElement).value;
					typingIndex = 0;
					result = null;
					answerInput = '';
					inputEl?.focus();
				}}
			>
				<option value="all">All Levels</option>
				<option value="phase-0">Phase 0</option>
				<option value="phase-1">Phase 1</option>
				<option value="phase-2">Phase 2</option>
				<option value="phase-3">Phase 3</option>
			</select>
		</div>
		<div style="display:flex;gap:6px;">
			<button
				type="button"
				class="btn btn-xs {showHint ? '' : 'btn-primary'}"
				onclick={() => {
					showHint = !showHint;
					inputEl?.focus();
				}}
			>
				{showHint ? 'Hide Hint' : 'Show Hint'}
			</button>
			<button type="button" class="btn btn-xs" onclick={() => play(drill.expected)}>
				<Icon name="volume" size={12} /> Hear Word
			</button>
		</div>
	</div>

	<div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin:10px 0 12px;">
		<button
			type="button"
			class="btn btn-xs {inputMode === 'pinyin' ? 'btn-primary' : ''}"
			onclick={() => switchInputMode('pinyin')}
		>
			Pinyin Mode (Any Keyboard)
		</button>
		<button
			type="button"
			class="btn btn-xs {inputMode === 'hanzi' ? 'btn-primary' : ''}"
			onclick={() => switchInputMode('hanzi')}
		>
			Hanzi Mode (Chinese Keyboard)
		</button>
	</div>

	<div style="font-size:22px;font-weight:750;margin-top:6px;">{drill.prompt}</div>
	<div style="font-size:13px;color:var(--ink-secondary);margin-top:4px;">
		{#if inputMode === 'pinyin'}
			{#if showHint}
				Type the Pinyin with any regular keyboard (hint: <code>{drill.hint}</code> →
				<span lang="zh-CN">{drill.expected}</span>, {drill.pinyin})
			{:else}
				Recall mode: type the Pinyin from memory (e.g. <code>nihao</code>)
			{/if}
		{:else if showHint}
			Type the Chinese characters using your OS Pinyin keyboard (hint: <code>{drill.hint}</code> →
			{drill.pinyin})
		{:else}
			Recall mode: type the Simplified Chinese characters from memory
		{/if}
	</div>

	<form onsubmit={handleTypingSubmit}>
		<input
			type="text"
			class="input typing-input"
			bind:this={inputEl}
			bind:value={answerInput}
			oncompositionstart={() => (isComposing = true)}
			oncompositionend={() => (isComposing = false)}
			placeholder={inputMode === 'pinyin' ? 'Type Pinyin (e.g. nihao)…' : 'Type Hanzi here…'}
			lang={inputMode === 'hanzi' ? 'zh-CN' : 'en'}
			autocomplete="off"
		/>
		<div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
			<button type="submit" class="btn btn-primary">
				{result?.ok ? 'Next Word →' : 'Check Answer'}
			</button>
			<button type="button" class="btn" onclick={revealAnswer}>Reveal</button>
			<button type="button" class="btn" onclick={skipWord}>
				Skip <Icon name="arrowRight" size={13} />
			</button>
		</div>
	</form>

	{#if result}
		<div
			style="margin-top:14px;padding:10px 14px;border-radius:var(--radius-sm);background:{result.ok
				? 'var(--jade-soft)'
				: 'var(--danger-soft)'};color:{result.ok ? 'var(--jade)' : 'var(--danger)'};font-weight:650;"
		>
			{result.msg}
		</div>
	{/if}

	<div style="margin-top:12px;font-size:12px;color:var(--ink-muted);">
		Want to type real Chinese characters?
		<a href="/guide#keyboard">2-minute Chinese keyboard setup guide →</a>
	</div>
</div>

<div class="card" style="max-width:600px;margin:0 auto;">
	<div class="card-header-row" style="align-items:center;">
		<div class="card-header-copy">
			<h2 class="card-title">Voice Shadowing Studio</h2>
			<p class="card-desc">
				Listen to the native sentence, record yourself repeating it, then play back to compare tones.
			</p>
		</div>
		<button
			type="button"
			class="btn btn-xs card-header-action"
			onclick={() => (shadowIdx = (shadowIdx + 1) % shadowPrompts.length)}
		>
			Next Sentence <Icon name="arrowRight" size={12} />
		</button>
	</div>

	<div class="shadow-source">
		<label for="shadow-source">Practise</label>
		<select
			class="select"
			id="shadow-source"
			value={shadowSource}
			onchange={(e) => {
				shadowSource = e.currentTarget.value;
				shadowIdx = 0;
			}}
		>
			<option value="core">Everyday sentences</option>
			{#each GRADED_STORIES as s (s.id)}
				<option value={s.id}>{s.title} · {s.titleEn}</option>
			{/each}
		</select>
		<span>{(shadowIdx % shadowPrompts.length) + 1} / {shadowPrompts.length}</span>
	</div>

	<div style="background:var(--bg-subtle);border-radius:var(--radius-md);padding:16px;margin:14px 0;">
		<div style="font-family:var(--font-hanzi);font-size:21px;font-weight:700;" lang="zh-CN">
			{shadow.zh}
		</div>
		<div style="font-size:13.5px;color:var(--accent);margin-top:4px;">{shadow.py}</div>
		<div style="font-size:13px;color:var(--ink-secondary);margin-top:3px;">{shadow.en}</div>
	</div>

	<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
		<button type="button" class="btn btn-sm" onclick={() => play(shadow.zh, false)}>
			<Icon name="volume" size={14} /> Listen Normal
		</button>
		<button type="button" class="btn btn-sm" onclick={() => play(shadow.zh, true)}>
			<Icon name="slow" size={14} /> Listen Slow
		</button>
		<button
			type="button"
			class="btn btn-sm {isRecording ? 'btn-danger' : 'btn-primary'}"
			onclick={toggleRecording}
		>
			{#if isRecording}
				<Icon name="stop" size={13} /> Stop Recording
			{:else}
				<Icon name="mic" size={14} /> Record My Voice
			{/if}
		</button>
	</div>

	{#if lastRecordingUrl}
		<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
			<div class="section-kicker" style="margin-bottom:6px;">
				Your Recording (Compare Against Native Audio)
			</div>
			<audio controls src={lastRecordingUrl} style="width:100%;"></audio>
		</div>
	{/if}
</div>
