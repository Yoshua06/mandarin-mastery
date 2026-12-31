import { getContext, setContext } from 'svelte';
import { UiStore } from './ui.svelte';
import { FocusTimerStore } from './timer.svelte';
import { WorkspaceStore } from './workspace.svelte';

const APP_CONTEXT_KEY = Symbol('hanzipath-app-context');

export interface AppContext {
	ui: UiStore;
	focusTimer: FocusTimerStore;
	workspace: WorkspaceStore;
}

/**
 * Creates request-isolated Svelte 5 reactive stores in `+layout.svelte` via `setContext`.
 * Prevents cross-user state leakage across concurrent SSR requests while sharing a single
 * reactive store graph across all descendant pages, drawers, and modals in the browser.
 */
export function initAppContext(): AppContext {
	const ui = new UiStore();
	const focusTimer = new FocusTimerStore(ui);
	const workspace = new WorkspaceStore({ ui, focusTimer });
	const ctx: AppContext = { ui, focusTimer, workspace };
	setContext(APP_CONTEXT_KEY, ctx);
	return ctx;
}

export function getAppContext(): AppContext {
	const ctx = getContext<AppContext | undefined>(APP_CONTEXT_KEY);
	if (!ctx) {
		throw new Error('HanziPath AppContext is not initialized. Ensure initAppContext() runs in +layout.svelte.');
	}
	return ctx;
}

export function getWorkspace(): WorkspaceStore {
	return getAppContext().workspace;
}

export function getFocusTimer(): FocusTimerStore {
	return getAppContext().focusTimer;
}

export function getUi(): UiStore {
	return getAppContext().ui;
}
