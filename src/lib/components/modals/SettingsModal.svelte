<script lang="ts">
	import { untrack } from 'svelte';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import type { WorkspaceState } from '#lib/types/domain';
	import { downloadBlob } from '#lib/utils/download';
	import { todayIso } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	const initial = untrack(() => ({
		dailyGoalMin: workspace.state.profile.dailyGoalMin || 30,
		activePhaseId: workspace.state.profile.activePhaseId || 'phase-0'
	}));

	let dailyGoalMin = $state(initial.dailyGoalMin);
	let activePhaseId = $state(initial.activePhaseId);
	let importInput: HTMLInputElement | undefined = $state();

	async function handleSave(e: SubmitEvent) {
		e.preventDefault();
		await workspace.updatePreferences({
			dailyGoalMin: Math.min(240, Math.max(5, Math.round(Number(dailyGoalMin) || 30))),
			activePhaseId
		});
		ui.closeModal();
		ui.showToast('Preferences saved!', 'success');
	}

	function handleExportJson() {
		const payload = JSON.stringify(
			{ schemaVersion: 4, exportedAt: new Date().toISOString(), state: workspace.state },
			null,
			2
		);
		downloadBlob(
			new Blob([payload], { type: 'application/json' }),
			`hanzipath-backup-${todayIso()}.json`
		);
	}

	async function handleImportChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		try {
			const raw = JSON.parse(await file.text()) as { state?: unknown };
			const candidate = raw && typeof raw === 'object' && 'state' in raw ? raw.state : raw;
			const { workspaceBackupSchema } = await import('#lib/utils/validation');
			const validated = workspaceBackupSchema.safeParse(candidate);
			if (!validated.success) {
				const issue = validated.error.issues[0];
				throw new Error(
					issue ? `Invalid backup (${issue.path.join('.')}: ${issue.message})` : 'Invalid backup file.'
				);
			}
			const restored = validated.data as unknown as WorkspaceState;
			ui.openConfirm({
				title: 'Replace Your Current Progress?',
				message: `Restoring "${file.name}" replaces everything here with the backup: ${restored.lessons.length} lessons, ${restored.vocab.length} words and ${restored.studyLogs.length} study logs. Newer progress not in the backup is lost.`,
				confirmLabel: 'Restore Backup',
				danger: true,
				onConfirm: async () => {
					await workspace.importBackupState(restored);
					ui.showToast('Backup restored!', 'success');
				}
			});
		} catch (err) {
			const msg = err instanceof Error ? err.message : 'Invalid file';
			ui.showToast(`Import failed: ${msg}`, 'error');
		} finally {
			input.value = '';
		}
	}

	function handleReset() {
		ui.openConfirm({
			title: 'Reset Starter Curriculum?',
			message:
				'This clears local progress, custom notes, logs, and uploaded files and restores the fresh self-contained curriculum.',
			confirmLabel: 'Reset Everything',
			danger: true,
			onConfirm: async () => {
				await workspace.resetToStarterCurriculum();
				ui.showToast('Reset to self-contained starter curriculum.');
			}
		});
	}
</script>

<div class="modal-head">
	<h3>Settings &amp; Offline Backup</h3>
	<button
		type="button"
		class="icon-btn"
		aria-label="Close settings"
		onclick={() => ui.closeModal()}
	>
		<Icon name="close" size={16} />
	</button>
</div>

<form class="form-grid" onsubmit={handleSave}>
	<div class="form-row-2">
		<div class="field">
			<label for="set-goal">Daily Study Goal (minutes)</label>
			<input
				type="number"
				class="input"
				id="set-goal"
				min={5}
				max={240}
				bind:value={dailyGoalMin}
			/>
		</div>
		<div class="field">
			<label for="set-phase">Active Learning Phase</label>
			<select class="select" id="set-phase" bind:value={activePhaseId}>
				{#each workspace.state.phases as p (p.id)}
					<option value={p.id}>{p.code} — {p.title}</option>
				{/each}
			</select>
		</div>
	</div>
	<div>
		<button type="submit" class="btn btn-primary">Save Preferences</button>
	</div>
</form>

<div
	style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:10px;"
>
	<div class="section-kicker">Offline JSON Snapshot</div>
	<div style="display:flex;gap:8px;flex-wrap:wrap;">
		<button type="button" class="btn btn-sm" onclick={handleExportJson}>Export JSON ↓</button>
		<button type="button" class="btn btn-sm" onclick={() => importInput?.click()}>
			Import JSON ↑
		</button>
		<input
			type="file"
			bind:this={importInput}
			accept="application/json"
			class="hidden"
			onchange={handleImportChange}
		/>
		<button
			type="button"
			class="btn btn-sm btn-danger"
			style="margin-left:auto;"
			onclick={handleReset}
		>
			Reset Starter Curriculum
		</button>
	</div>
</div>
