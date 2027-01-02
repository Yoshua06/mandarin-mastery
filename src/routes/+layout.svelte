<script lang="ts">
	import '@fontsource-variable/plus-jakarta-sans/wght.css';
	import '#lib/styles/app.css';
	import { invalidate } from '$app/navigation';
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { onMount, tick, untrack } from 'svelte';
	import { initAppContext } from '#lib/stores/context.svelte';
	import { stopMandarinSpeech } from '#lib/utils/speech';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import LessonDrawer from '#lib/components/LessonDrawer.svelte';
	import ModalHost from '#lib/components/modals/ModalHost.svelte';
	import ToastStack from '#lib/components/ToastStack.svelte';
	import VoiceBanner from '#lib/components/VoiceBanner.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const { workspace, focusTimer, ui } = initAppContext();

	// Seed request-isolated SSR store synchronously so initial HTML reflects authenticated user state
	if (!browser) {
		untrack(() => workspace.seedFromServer(data.authUser, data.initialSnapshot));
	}

	onMount(() => {
		workspace.onAuthEvent = (expiresAt) => {
			if (expiresAt === undefined || expiresAt !== data.authUser?.exp) {
				void invalidate('supabase:auth');
			}
		};
		void workspace.initClient(data.authUser, data.initialSnapshot);

		const onOnline = () => workspace.handleOnlineChange(true);
		const onOffline = () => workspace.handleOnlineChange(false);
		const onPageHide = () => {
			workspace.flushOnPageHide();
			stopMandarinSpeech();
		};
		const onVisibilityChange = () => {
			if (document.visibilityState === 'hidden') {
				workspace.flushOnPageHide();
			} else {
				workspace.tickClock();
			}
		};
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				if (ui.modal) {
					ui.closeModal();
				} else if (ui.activeDrawerLessonId) {
					ui.closeLessonDrawer();
				} else if (ui.mobileSidebarOpen) {
					ui.closeMobileSidebar();
				}
			}
		};

		window.addEventListener('online', onOnline);
		window.addEventListener('offline', onOffline);
		window.addEventListener('pagehide', onPageHide);
		document.addEventListener('visibilitychange', onVisibilityChange);
		window.addEventListener('keydown', onKeyDown);

		return () => {
			workspace.onAuthEvent = null;
			window.removeEventListener('online', onOnline);
			window.removeEventListener('offline', onOffline);
			window.removeEventListener('pagehide', onPageHide);
			document.removeEventListener('visibilitychange', onVisibilityChange);
			window.removeEventListener('keydown', onKeyDown);
			workspace.destroy();
			focusTimer.destroy();
			ui.destroy();
		};
	});

	// Mirror server-confirmed session changes into the store. Only `data` is tracked: reacting to
	// the store's own authUser would undo a sign-in before the refreshed session data arrives.
	$effect(() => {
		if (!browser) return;
		const nextUser = data.authUser;
		untrack(() => {
			if (workspace.hydrated) void workspace.syncAuthFromLayout(nextUser);
		});
	});

	$effect(() => {
		if (!browser) return;
		document.body.classList.toggle('overlay-open', ui.hasOpenOverlay);
	});

	$effect(() => {
		if (!browser) return;
		void page.url.href;
		const prefix = focusTimer.running ? `${focusTimer.clockStr} · ` : '';
		void tick().then(() => {
			document.title = prefix + document.title.replace(/^\d+:\d{2} · /, '');
		});
	});
</script>

<a class="skip-link" href="#main-content">Skip to content</a>

<div class="app-shell">
	<Sidebar />
	<main class="main-content" id="main-content">
		<VoiceBanner />
		{@render children()}
	</main>
</div>

<LessonDrawer />
<ModalHost />
<ToastStack />
