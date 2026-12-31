import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { createInitialState } from '#lib/data/seed-data';
import type { Database } from '#lib/types/database';
import type {
	Lesson,
	LessonStatus,
	Material,
	Phase,
	StudyLog,
	SyncMutationOp,
	SyncStatus,
	ThemeMode,
	UserProfile,
	VocabItem,
	WorkspaceSnapshotResponse,
	WorkspaceState
} from '#lib/types/domain';
import {
	clearAllStorage,
	deleteFileRecord,
	loadAppState,
	loadLastAccountUserId,
	loadPendingOutbox,
	loadSyncCursor,
	saveAppState,
	saveFileRecord,
	saveLastAccountUserId,
	savePendingOutbox,
	saveSyncCursor
} from '#lib/sync/indexeddb';
import {
	buildFullWorkspaceSeedOps,
	buildWorkspaceReplacementOps,
	lessonToOp,
	materialToOp,
	studyLogToOp,
	vocabToOp,
	workspaceToOp
} from '#lib/sync/mapper';
import {
	applyRealtimeRowChange,
	applyWorkspaceSnapshot,
	coalesceMutationOps,
	opEntityKey,
	realtimeChangeEntityKey,
	type RealtimeRowChange
} from '#lib/sync/outbox';
import {
	deleteFileFromSupabaseStorage,
	fetchWorkspaceSnapshotApi,
	flushMutationsApi,
	subscribeRealtimeDeltas,
	SyncHttpError,
	uploadFileToSupabaseStorage
} from '#lib/sync/engine';
import {
	computeNextReviewIso,
	formatBytes,
	hydrateSeedMetadata,
	migrateStateIfNeeded,
	sortLessonsByCurriculum,
	todayIso,
	uid
} from '#lib/utils/state-utils';
import { toggleMarkdownCheckbox } from '#lib/utils/markdown';
import type { AuthUserInfo } from '../../app';
import type { UiStore } from './ui.svelte';
import type { FocusTimerStore } from './timer.svelte';

const DEBOUNCE_FLUSH_MS = 600;
const BASE_RETRY_MS = 1500;
const MAX_RETRY_MS = 20000;

function applyThemeToDom(theme: ThemeMode): void {
	if (typeof document === 'undefined') return;
	const mode: ThemeMode = theme === 'dark' ? 'dark' : 'light';
	document.documentElement.setAttribute('data-theme', mode);
	try {
		localStorage.setItem('hanzipath_theme', mode);
	} catch {
		// ignore private browsing quota errors
	}
}

export class WorkspaceStore {
	state = $state<WorkspaceState>(createInitialState());
	authUser = $state<AuthUserInfo | null>(null);
	syncStatus = $state<SyncStatus>('local');
	pendingOpsCount = $state(0);
	lastSyncedAt = $state<string | null>(null);
	lastSyncMs = $state<number | null>(null);
	isOnline = $state(true);
	realtimeConnected = $state(false);
	hydrated = $state(false);

	// Derived convenience metrics
	activePhase = $derived(
		this.state.phases.find((p) => p.id === this.state.profile.activePhaseId) ||
			this.state.phases[0]
	);
	completedLessonsCount = $derived(
		this.state.lessons.filter((l) => l.status === 'completed').length
	);
	masteredVocabCount = $derived(this.state.vocab.filter((v) => v.mastery >= 2).length);

	private ui: UiStore;
	private focusTimer: FocusTimerStore;
	private supabase: SupabaseClient<Database> | null = null;
	private outbox: SyncMutationOp[] = [];
	private inFlightBatch: SyncMutationOp[] = [];
	private lastServerCursor: string | null = null;
	private flushTimer: ReturnType<typeof setTimeout> | null = null;
	private retryTimer: ReturnType<typeof setTimeout> | null = null;
	private retryAttempt = 0;
	private isFlushing = false;
	private realtimeChannel: RealtimeChannel | null = null;
	private suppressEchoUntil = 0;
	private bootPromise: Promise<void> | null = null;
	private activeUserIdBooted: string | null = null;
	private authExpiredNotified = false;

	constructor({ ui, focusTimer }: { ui: UiStore; focusTimer: FocusTimerStore }) {
		this.ui = ui;
		this.focusTimer = focusTimer;
	}

	private updatePendingCount(): void {
		this.pendingOpsCount = this.outbox.length + this.inFlightBatch.length;
	}

	private clearSyncTimers(): void {
		if (this.flushTimer) {
			clearTimeout(this.flushTimer);
			this.flushTimer = null;
		}
		if (this.retryTimer) {
			clearTimeout(this.retryTimer);
			this.retryTimer = null;
		}
	}

	private hasPendingOpForEntity(entityKey: string | null): boolean {
		if (!entityKey) return false;
		for (const op of this.outbox) {
			if (opEntityKey(op) === entityKey) return true;
		}
		for (const op of this.inFlightBatch) {
			if (opEntityKey(op) === entityKey) return true;
		}
		return false;
	}

	getPhaseById(id: string): Phase | undefined {
		return this.state.phases.find((p) => p.id === id);
	}

	/**
	 * Synchronous SSR seeding before client hydration so initial HTML already renders real user data
	 * when signed in (or clean starter curriculum when anonymous). Always runs on a request-scoped store.
	 */
	seedFromServer(user: AuthUserInfo | null, snapshot: WorkspaceSnapshotResponse | null): void {
		this.authUser = user;
		this.state = createInitialState();
		this.lastServerCursor = null;
		this.lastSyncedAt = null;
		this.syncStatus = 'local';

		if (user && snapshot && snapshot.exists) {
			const hydrated = applyWorkspaceSnapshot(this.state, snapshot);
			if (hydrated) {
				migrateStateIfNeeded(hydrated);
				hydrateSeedMetadata(hydrated);
				this.state = hydrated;
				this.lastServerCursor = snapshot.server_time;
				this.lastSyncedAt = snapshot.server_time;
				this.syncStatus = 'synced';
			}
		}
	}

	/**
	 * Client-side bootstrap: hydrates IndexedDB local cache + persistent offline outbox,
	 * reconciles with SSR/cloud snapshot via single-RPC delta sync, and opens zero-refetch Realtime.
	 */
	async initClient(
		supabase: SupabaseClient<Database> | null,
		user: AuthUserInfo | null,
		ssrSnapshot: WorkspaceSnapshotResponse | null
	): Promise<void> {
		this.supabase = supabase;
		if (typeof navigator !== 'undefined') {
			this.isOnline = navigator.onLine;
		}

		const targetKey = user?.id || '__local__';
		if (this.bootPromise && this.activeUserIdBooted === targetKey) {
			return this.bootPromise;
		}
		this.activeUserIdBooted = targetKey;

		this.bootPromise = (async () => {
			try {
				const [savedLocal, savedOutbox, savedCursor, lastAccountId] = await Promise.all([
					loadAppState().catch(() => null),
					loadPendingOutbox().catch(() => []),
					loadSyncCursor().catch(() => null),
					loadLastAccountUserId().catch(() => null)
				]);

				const isSwitchingAccount = Boolean(user && lastAccountId && lastAccountId !== user.id);

				if (isSwitchingAccount) {
					// Different authenticated account on a shared browser: isolate local cache & outbox
					this.outbox = [];
					this.lastServerCursor = null;
					await Promise.all([
						savePendingOutbox([]).catch(() => {}),
						saveSyncCursor(null).catch(() => {})
					]);
				} else {
					this.outbox = savedOutbox;
					if (savedCursor && user && savedCursor.userId === user.id) {
						this.lastServerCursor = savedCursor.lastServerTime;
					}
				}
				this.updatePendingCount();

				const hasOfflineEditsForUser =
					Boolean(user && !isSwitchingAccount && this.outbox.length > 0 && savedLocal?.phases && savedLocal?.lessons);

				if (hasOfflineEditsForUser && savedLocal) {
					// Preserve un-flushed offline edits instead of overwriting them with stale SSR snapshot
					const migrated = migrateStateIfNeeded(savedLocal);
					hydrateSeedMetadata(savedLocal);
					this.state = savedLocal;
					if (migrated) await saveAppState(this.state);
				} else if (user && ssrSnapshot && ssrSnapshot.exists) {
					// SSR already fetched fresh snapshot in 1 RPC; apply and save locally
					const baseForMerge = isSwitchingAccount || !savedLocal ? createInitialState() : savedLocal;
					const merged = applyWorkspaceSnapshot(baseForMerge, ssrSnapshot);
					if (merged) {
						migrateStateIfNeeded(merged);
						hydrateSeedMetadata(merged);
						this.state = merged;
						this.lastServerCursor = ssrSnapshot.server_time;
						this.lastSyncedAt = ssrSnapshot.server_time;
						await Promise.all([
							saveAppState(this.state),
							saveSyncCursor({ userId: user.id, lastServerTime: ssrSnapshot.server_time }),
							saveLastAccountUserId(user.id)
						]);
					}
				} else if (!isSwitchingAccount && savedLocal && savedLocal.phases && savedLocal.lessons) {
					const migrated = migrateStateIfNeeded(savedLocal);
					hydrateSeedMetadata(savedLocal);
					this.state = savedLocal;
					if (migrated) await saveAppState(this.state);
				} else {
					this.state = createInitialState();
					await saveAppState(this.state);
				}

				applyThemeToDom(this.state.profile.theme || 'light');
				this.focusTimer.resetToSegment(-1, this.activePhase, this.state.profile.dailyGoalMin);
				this.hydrated = true;

				if (user) {
					await this.connectAuthenticatedUser(user, {
						skipInitialPull: Boolean(ssrSnapshot?.exists) && !hasOfflineEditsForUser,
						showWelcome: false,
						accountSwitched: isSwitchingAccount
					});
				} else {
					this.authUser = null;
					this.syncStatus = 'local';
					await this.unsubscribeRealtime();
				}
			} catch (err) {
				console.error('HanziPath client bootstrap error:', err);
				this.hydrated = true;
			}
		})();

		return this.bootPromise;
	}

	/**
	 * Synchronizes auth state changes propagated by SvelteKit `invalidate('supabase:auth')`
	 * (e.g. sign-in/sign-out in another browser tab or token expiration).
	 */
	async syncAuthFromLayout(
		supabase: SupabaseClient<Database> | null,
		user: AuthUserInfo | null
	): Promise<void> {
		if (!this.hydrated) return;
		this.supabase = supabase;

		const prevId = this.authUser?.id ?? null;
		const nextId = user?.id ?? null;

		if (prevId === nextId) {
			if (user) this.authUser = user;
			return;
		}

		if (!user) {
			this.clearSyncTimers();
			this.outbox = [];
			this.inFlightBatch = [];
			this.updatePendingCount();
			await savePendingOutbox([]).catch(() => {});
			await this.connectAuthenticatedUser(null);
			return;
		}

		await this.connectAuthenticatedUser(user, { showWelcome: false });
	}

	handleOnlineChange(online: boolean): void {
		this.isOnline = online;
		if (online && this.authUser) {
			if (this.outbox.length > 0) {
				void this.flushOutboxNow().then(() => this.pullDeltaFromCloud({ silent: true }));
			} else {
				void this.pullDeltaFromCloud({ silent: true });
			}
		} else if (!online && this.authUser) {
			this.syncStatus = 'offline';
		}
	}

	flushOnPageHide(): void {
		if (!this.authUser || this.isFlushing || this.outbox.length === 0) return;
		this.clearSyncTimers();

		const batch = [...this.outbox];
		this.outbox = [];
		this.inFlightBatch = batch;
		this.isFlushing = true;
		this.updatePendingCount();

		// Keepalive fetch ensures small in-flight edits finish cleanly on tab close / backgrounding
		void flushMutationsApi(batch, { keepalive: true })
			.then(() => {
				this.inFlightBatch = [];
				this.updatePendingCount();
				void savePendingOutbox(this.outbox).catch(() => {});
			})
			.catch(() => {
				// Restore failed ops under any newer edits accumulated if page resumed from bfcache
				this.outbox = coalesceMutationOps(batch, this.outbox);
				this.inFlightBatch = [];
				this.updatePendingCount();
				void savePendingOutbox(this.outbox).catch(() => {});
			})
			.finally(() => {
				this.isFlushing = false;
			});
	}

	destroy(): void {
		this.clearSyncTimers();
		void this.unsubscribeRealtime();
	}

	// ---------- Cloud Session & Realtime Lifecycle ----------

	async connectAuthenticatedUser(
		user: AuthUserInfo | null,
		{ skipInitialPull = false, showWelcome = false, accountSwitched = false } = {}
	): Promise<void> {
		this.authUser = user;
		this.authExpiredNotified = false;

		if (!user) {
			this.clearSyncTimers();
			this.syncStatus = 'local';
			this.realtimeConnected = false;
			this.lastServerCursor = null;
			await this.unsubscribeRealtime();
			await saveSyncCursor(null).catch(() => {});
			return;
		}

		// Guard against cross-account data bleed when signing in as a different user on the same device
		let switched = accountSwitched;
		if (!switched) {
			const prevAccountId = await loadLastAccountUserId().catch(() => null);
			if (prevAccountId && prevAccountId !== user.id) {
				switched = true;
				this.outbox = [];
				this.inFlightBatch = [];
				this.updatePendingCount();
				this.lastServerCursor = null;
				this.state = createInitialState();
				await Promise.all([
					saveAppState(this.state).catch(() => {}),
					savePendingOutbox([]).catch(() => {}),
					saveSyncCursor(null).catch(() => {})
				]);
			}
		}
		await saveLastAccountUserId(user.id).catch(() => {});

		// Flush any queued offline mutations before pulling so local edits are never overwritten
		if (this.outbox.length > 0 && this.isOnline) {
			await this.flushOutboxNow();
		}

		if (!skipInitialPull) {
			this.syncStatus = 'syncing';
			try {
				const cursorToUse =
					!switched && this.lastServerCursor && this.state.lessons.length > 0
						? this.lastServerCursor
						: null;
				const { snapshot, durationMs } = await fetchWorkspaceSnapshotApi(cursorToUse);
				this.lastSyncMs = durationMs;

				if (snapshot.exists) {
					const updated = applyWorkspaceSnapshot(this.state, snapshot);
					if (updated) {
						const migrated = migrateStateIfNeeded(updated);
						hydrateSeedMetadata(updated);
						this.state = updated;
						applyThemeToDom(this.state.profile.theme || 'light');
						await saveAppState(this.state);
						if (migrated) {
							await this.enqueueAndPersist(buildFullWorkspaceSeedOps(this.state));
						}
					}
					this.lastServerCursor = snapshot.server_time;
					this.lastSyncedAt = snapshot.server_time;
					await saveSyncCursor({ userId: user.id, lastServerTime: snapshot.server_time });
					this.syncStatus = 'synced';
					if (showWelcome) {
						this.ui.showToast('Signed in! Loaded your synced Mandarin workspace.', 'success');
					}
				} else {
					// Brand new cloud account: push local workspace atomically in 1 RPC batch
					const seedOps = buildFullWorkspaceSeedOps(this.state);
					const res = await flushMutationsApi(seedOps);
					this.lastServerCursor = res.server_time;
					this.lastSyncedAt = res.server_time;
					this.lastSyncMs = res.durationMs;
					await saveSyncCursor({ userId: user.id, lastServerTime: res.server_time });
					this.syncStatus = 'synced';
					if (showWelcome) {
						this.ui.showToast('Signed in! Synced your workspace to Supabase Realtime.', 'success');
					}
				}
			} catch (err) {
				this.syncStatus = this.isOnline ? 'error' : 'offline';
				const msg = err instanceof Error ? err.message : 'Sync error';
				if (showWelcome) this.ui.showToast(`Supabase sync error: ${msg}`, 'error');
			}
		} else {
			this.syncStatus = 'synced';
		}

		await this.startRealtimeSubscription(user.id);
	}

	private async startRealtimeSubscription(userId: string): Promise<void> {
		await this.unsubscribeRealtime();
		if (!this.supabase) return;

		this.realtimeChannel = subscribeRealtimeDeltas(this.supabase, userId, {
			onRowChange: (change) => {
				void this.handleRealtimeChange(change);
			},
			onSubscribed: (isReconnect) => {
				this.realtimeConnected = true;
				if (isReconnect) {
					// Lightweight cursor-only delta catch-up after a WebSocket drop
					void this.pullDeltaFromCloud({ silent: true });
				}
			},
			onDisconnected: () => {
				this.realtimeConnected = false;
			}
		});
	}

	async unsubscribeRealtime(): Promise<void> {
		if (!this.realtimeChannel || !this.supabase) {
			this.realtimeChannel = null;
			this.realtimeConnected = false;
			return;
		}
		try {
			await this.supabase.removeChannel(this.realtimeChannel);
		} catch {
			// ignore cleanup error
		}
		this.realtimeChannel = null;
		this.realtimeConnected = false;
	}

	private async handleRealtimeChange(change: RealtimeRowChange): Promise<void> {
		if (!this.authUser) return;
		// Skip self-echo window right after our own RPC flush
		if (Date.now() < this.suppressEchoUntil) return;

		const entityKey = realtimeChangeEntityKey(change);
		// Never overwrite rows that have unsynced local mutations queued or in-flight
		if (this.hasPendingOpForEntity(entityKey)) return;

		// Never clobber lesson notes actively being typed in the open lesson drawer
		if (
			typeof document !== 'undefined' &&
			document.activeElement?.id === 'drawer-notes-input' &&
			entityKey === `lesson:${this.ui.activeDrawerLessonId}`
		) {
			return;
		}

		// Zero-refetch O(1) patch directly from WebSocket row payload!
		this.state = applyRealtimeRowChange(this.state, change);
		applyThemeToDom(this.state.profile.theme || 'light');
		this.lastSyncedAt = new Date().toISOString();
		await saveAppState(this.state).catch(() => {});
	}

	// ---------- Outbox Persistence & Atomic Batch Flushing ----------

	private async enqueueAndPersist(ops: SyncMutationOp[]): Promise<void> {
		await saveAppState(this.state).catch((err) => {
			console.error('IndexedDB save failed:', err);
		});

		if (!this.authUser || ops.length === 0) return;

		this.outbox = coalesceMutationOps(this.outbox, ops);
		this.updatePendingCount();
		await savePendingOutbox([...this.inFlightBatch, ...this.outbox]).catch(() => {});

		if (!this.isOnline) {
			this.syncStatus = 'offline';
			return;
		}

		this.syncStatus = 'syncing';
		if (this.flushTimer) clearTimeout(this.flushTimer);
		this.flushTimer = setTimeout(() => {
			this.flushTimer = null;
			void this.flushOutboxNow();
		}, DEBOUNCE_FLUSH_MS);
	}

	async flushOutboxNow(): Promise<void> {
		if (!this.authUser || this.isFlushing || this.outbox.length === 0) return;
		if (!this.isOnline) {
			this.syncStatus = 'offline';
			return;
		}

		this.clearSyncTimers();

		// Drain current outbox into an isolated in-flight batch so mid-flight edits are never lost
		const batchToSend = [...this.outbox];
		this.outbox = [];
		this.inFlightBatch = batchToSend;
		this.isFlushing = true;
		this.syncStatus = 'syncing';
		this.updatePendingCount();
		this.suppressEchoUntil = Date.now() + 2200;

		try {
			const result = await flushMutationsApi(batchToSend);
			this.inFlightBatch = [];
			this.updatePendingCount();
			await savePendingOutbox(this.outbox).catch(() => {});

			// Update display timestamp only — never advance read watermark `lastServerCursor` from a write
			this.lastSyncedAt = result.server_time;
			this.lastSyncMs = result.durationMs;
			this.retryAttempt = 0;

			if (this.outbox.length > 0) {
				// More edits arrived while flushing; schedule immediate follow-up
				this.flushTimer = setTimeout(() => {
					this.flushTimer = null;
					void this.flushOutboxNow();
				}, 250);
			} else {
				this.syncStatus = 'synced';
			}
		} catch (err) {
			// Merge failed in-flight ops back UNDER any newer local edits in `this.outbox`
			this.outbox = coalesceMutationOps(batchToSend, this.outbox);
			this.inFlightBatch = [];
			this.updatePendingCount();
			await savePendingOutbox(this.outbox).catch(() => {});

			const status = err instanceof SyncHttpError ? err.status : 0;
			this.syncStatus = this.isOnline ? 'error' : 'offline';

			if (status === 401) {
				if (!this.authExpiredNotified) {
					this.authExpiredNotified = true;
					this.ui.showToast('Session expired — please sign in again to sync your changes.', 'error');
				}
				return;
			}

			if (status === 400 || status === 403 || status === 413) {
				const msg = err instanceof Error ? err.message : 'Invalid sync payload';
				console.error('Non-retryable Supabase sync error:', status, msg);
				this.ui.showToast(`Sync paused: ${msg}`, 'error');
				return;
			}

			const delay = Math.min(MAX_RETRY_MS, BASE_RETRY_MS * Math.pow(2, this.retryAttempt));
			this.retryAttempt = Math.min(this.retryAttempt + 1, 5);
			console.error('Supabase batch sync failed; retrying in', delay, 'ms:', err);
			if (this.isOnline) {
				this.retryTimer = setTimeout(() => {
					this.retryTimer = null;
					void this.flushOutboxNow();
				}, delay);
			}
		} finally {
			this.isFlushing = false;
			this.suppressEchoUntil = Date.now() + 1800;
		}
	}

	async pullDeltaFromCloud({ full = false, silent = false } = {}): Promise<void> {
		if (!this.authUser) return;
		if (!this.isOnline) {
			this.syncStatus = 'offline';
			if (!silent) this.ui.showToast('Offline — changes will sync when reconnected.', 'error');
			return;
		}

		if (this.outbox.length > 0) {
			await this.flushOutboxNow();
		}

		this.syncStatus = 'syncing';
		try {
			const since = full ? null : this.lastServerCursor;
			const { snapshot, durationMs } = await fetchWorkspaceSnapshotApi(since);
			this.lastSyncMs = durationMs;

			if (snapshot.exists) {
				const updated = applyWorkspaceSnapshot(this.state, snapshot);
				if (updated) {
					this.state = updated;
					applyThemeToDom(this.state.profile.theme || 'light');
					await saveAppState(this.state);
				}
				this.lastServerCursor = snapshot.server_time;
				this.lastSyncedAt = snapshot.server_time;
				await saveSyncCursor({
					userId: this.authUser.id,
					lastServerTime: snapshot.server_time
				});
			}
			this.syncStatus = 'synced';
			if (!silent) {
				this.ui.showToast(
					snapshot.mode === 'delta'
						? `Synced delta in ${durationMs}ms!`
						: `Refreshed full workspace in ${durationMs}ms!`,
					'success'
				);
			}
		} catch (err) {
			this.syncStatus = 'error';
			const msg = err instanceof Error ? err.message : 'Sync failed';
			if (!silent) this.ui.showToast(`Cloud refresh failed: ${msg}`, 'error');
		}
	}

	async pushFullWorkspaceNow(): Promise<void> {
		if (!this.authUser) return;
		this.clearSyncTimers();
		this.syncStatus = 'syncing';
		try {
			const ops = buildFullWorkspaceSeedOps(this.state);
			this.suppressEchoUntil = Date.now() + 2500;
			const res = await flushMutationsApi(ops);
			this.outbox = [];
			this.inFlightBatch = [];
			this.updatePendingCount();
			await savePendingOutbox([]);
			this.lastSyncedAt = res.server_time;
			this.lastSyncMs = res.durationMs;
			this.syncStatus = 'synced';
			this.ui.showToast(
				`Synced ${res.applied} items in 1 atomic batch (${res.durationMs}ms)!`,
				'success'
			);
		} catch (err) {
			this.syncStatus = 'error';
			const msg = err instanceof Error ? err.message : 'Sync failed';
			this.ui.showToast(`Sync failed: ${msg}`, 'error');
		}
	}

	// ---------- Auth Actions (SSR Cookie Synchronized) ----------

	async signIn(email: string, password: string): Promise<void> {
		const res = await fetch('/api/auth/signin', {
			method: 'POST',
			credentials: 'same-origin',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email, password })
		});
		const body = await res.json().catch(() => ({}));
		if (!res.ok) throw new Error(body?.error || 'Sign-in failed.');
		if (body?.user) {
			// Ensure browser Supabase client refreshes Realtime auth token from cookies
			await this.supabase?.auth.getSession().catch(() => {});
			await this.connectAuthenticatedUser(body.user, { showWelcome: true });
		}
	}

	async signUp(
		email: string,
		password: string
	): Promise<{ needsEmailConfirmation: boolean }> {
		const res = await fetch('/api/auth/signup', {
			method: 'POST',
			credentials: 'same-origin',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email, password })
		});
		const body = await res.json().catch(() => ({}));
		if (!res.ok) throw new Error(body?.error || 'Account creation failed.');

		if (body?.user && !body?.needsEmailConfirmation) {
			await this.supabase?.auth.getSession().catch(() => {});
			await this.connectAuthenticatedUser(body.user, { showWelcome: true });
			return { needsEmailConfirmation: false };
		}
		return { needsEmailConfirmation: true };
	}

	async signOut(): Promise<void> {
		this.clearSyncTimers();
		await this.unsubscribeRealtime();
		await fetch('/api/auth/signout', { method: 'POST', credentials: 'same-origin' });
		await this.supabase?.auth.signOut().catch(() => {});
		this.outbox = [];
		this.inFlightBatch = [];
		this.updatePendingCount();
		await savePendingOutbox([]).catch(() => {});
		await this.connectAuthenticatedUser(null);
	}

	// ---------- Granular Domain Mutations (Each Sends Only 1 Changed Row!) ----------

	async toggleTheme(): Promise<void> {
		const nextTheme: ThemeMode = this.state.profile.theme === 'dark' ? 'light' : 'dark';
		this.state.profile = { ...this.state.profile, theme: nextTheme };
		applyThemeToDom(nextTheme);
		await this.enqueueAndPersist([workspaceToOp(this.state)]);
	}

	async updatePreferences(patch: Partial<UserProfile>): Promise<void> {
		this.state.profile = { ...this.state.profile, ...patch };
		if (patch.theme) applyThemeToDom(patch.theme);
		this.focusTimer.resetToSegment(-1, this.activePhase, this.state.profile.dailyGoalMin);
		await this.enqueueAndPersist([workspaceToOp(this.state)]);
	}

	async setActivePhase(phaseId: string): Promise<void> {
		this.state.profile = { ...this.state.profile, activePhaseId: phaseId };
		this.focusTimer.resetToSegment(-1, this.activePhase, this.state.profile.dailyGoalMin);
		await this.enqueueAndPersist([workspaceToOp(this.state)]);
	}

	async togglePhaseMilestone(phaseId: string, checkId: string): Promise<void> {
		this.state.phases = this.state.phases.map((p) => {
			if (p.id !== phaseId) return p;
			return {
				...p,
				exitChecklist: p.exitChecklist.map((c) =>
					c.id === checkId ? { ...c, done: !c.done } : c
				)
			};
		});
		await this.enqueueAndPersist([workspaceToOp(this.state)]);
	}

	async upsertLesson(lesson: Lesson): Promise<void> {
		const normalized: Lesson = {
			...lesson,
			title: lesson.title.trim() || 'Untitled Lesson'
		};
		const idx = this.state.lessons.findIndex((l) => l.id === normalized.id);
		let next: Lesson[];
		if (idx >= 0) {
			next = [...this.state.lessons];
			next[idx] = normalized;
		} else {
			next = [...this.state.lessons, normalized];
		}
		this.state.lessons = sortLessonsByCurriculum(next, this.state.phases);
		await this.enqueueAndPersist([lessonToOp(normalized)]);
	}

	async setLessonStatus(lessonId: string, status: LessonStatus): Promise<void> {
		const target = this.state.lessons.find((l) => l.id === lessonId);
		if (!target) return;
		const updated: Lesson = {
			...target,
			status,
			completedAt: status === 'completed' ? new Date().toISOString() : null
		};
		await this.upsertLesson(updated);
	}

	async toggleLessonComplete(lessonId: string): Promise<Lesson | null> {
		const target = this.state.lessons.find((l) => l.id === lessonId);
		if (!target) return null;
		const nextStatus: LessonStatus = target.status === 'completed' ? 'in_progress' : 'completed';
		const updated: Lesson = {
			...target,
			status: nextStatus,
			completedAt: nextStatus === 'completed' ? new Date().toISOString() : null
		};
		await this.upsertLesson(updated);
		return updated;
	}

	async toggleLessonGuideCheckbox(lessonId: string, checkboxIndex: number): Promise<void> {
		const target = this.state.lessons.find((l) => l.id === lessonId);
		if (!target) return;
		const updated: Lesson = {
			...target,
			guide: toggleMarkdownCheckbox(target.guide || '', checkboxIndex)
		};
		await this.upsertLesson(updated);
	}

	async updateLessonNotes(lessonId: string, userNotes: string): Promise<void> {
		const target = this.state.lessons.find((l) => l.id === lessonId);
		if (!target) return;
		const updated: Lesson = { ...target, userNotes };
		await this.upsertLesson(updated);
	}

	async linkMaterialToLesson(lessonId: string, materialId: string): Promise<void> {
		const target = this.state.lessons.find((l) => l.id === lessonId);
		if (!target || target.materialIds.includes(materialId)) return;
		const updated: Lesson = {
			...target,
			materialIds: [...target.materialIds, materialId]
		};
		await this.upsertLesson(updated);
	}

	async unlinkMaterialFromLesson(lessonId: string, materialId: string): Promise<void> {
		const target = this.state.lessons.find((l) => l.id === lessonId);
		if (!target) return;
		const updated: Lesson = {
			...target,
			materialIds: target.materialIds.filter((id) => id !== materialId)
		};
		await this.upsertLesson(updated);
	}

	async deleteLesson(lessonId: string): Promise<void> {
		this.state.lessons = this.state.lessons.filter((l) => l.id !== lessonId);
		await this.enqueueAndPersist([{ op: 'delete_lesson', id: lessonId }]);
	}

	async upsertMaterial(material: Material): Promise<void> {
		const normalized: Material = {
			...material,
			title: material.title.trim() || 'Untitled Material'
		};
		const idx = this.state.materials.findIndex((m) => m.id === normalized.id);
		if (idx >= 0) {
			const next = [...this.state.materials];
			next[idx] = normalized;
			this.state.materials = next;
		} else {
			this.state.materials = [normalized, ...this.state.materials];
		}
		await this.enqueueAndPersist([materialToOp(normalized)]);
	}

	async toggleMaterialFavorite(materialId: string): Promise<void> {
		const target = this.state.materials.find((m) => m.id === materialId);
		if (!target) return;
		await this.upsertMaterial({ ...target, favorite: !target.favorite });
	}

	async deleteMaterial(materialId: string): Promise<void> {
		const target = this.state.materials.find((m) => m.id === materialId);
		if (!target) return;

		if (target.fileId) {
			await deleteFileRecord(target.fileId).catch(() => {});
		}
		if (target.storagePath && this.authUser && this.supabase) {
			await deleteFileFromSupabaseStorage(this.supabase, target.storagePath).catch(() => {});
		}

		this.state.materials = this.state.materials.filter((m) => m.id !== materialId);

		const ops: SyncMutationOp[] = [{ op: 'delete_material', id: materialId }];
		this.state.lessons = this.state.lessons.map((l) => {
			if (!l.materialIds.includes(materialId)) return l;
			const updated: Lesson = {
				...l,
				materialIds: l.materialIds.filter((id) => id !== materialId)
			};
			ops.push(lessonToOp(updated));
			return updated;
		});

		await this.enqueueAndPersist(ops);
	}

	async uploadVaultFiles(fileList: FileList | File[]): Promise<void> {
		const files = Array.from(fileList);
		let count = 0;
		let cloudUploaded = 0;
		let oversizedForCloud = 0;
		const ops: SyncMutationOp[] = [];
		const addedMaterials: Material[] = [];

		for (const file of files) {
			const fileId = uid('file');
			await saveFileRecord({
				id: fileId,
				name: file.name,
				mimeType: file.type || 'application/octet-stream',
				size: file.size,
				blob: file
			});

			let storagePath: string | null = null;
			if (this.authUser && this.supabase) {
				if (file.size <= 25 * 1024 * 1024) {
					try {
						storagePath = await uploadFileToSupabaseStorage(this.supabase, this.authUser.id, {
							id: fileId,
							name: file.name,
							blob: file,
							mimeType: file.type
						});
						cloudUploaded++;
					} catch (err) {
						const msg = err instanceof Error ? err.message : 'Upload failed';
						this.ui.showToast(`Local save OK, cloud file upload failed: ${msg}`, 'error');
					}
				} else {
					oversizedForCloud++;
				}
			}

			const baseTitle = file.name.replace(/\.[^.]+$/, '').trim() || file.name || 'Uploaded File';
			const mat: Material = {
				id: uid('mat'),
				title: baseTitle,
				phaseId: this.state.profile.activePhaseId,
				type: 'Uploaded File',
				tags: ['Everyday'],
				favorite: false,
				notes: `Uploaded file: ${file.name} (${formatBytes(file.size)})`,
				content: '',
				fileId,
				storagePath,
				fileName: file.name,
				fileSize: file.size,
				fileMime: file.type || 'application/octet-stream',
				createdAt: new Date().toISOString()
			};
			addedMaterials.push(mat);
			ops.push(materialToOp(mat));
			count++;
		}

		if (addedMaterials.length > 0) {
			this.state.materials = [...addedMaterials.reverse(), ...this.state.materials];
			await this.enqueueAndPersist(ops);
		}

		if (oversizedForCloud > 0) {
			this.ui.showToast(
				`Saved ${count} file(s) locally (${oversizedForCloud} exceeded the 25 MB cloud limit).`
			);
		} else if (count > 0) {
			this.ui.showToast(
				cloudUploaded > 0
					? `Saved ${count} file(s) locally & synced to private Supabase Storage!`
					: `Saved ${count} file(s) to your local Vault!`,
				'success'
			);
		}
	}

	async upsertVocab(item: VocabItem): Promise<void> {
		const normalized: VocabItem = {
			...item,
			hanzi: item.hanzi.trim(),
			pinyin: item.pinyin.trim(),
			meaning: item.meaning.trim()
		};
		if (!normalized.hanzi || !normalized.pinyin || !normalized.meaning) return;

		const idx = this.state.vocab.findIndex((v) => v.id === normalized.id);
		if (idx >= 0) {
			const next = [...this.state.vocab];
			next[idx] = normalized;
			this.state.vocab = next;
		} else {
			this.state.vocab = [normalized, ...this.state.vocab];
		}
		await this.enqueueAndPersist([vocabToOp(normalized)]);
	}

	async rateVocabCard(vocabId: string, mastery: number): Promise<void> {
		const target = this.state.vocab.find((v) => v.id === vocabId);
		if (!target) return;
		const clamped = Math.min(3, Math.max(0, Math.round(mastery)));
		const updated: VocabItem = {
			...target,
			mastery: clamped,
			nextReview: computeNextReviewIso(clamped)
		};
		await this.upsertVocab(updated);
	}

	async deleteVocab(vocabId: string): Promise<void> {
		this.state.vocab = this.state.vocab.filter((v) => v.id !== vocabId);
		await this.enqueueAndPersist([{ op: 'delete_vocab', id: vocabId }]);
	}

	async addStudyLog(input: {
		date?: string;
		minutes: number;
		phaseId?: string;
		note?: string;
	}): Promise<void> {
		const log: StudyLog = {
			id: uid('log'),
			date: input.date || todayIso(),
			minutes: Math.min(1440, Math.max(1, Math.round(Number(input.minutes) || 30))),
			phaseId: input.phaseId || this.state.profile.activePhaseId,
			note: (input.note || '').trim() || 'Mandarin study session',
			createdAt: new Date().toISOString()
		};
		this.state.studyLogs = [log, ...this.state.studyLogs];
		await this.enqueueAndPersist([studyLogToOp(log)]);
	}

	async deleteStudyLog(logId: string): Promise<void> {
		this.state.studyLogs = this.state.studyLogs.filter((l) => l.id !== logId);
		await this.enqueueAndPersist([{ op: 'delete_study_log', id: logId }]);
	}

	async importBackupState(nextState: WorkspaceState): Promise<void> {
		const prev = this.state;
		const cloned = structuredClone(nextState);
		// Imported backups from another account/device cannot reference private remote storage paths
		cloned.materials = (cloned.materials || []).map((m) => ({
			...m,
			storagePath:
				this.authUser && m.storagePath?.startsWith(`${this.authUser.id}/`) ? m.storagePath : null
		}));
		migrateStateIfNeeded(cloned);
		hydrateSeedMetadata(cloned);
		cloned.lessons = sortLessonsByCurriculum(cloned.lessons, cloned.phases);
		this.state = cloned;
		applyThemeToDom(this.state.profile.theme || 'light');
		const ops = buildWorkspaceReplacementOps(prev, this.state);
		await this.enqueueAndPersist(ops);
	}

	async resetToStarterCurriculum(): Promise<void> {
		const prev = this.state;
		this.clearSyncTimers();
		this.outbox = [];
		this.inFlightBatch = [];
		this.updatePendingCount();

		// Best-effort cleanup of uploaded files in private Supabase Storage
		if (this.authUser && this.supabase) {
			const sb = this.supabase;
			const paths = prev.materials
				.map((m) => m.storagePath)
				.filter((p): p is string => Boolean(p));
			if (paths.length > 0) {
				await Promise.allSettled(paths.map((p) => deleteFileFromSupabaseStorage(sb, p)));
			}
		}

		await clearAllStorage();
		this.state = createInitialState();
		applyThemeToDom(this.state.profile.theme);
		this.focusTimer.resetToSegment(-1, this.activePhase, this.state.profile.dailyGoalMin);

		if (this.authUser) {
			await saveLastAccountUserId(this.authUser.id).catch(() => {});
			const ops = buildWorkspaceReplacementOps(prev, this.state);
			await this.enqueueAndPersist(ops);
		} else {
			await saveAppState(this.state);
		}
	}

	getSupabaseClient(): SupabaseClient<Database> | null {
		return this.supabase;
	}
}
