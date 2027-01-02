<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { GRADED_STORIES } from '#lib/data/learning-content';
	import { getFocusTimer, getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { stopMandarinSpeech } from '#lib/utils/speech';
	import Icon from './Icon.svelte';

	const workspace = getWorkspace();
	const focusTimer = getFocusTimer();
	const ui = getUi();

	let pathname = $derived(page.url.pathname);

	let syncDotClass = $derived.by(() => {
		if (workspace.syncStatus === 'syncing') return 'syncing';
		if (workspace.syncStatus === 'error' || workspace.syncStatus === 'offline') return 'error';
		if (workspace.authUser && workspace.syncStatus === 'synced') return 'connected';
		return '';
	});

	let syncTitle = $derived.by(() => {
		if (workspace.syncStatus === 'syncing') {
			return workspace.pendingOpsCount > 0
				? `Saving (${workspace.pendingOpsCount})…`
				: 'Syncing…';
		}
		if (workspace.syncStatus === 'offline' && workspace.authUser) {
			return workspace.pendingOpsCount > 0
				? `Offline · ${workspace.pendingOpsCount} saved locally`
				: 'Offline · Saved locally';
		}
		if (workspace.syncStatus === 'error' && workspace.authUser) return 'Sync paused · Retry';
		if (workspace.authUser) return 'Cloud Backup Active';
		return 'Save & Sync Progress';
	});

	let syncSub = $derived.by(() => {
		if (workspace.authUser) {
			return workspace.authUser.email || 'Signed in';
		}
		if (workspace.hasKnownAccount && workspace.pendingOpsCount > 0) {
			const n = workspace.pendingOpsCount;
			return workspace.isOnline
				? `Sign in to back up ${n} change${n === 1 ? '' : 's'}`
				: `Offline · ${n} change${n === 1 ? '' : 's'} will sync later`;
		}
		return 'Saved on this device · Sign in to sync';
	});

	function handleNavClick() {
		stopMandarinSpeech();
		ui.closeMobileSidebar();
	}

	function jumpToTimer() {
		ui.closeMobileSidebar();
		void goto('/');
	}

	function isActive(href: string): boolean {
		if (href === '/') return pathname === '/';
		return pathname.startsWith(href);
	}
</script>

<!-- Mobile Top Bar -->
<header class="mobile-header">
	<button
		type="button"
		class="icon-btn"
		id="mobile-menu-btn"
		aria-label="Open navigation menu"
		aria-expanded={ui.mobileSidebarOpen}
		aria-controls="sidebar"
		onclick={() => ui.toggleMobileSidebar()}
	>
		<Icon name="menu" size={20} />
	</button>

	<a href="/" class="brand-inline" onclick={handleNavClick}>
		<span class="seal-badge sm" aria-hidden="true">汉</span>
		<span class="brand-name">HanziPath</span>
	</a>

	<div class="mobile-header-right">
		{#if focusTimer.showMini}
			<button
				type="button"
				class="mini-timer-chip"
				id="mobile-timer-chip"
				title="Jump to Focus Timer"
				aria-label="Focus timer status"
				onclick={jumpToTimer}
			>
				<span class="mini-timer-dot {focusTimer.running ? 'running' : 'paused'}"></span>
				<span>{focusTimer.clockStr}</span>
			</button>
		{/if}
		<button
			type="button"
			class="btn btn-sm btn-ghost"
			id="mobile-sync-btn"
			title="Save & Sync Progress"
			onclick={() => ui.openModal({ kind: 'cloud' })}
		>
			<span class="sync-dot {syncDotClass}"></span>
			<span>
				{#if !workspace.authUser}
					Sync
				{:else if workspace.syncStatus === 'synced'}
					Synced
				{:else if workspace.syncStatus === 'offline'}
					Offline
				{:else if workspace.syncStatus === 'error'}
					Retry
				{:else}
					Saving…
				{/if}
			</span>
		</button>
	</div>
</header>

<!-- Sidebar -->
<aside
	class="sidebar {ui.mobileSidebarOpen ? 'open' : ''}"
	id="sidebar"
	aria-label="Workspace navigation"
>
	<div class="sidebar-top">
		<div class="brand-row">
			<a href="/" class="brand" onclick={handleNavClick}>
				<div class="seal-badge" aria-hidden="true">汉</div>
				<div class="brand-text">
					<div class="brand-title">
						HanziPath <span class="hanzi-sub" lang="zh-CN">汉语之路</span>
					</div>
					<div class="brand-meta" id="brand-meta">
						{workspace.state.profile.script} Chinese · {workspace.state.profile.dailyGoalMin}m/day
					</div>
				</div>
			</a>
			<button
				type="button"
				class="icon-btn sidebar-close-btn"
				aria-label="Close navigation menu"
				onclick={() => ui.closeMobileSidebar()}
			>
				<Icon name="close" size={18} />
			</button>
		</div>

		<nav class="nav-list" aria-label="Main navigation">
			<a
				href="/"
				class="nav-item {isActive('/') ? 'active' : ''}"
				aria-current={isActive('/') ? 'page' : undefined}
				onclick={handleNavClick}
			>
				<Icon name="clock" size={17} />
				<span class="nav-label">Today</span>
			</a>

			<a
				href="/guide"
				class="nav-item {isActive('/guide') ? 'active' : ''}"
				aria-current={isActive('/guide') ? 'page' : undefined}
				onclick={handleNavClick}
			>
				<Icon name="compass" size={17} />
				<span class="nav-label">Start Here</span>
			</a>

			<a
				href="/lessons"
				class="nav-item {isActive('/lessons') ? 'active' : ''}"
				aria-current={isActive('/lessons') ? 'page' : undefined}
				onclick={handleNavClick}
			>
				<Icon name="bookmark" size={17} />
				<span class="nav-label">Lessons</span>
				<span class="nav-pill" id="nav-lessons-count">
					{workspace.completedLessonsCount}/{workspace.state.lessons.length}
				</span>
			</a>

			<a
				href="/stories"
				class="nav-item {isActive('/stories') ? 'active' : ''}"
				aria-current={isActive('/stories') ? 'page' : undefined}
				onclick={handleNavClick}
			>
				<Icon name="book" size={17} />
				<span class="nav-label">Stories &amp; Grammar</span>
				<span class="nav-pill" id="nav-stories-count">{GRADED_STORIES.length}</span>
			</a>

			<a
				href="/practice"
				class="nav-item {isActive('/practice') ? 'active' : ''}"
				aria-current={isActive('/practice') ? 'page' : undefined}
				onclick={handleNavClick}
			>
				<Icon name="languages" size={17} />
				<span class="nav-label">Practice</span>
				{#if workspace.hydrated && workspace.reviewCount > 0}
					<span class="nav-pill" id="nav-review-count">{workspace.reviewCount} to review</span>
				{/if}
			</a>

			<a
				href="/vault"
				class="nav-item {isActive('/vault') ? 'active' : ''}"
				aria-current={isActive('/vault') ? 'page' : undefined}
				onclick={handleNavClick}
			>
				<Icon name="folder" size={17} />
				<span class="nav-label">Study Vault</span>
				<span class="nav-pill" id="nav-vault-count">{workspace.state.materials.length}</span>
			</a>

			<a
				href="/schedule"
				class="nav-item {isActive('/schedule') ? 'active' : ''}"
				aria-current={isActive('/schedule') ? 'page' : undefined}
				onclick={handleNavClick}
			>
				<Icon name="calendar" size={17} />
				<span class="nav-label">Weekly Plan</span>
			</a>
		</nav>
	</div>

	<div class="sidebar-footer">
		{#if focusTimer.showMini}
			<div class="sidebar-timer-widget" id="sidebar-timer-widget">
				<button
					type="button"
					class="sidebar-timer-info"
					style="border:none;background:none;padding:0;text-align:left;"
					onclick={jumpToTimer}
				>
					<span class="mini-timer-dot {focusTimer.running ? 'running' : 'paused'}"></span>
					<span class="sidebar-timer-clock">{focusTimer.clockStr}</span>
					<span class="sidebar-timer-status">{focusTimer.running ? 'Focusing' : 'Paused'}</span>
				</button>
				<button
					type="button"
					class="btn btn-xs"
					id="sidebar-timer-toggle"
					onclick={() => focusTimer.toggle()}
				>
					{focusTimer.running ? 'Pause' : 'Resume'}
				</button>
			</div>
		{/if}

		<button
			type="button"
			class="sync-card"
			id="sidebar-sync-card"
			onclick={() => ui.openModal({ kind: 'cloud' })}
		>
			<div class="sync-card-head">
				<span class="sync-dot {syncDotClass}"></span>
				<span class="sync-card-title">{syncTitle}</span>
			</div>
			<div class="sync-card-sub">{syncSub}</div>
		</button>

		<div class="sidebar-actions">
			<button
				type="button"
				class="btn btn-ghost btn-sm"
				id="theme-toggle-btn"
				title="Switch theme"
				onclick={() => void workspace.toggleTheme()}
			>
				<Icon name={workspace.state.profile.theme === 'dark' ? 'sun' : 'moon'} size={14} />
				<span>{workspace.state.profile.theme === 'dark' ? 'Light' : 'Dark'}</span>
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-sm"
				id="open-settings-btn"
				onclick={() => ui.openModal({ kind: 'settings' })}
			>
				Settings
			</button>
		</div>
	</div>
</aside>

<button
	type="button"
	class="sidebar-backdrop {ui.mobileSidebarOpen ? 'open' : ''}"
	aria-label="Close navigation menu"
	aria-hidden={!ui.mobileSidebarOpen}
	tabindex={ui.mobileSidebarOpen ? 0 : -1}
	onclick={() => ui.closeMobileSidebar()}
></button>
