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
		feedback =
			authMode === 'signin' ? 'Signing in...' : 'Creating your private Supabase account...';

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
			const msg = err instanceof Error ? err.message : 'Authentication failed.';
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
			ui.showToast('Signed out. Local copy remains in browser storage.');
		} finally {
			submitting = false;
		}
	}
</script>

{#if workspace.authUser}
	<div class="modal-head">
		<h3>Supabase Realtime Cloud Sync</h3>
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
		<strong>Connected as:</strong>
		{workspace.authUser.email || workspace.authUser.id}<br />
		<strong>Project:</strong> <code>{PUBLIC_SUPABASE_URL}</code><br />
		<strong>Sync Engine:</strong> Single-roundtrip Postgres RPC delta sync + coalesced mutation batching +
		zero-refetch Realtime ({workspace.realtimeConnected ? 'Connected' : 'Connecting...'}).<br />
		<strong>Status:</strong>
		{#if workspace.pendingOpsCount > 0}
			{workspace.pendingOpsCount} pending change{workspace.pendingOpsCount === 1 ? '' : 's'} in outbox
		{:else if workspace.lastSyncMs !== null}
			Synced in {workspace.lastSyncMs}ms
		{:else}
			Up to date
		{/if}
		· Strict Row Level Security (RLS) isolates all rows &amp; uploaded files privately.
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
				Delta Pull ↓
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
				{workspace.pendingOpsCount > 0 ? `Flush (${workspace.pendingOpsCount}) ↑` : 'Full Sync ↑'}
			</button>
		</div>
	</div>
{:else}
	<div class="modal-head">
		<h3>Supabase Realtime Cloud Sync</h3>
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
		<strong>Real-time Postgres database + Private File Storage (25 MB/file).</strong><br />
		Create a personal account or sign in to sync your lessons, study streak, vocabulary SRS, notes, and
		uploaded files live across devices via cookie-backed SSR auth &amp; delta RPC sync.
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
			Create Account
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
				placeholder="••••••••"
				required
			/>
		</div>
		{#if feedback}
			<div style="font-size:12.5px;color:var(--ink-secondary);">{feedback}</div>
		{/if}
		<div class="modal-footer">
			<button type="button" class="btn" onclick={() => ui.closeModal()}>
				Continue Local Only
			</button>
			<button type="submit" class="btn btn-primary" disabled={submitting}>
				{authMode === 'signin' ? 'Sign In & Sync' : 'Create Account'}
			</button>
		</div>
	</form>
{/if}
