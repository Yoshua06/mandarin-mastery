<script lang="ts">
	import '#lib/styles/app.css';
	import { invalidate } from '$app/navigation';
	import { browser } from '$app/env';
	import { onMount, untrack } from 'svelte';
	import { initAppContext } from '#lib/stores/context.svelte';
	import { stopMandarinSpeech } from '#lib/utils/speech';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import LessonDrawer from '#lib/components/LessonDrawer.svelte';
	import ModalHost from '#lib/components/modals/ModalHost.svelte';
	import ToastStack from '#lib/components/ToastStack.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const BASE_TITLE = 'HanziPath · 汉语之路 — Self-Contained Mandarin Learning Platform';
	const { workspace, focusTimer, ui } = initAppContext();

	// Seed request-isolated SSR store synchronously so initial HTML reflects authenticated user state
	if (!browser) {
		untrack(() => workspace.seedFromServer(data.authUser, data.initialSnapshot));
	}

	onMount(() => {
		void workspace.initClient(data.supabase, data.authUser, data.initialSnapshot);

		const authSub = data.supabase?.auth.onAuthStateChange((_event, session) => {
			if (session?.expires_at !== data.authUser?.exp) {
				void invalidate('supabase:auth');
			}
		});

		const onOnline = () => workspace.handleOnlineChange(true);
		const onOffline = () => workspace.handleOnlineChange(false);
		const onPageHide = () => {
			workspace.flushOnPageHide();
			stopMandarinSpeech();
		};
		const onVisibilityChange = () => {
			if (document.visibilityState === 'hidden') {
				workspace.flushOnPageHide();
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
			authSub?.data.subscription.unsubscribe();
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

	// Keep client store synchronized if `invalidate('supabase:auth')` updates auth state from another tab
	$effect(() => {
		if (!browser) return;
		const nextUser = data.authUser;
		const sb = data.supabase;
		if (workspace.hydrated) {
			void workspace.syncAuthFromLayout(sb, nextUser);
		}
	});

	$effect(() => {
		if (!browser) return;
		document.body.classList.toggle('overlay-open', ui.hasOpenOverlay);
	});

	$effect(() => {
		if (!browser) return;
		document.title = focusTimer.running ? `${focusTimer.clockStr} · HanziPath` : BASE_TITLE;
	});
</script>

<svelte:head>
	<title>{BASE_TITLE}</title>
	<meta
		name="description"
		content="100% self-contained Simplified Mandarin learning platform with built-in Pinyin Chart, Ear Trainer, Graded Stories, Grammar Handbook, Character Explorer, Typing & Voice Studio, and Supabase Realtime sync."
	/>
</svelte:head>

<div class="app-shell">
	<Sidebar />
	<main class="main-content" id="main-content">
		{@render children()}
	</main>
</div>

<LessonDrawer />
<ModalHost />
<ToastStack />
