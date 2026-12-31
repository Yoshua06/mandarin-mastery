<script lang="ts">
	import { workspace } from '#lib/stores/workspace.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import type { WorkspaceState } from '#lib/types/domain';
	import { downloadBlob } from '#lib/utils/download';
	import { todayIso } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	let dailyGoalMin = $state(30);
	let activePhaseId = $state('phase-0');
	let importInput: HTMLInputElement | undefined = $state();

	$effect(() => {
		dailyGoalMin = workspace.state.profile.dailyGoalMin || 30;
		activePhaseId = workspace.state.profile.activePhaseId || 'phase-0';
	});

	async function handleSave(e: SubmitEvent) {
		e.preventDefault();
		await workspace.updatePreferences({
			dailyGoalMin: Math.min(240, Math.max(5, Number(dailyGoalMin) || 30)),
			activePhaseId
		});
		ui.closeModal();
		ui.showToast('Preferences saved!', 'success');
	}

	function handleExportJson() {
		const payload = JSON.stringify(
			{ schemaVersion: 3, exportedAt: new Date().toISOString(), state: workspace.state },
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
			const parsed = JSON.parse(await file.text()) as { state?: WorkspaceState } & WorkspaceState;
			const nextState = (parsed.state || parsed) as WorkspaceState;
			if (!nextState.phases || !nextState.lessons) {
				throw new Error('Invalid backup file.');
			}
			await workspace.importBackupState(nextState);
			ui.closeModal();
			ui.showToast('Backup restored!', 'success');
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
