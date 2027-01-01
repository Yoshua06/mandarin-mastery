<script lang="ts">
	import { PUBLIC_SUPABASE_URL } from '$app/env/public';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	let authMode = $state<'signin' | 'signup'>('signin');
	let email = $state('');
	let password = $state('');
	let feedback = $state('');
	let submitting = $state(false);

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		submitting = true;
		feedback = authMode === 'signin' ? 'Signing in…' : 'Creating your account…';

		try {
			if (authMode === 'signup') {
				const res = await workspace.signUp(email.trim(), password);
				if (res.needsEmailConfirmation) {
					feedback =
						'Account created! Check your email to confirm your address, then return here and Sign In.';
					ui.showToast('Check your email to confirm your account!', 'success');
				} else {
					ui.closeModal();
				}
			} else {
				await workspace.signIn(email.trim(), password);
				ui.closeModal();
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : 'Sign-in failed.';
			feedback = msg;
			ui.showToast(msg, 'error');
		} finally {
			submitting = false;
		}
	}

	async function handleSignOut() {
		submitting = true;
		try {
			await workspace.signOut();
			ui.closeModal();
			ui.showToast('Signed out. Your local study progress is still saved on this device.');
		} finally {
			submitting = false;
		}
	}
</script>

{#if workspace.authUser}
	<div class="modal-head">
		<h3>Cloud Backup &amp; Sync</h3>
		<button
			type="button"
			class="icon-btn"
			aria-label="Close dialog"
			onclick={() => ui.closeModal()}
		>
			<Icon name="close" size={16} />
		</button>
	</div>

	<div class="callout" style="margin-bottom:14px;">
		<strong>Signed in as:</strong>
		{workspace.authUser.email || workspace.authUser.id}<br />
		<strong>Status:</strong>
		{#if workspace.pendingOpsCount > 0}
			{workspace.pendingOpsCount} change{workspace.pendingOpsCount === 1 ? '' : 's'} waiting to sync
		{:else}
			All lessons, flashcards, notes, and study logs are backed up.
		{/if}
		<details class="help-details" style="margin-top:8px;">
			<summary>Sync details</summary>
			<p style="margin:6px 0 0;font-size:12px;">
				Live sync: {workspace.realtimeConnected ? 'Connected' : 'Connecting…'}
				{#if workspace.lastSyncMs !== null}
					· Last sync: {workspace.lastSyncMs}ms
				{/if}
				· Private server: <code>{PUBLIC_SUPABASE_URL}</code>
			</p>
		</details>
	</div>

	<div class="modal-footer" style="justify-content:space-between;">
		<button
			type="button"
			class="btn btn-danger btn-sm"
			disabled={submitting}
			onclick={handleSignOut}
		>
			Sign Out
		</button>
		<div style="display:flex;gap:8px;flex-wrap:wrap;">
			<button
				type="button"
				class="btn btn-sm"
				disabled={workspace.syncStatus === 'syncing'}
				onclick={() => void workspace.pullDeltaFromCloud({ full: false })}
			>
				Refresh from Cloud
			</button>
			<button
				type="button"
				class="btn btn-sm btn-primary"
				disabled={workspace.syncStatus === 'syncing'}
				onclick={() =>
					workspace.pendingOpsCount > 0
						? void workspace.flushOutboxNow()
						: void workspace.pushFullWorkspaceNow()}
			>
				{workspace.pendingOpsCount > 0 ? `Save (${workspace.pendingOpsCount}) Now` : 'Sync Now'}
			</button>
		</div>
	</div>
{:else}
	<div class="modal-head">
		<h3>Save &amp; Sync Across Devices</h3>
		<button
			type="button"
			class="icon-btn"
			aria-label="Close dialog"
			onclick={() => ui.closeModal()}
		>
			<Icon name="close" size={16} />
		</button>
	</div>

	<div class="callout" style="margin-bottom:14px;">
		<strong>Optional — HanziPath works right away without an account.</strong><br />
		Sign in or create a free private account if you want to back up your lessons, streak, vocabulary,
		notes, and uploaded files (up to 25 MB each) across your phone, tablet, and computer.
	</div>

	<div class="subtabs" style="margin-bottom:14px;">
		<button
			type="button"
			class="subtab {authMode === 'signin' ? 'active' : ''}"
			onclick={() => {
				authMode = 'signin';
				feedback = '';
			}}
		>
			Sign In
		</button>
		<button
			type="button"
			class="subtab {authMode === 'signup' ? 'active' : ''}"
			onclick={() => {
				authMode = 'signup';
				feedback = '';
			}}
		>
			Create Free Account
		</button>
	</div>

	<form class="form-grid" onsubmit={handleSubmit}>
		<div class="field">
			<label for="auth-email">Email</label>
			<input
				type="email"
				class="input"
				id="auth-email"
				bind:value={email}
				placeholder="you@example.com"
				required
			/>
		</div>
		<div class="field">
			<label for="auth-password">Password (min 6 characters)</label>
			<input
				type="password"
				class="input"
				id="auth-password"
				bind:value={password}
				minlength={6}
				placeholder="At least 6 characters"
				required
			/>
		</div>
		{#if feedback}
			<div style="font-size:12.5px;color:var(--ink-secondary);">{feedback}</div>
		{/if}
		<div class="modal-footer">
			<button type="button" class="btn" onclick={() => ui.closeModal()}>
				Keep Studying Without Account
			</button>
			<button type="submit" class="btn btn-primary" disabled={submitting}>
				{authMode === 'signin' ? 'Sign In & Sync' : 'Create Account'}
			</button>
		</div>
	</form>
{/if}
