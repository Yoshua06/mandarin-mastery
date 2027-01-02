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
	buildChangedRowOps,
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
	flushIsolatingRejects,
	mergeGuestProgress,
	replayPendingOps
} from '#lib/sync/reconcile';
import { getBrowserSupabase } from '#lib/sync/browser-client';
import {
	deleteFileFromSupabaseStorage,
	fetchWorkspaceSnapshotApi,
	flushMutationsApi,
	subscribeRealtimeDeltas,
	SyncHttpError,
	uploadFileToSupabaseStorage
} from '#lib/sync/engine';
import {
	formatBytes,
	hydrateSeedMetadata,
	migrateStateIfNeeded,
	sortLessonsByCurriculum,
	todayIso,
	uid
} from '#lib/utils/state-utils';
import {
	buildReviewQueue,
	isNewCard,
	NEW_CARDS_PER_DAY,
	scheduleReview,
	type SrsRating
} from '#lib/utils/srs';
import { toggleMarkdownCheckbox } from '#lib/utils/markdown';
import type { AuthUserInfo } from '../../app';
import type { UiStore } from './ui.svelte';
import type { FocusTimerStore } from './timer.svelte';

const DEBOUNCE_FLUSH_MS = 600;
const BASE_RETRY_MS = 1500;
const MAX_RETRY_MS = 20000;
const FLUSH_LOG_TTL_MS = 60_000;
const NEW_CARD_LOG_KEY = 'hanzipath_new_cards';

/** Messages exchanged between open tabs of the same browser. */
type TabMessage =
	| { type: 'ops'; ops: SyncMutationOp[] }
	| { type: 'pending'; tab: string; ops: SyncMutationOp[] }
	| { type: 'auth' };

function isRejectedPayload(err: unknown): boolean {
	return err instanceof SyncHttpError && [400, 403, 413].includes(err.status);
}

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
	/** True once this device has synced with an account, even if the session has since ended. */
	hasKnownAccount = $state(false);
	/** Called when this or another tab signs in/out, or the session token changes. */
	onAuthEvent: ((expiresAt: number | undefined) => void) | null = null;

	// Derived convenience metrics
	activePhase = $derived(
		this.state.phases.find((p) => p.id === this.state.profile.activePhaseId) ||
			this.state.phases[0]
	);
	completedLessonsCount = $derived(
		this.state.lessons.filter((l) => l.status === 'completed').length
	);
	/** Ticks every minute, so "today" and due cards stay correct in a tab left open overnight. */
	clock = $state(Date.now());
	today = $derived(todayIso(new Date(this.clock)));
	private newCardLog = $state<{ date: string; seen: number; extra: number }>({
		date: '',
		seen: 0,
		extra: 0
	});
	private clockTimer: ReturnType<typeof setInterval> | null = null;
	newCardsRemaining = $derived.by(() => {
		const { date, seen, extra } = this.newCardLog;
		return date === this.today ? Math.max(0, NEW_CARDS_PER_DAY + extra - seen) : NEW_CARDS_PER_DAY;
	});
	reviewQueue = $derived(
		buildReviewQueue(
			this.state.vocab,
			this.state.phases,
			this.state.profile.activePhaseId,
			this.newCardsRemaining,
			this.clock
		)
	);
	reviewCount = $derived(this.reviewQueue.due.length + this.reviewQueue.fresh.length);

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
	/** Server commit time of our last write per row; realtime events at or before it are echoes. */
	private flushedAt = new Map<string, number>();
	private flushLog: Array<{ at: number; ops: SyncMutationOp[] }> = [];
	/** Signed in, but guest progress on this device is not merged into the account yet. */
	private guestMergePending = false;
	private tabs: BroadcastChannel | null = null;
	private readonly tabId = uid('tab');
	private peerPending = new Map<string, SyncMutationOp[]>();
	private authListenerReady = false;
	private bootPromise: Promise<void> | null = null;
	private activeUserIdBooted: string | null = null;
	private authExpiredNotified = false;

	constructor({ ui, focusTimer }: { ui: UiStore; focusTimer: FocusTimerStore }) {
		this.ui = ui;
		this.focusTimer = focusTimer;
	}

	private updateNewCardLog(change: { seen?: number; extra?: number }): void {
		const current =
			this.newCardLog.date === this.today
				? this.newCardLog
				: { date: this.today, seen: 0, extra: 0 };
		this.newCardLog = {
			date: this.today,
			seen: current.seen + (change.seen ?? 0),
			extra: current.extra + (change.extra ?? 0)
		};
		try {
			localStorage.setItem(NEW_CARD_LOG_KEY, JSON.stringify(this.newCardLog));
		} catch {
			// private browsing quota: the limit simply resets on reload
		}
	}

	/** Lets a learner who wants more go past the daily new-word limit. */
	allowMoreNewCards(count = NEW_CARDS_PER_DAY): void {
		this.updateNewCardLog({ extra: count });
	}

	tickClock(): void {
		this.clock = Date.now();
	}

	private startClock(): void {
		if (this.clockTimer) return;
		this.tickClock();
		this.clockTimer = setInterval(() => this.tickClock(), 60_000);
		try {
			const saved = JSON.parse(localStorage.getItem(NEW_CARD_LOG_KEY) || 'null');
			if (saved?.date) this.newCardLog = saved;
		} catch {
			// corrupt or blocked storage: start the day's count from zero
		}
	}

	private updatePendingCount(): void {
		this.pendingOpsCount = this.outbox.length + this.inFlightBatch.length;
	}

	private pendingOps(): SyncMutationOp[] {
		return [...this.inFlightBatch, ...this.outbox];
	}

	/** Stores this tab's queue together with other tabs' queues, which share one IndexedDB slot. */
	private async persistOutbox(): Promise<void> {
		this.updatePendingCount();
		const own = this.pendingOps();
		this.broadcast({ type: 'pending', tab: this.tabId, ops: own });
		const peers = [...this.peerPending.values()].flat();
		await savePendingOutbox(coalesceMutationOps(peers, own)).catch(() => {});
	}

	private broadcast(message: TabMessage): void {
		if (!this.tabs) return;
		try {
			// Plain JSON copy: Svelte state proxies cannot be structured-cloned
			this.tabs.postMessage(JSON.parse(JSON.stringify(message)));
		} catch {
			// Another tab will catch up on its next load
		}
	}

	private openTabChannel(): void {
		if (this.tabs || typeof BroadcastChannel === 'undefined') return;
		this.tabs = new BroadcastChannel('hanzipath');
		this.tabs.onmessage = (event: MessageEvent<TabMessage>) => {
			const msg = event.data;
			if (msg.type === 'ops') {
				this.state = replayPendingOps(this.state, msg.ops);
				applyThemeToDom(this.state.profile.theme || 'light');
			} else if (msg.type === 'pending') {
				if (msg.ops.length > 0) this.peerPending.set(msg.tab, msg.ops);
				else this.peerPending.delete(msg.tab);
			} else if (msg.type === 'auth') {
				this.onAuthEvent?.(undefined);
			}
		};
	}

	/** Loads the Supabase browser client (Realtime + Storage) the first time an account is used. */
	private async ensureSupabase(): Promise<SupabaseClient<Database> | null> {
		if (this.supabase) return this.supabase;
		this.supabase = await getBrowserSupabase();
		if (this.supabase && !this.authListenerReady) {
			this.authListenerReady = true;
			this.supabase.auth.onAuthStateChange((_event, session) => {
				if (session?.expires_at !== this.authUser?.exp) this.onAuthEvent?.(session?.expires_at);
			});
		}
		return this.supabase;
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
		return this.pendingOps().some((op) => opEntityKey(op) === entityKey);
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
		user: AuthUserInfo | null,
		ssrSnapshot: WorkspaceSnapshotResponse | null
	): Promise<void> {
		if (typeof navigator !== 'undefined') {
			this.isOnline = navigator.onLine;
		}
		this.startClock();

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
				this.openTabChannel();

				const isSwitchingAccount = Boolean(user && lastAccountId && lastAccountId !== user.id);
				const localState =
					!isSwitchingAccount && savedLocal?.phases && savedLocal?.lessons ? savedLocal : null;
				this.hasKnownAccount = Boolean(user || lastAccountId);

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

				if (localState) {
					const migrated = migrateStateIfNeeded(localState);
					hydrateSeedMetadata(localState);
					this.state = localState;
					if (migrated && lastAccountId) {
						// The account's copy may still be on the old curriculum: reconcile it in full.
						this.lastServerCursor = null;
						await saveSyncCursor(null).catch(() => {});
					}
				} else {
					this.state = createInitialState();
					if (!user && !savedLocal && window.matchMedia('(prefers-color-scheme: dark)').matches) {
						this.state.profile = { ...this.state.profile, theme: 'dark' };
					}
				}
				this.guestMergePending = Boolean(user && !lastAccountId);

				if (user && ssrSnapshot?.exists) {
					await this.adoptSnapshot(user.id, ssrSnapshot, Date.now());
				} else {
					await saveAppState(this.state);
				}

				applyThemeToDom(this.state.profile.theme || 'light');
				this.focusTimer.restoreOrReset(this.activePhase, this.state.profile.dailyGoalMin);

				if (user) {
					this.authUser = user;
					this.hydrated = true;
					await this.connectAuthenticatedUser(user, {
						skipInitialPull: Boolean(ssrSnapshot?.exists),
						showWelcome: false,
						accountSwitched: isSwitchingAccount
					});
				} else {
					this.authUser = null;
					this.syncStatus = 'local';
					this.hydrated = true;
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
	async syncAuthFromLayout(user: AuthUserInfo | null): Promise<void> {
		if (!this.hydrated) return;

		const prevId = this.authUser?.id ?? null;
		const nextId = user?.id ?? null;

		if (prevId === nextId) {
			if (user) this.authUser = user;
			return;
		}

		// On sign-out or expiry the queue is kept: it is replayed when the same account returns,
		// and discarded by connectAuthenticatedUser if a different account signs in.
		await this.connectAuthenticatedUser(user, { showWelcome: false });
	}

	handleOnlineChange(online: boolean): void {
		this.isOnline = online;
		if (online && this.authUser) {
			void this.pullDeltaFromCloud({ silent: true });
		} else if (online && this.hasKnownAccount) {
			// Started offline, so the session was never confirmed with the server
			this.onAuthEvent?.(undefined);
		} else if (!online && this.authUser) {
			this.syncStatus = 'offline';
		}
	}

	flushOnPageHide(): void {
		if (!this.authUser || this.isFlushing || this.outbox.length === 0) return;
		if (this.guestMergePending) return;
		this.clearSyncTimers();

		const batch = [...this.outbox];
		this.outbox = [];
		this.inFlightBatch = batch;
		this.isFlushing = true;
		this.updatePendingCount();

		// Keepalive fetch ensures small in-flight edits finish cleanly on tab close / backgrounding
		void flushMutationsApi(batch, { keepalive: true })
			.then((result) => {
				this.inFlightBatch = [];
				this.markFlushed(batch, result.server_time);
				void this.persistOutbox();
			})
			.catch(() => {
				// Restore failed ops under any newer edits accumulated if page resumed from bfcache
				this.outbox = coalesceMutationOps(batch, this.outbox);
				this.inFlightBatch = [];
				void this.persistOutbox();
			})
			.finally(() => {
				this.isFlushing = false;
			});
	}

	destroy(): void {
		this.clearSyncTimers();
		if (this.clockTimer) clearInterval(this.clockTimer);
		this.clockTimer = null;
		this.tabs?.close();
		this.tabs = null;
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
		this.hasKnownAccount = true;
		if (!accountSwitched) {
			const prevAccountId = await loadLastAccountUserId().catch(() => null);
			this.guestMergePending = !prevAccountId;
			if (prevAccountId && prevAccountId !== user.id) {
				this.outbox = [];
				this.inFlightBatch = [];
				this.peerPending.clear();
				this.lastServerCursor = null;
				this.state = createInitialState();
				await Promise.all([
					saveAppState(this.state).catch(() => {}),
					this.persistOutbox(),
					saveSyncCursor(null).catch(() => {})
				]);
			}
		}
		// The account is only recorded once its data has been reconciled, so an interrupted first
		// sign-in still merges guest progress on the next attempt.
		if (!this.guestMergePending) await saveLastAccountUserId(user.id).catch(() => {});

		if (!skipInitialPull) {
			try {
				const isNewAccount = await this.pullAndReconcile();
				if (showWelcome) {
					this.ui.showToast(
						this.syncStatus !== 'synced'
							? 'Signed in! Your progress will finish uploading in the background.'
							: isNewAccount
								? 'Signed in! Your progress is now backed up.'
								: 'Signed in! Your synced workspace is ready.',
						'success'
					);
				}
			} catch (err) {
				this.syncStatus = this.isOnline ? 'error' : 'offline';
				const msg = err instanceof Error ? err.message : 'Sync error';
				if (showWelcome) this.ui.showToast(`Signed in, but sync failed: ${msg}`, 'error');
				this.scheduleRetry();
			}
		} else if (this.outbox.length > 0) {
			await this.flushOutboxNow();
		} else {
			this.syncStatus = 'synced';
		}

		await this.startRealtimeSubscription(user.id);
	}

	/**
	 * Pushes queued edits, pulls the account's changes, and folds them into local state.
	 * Returns true when the account was empty and has been seeded from this device.
	 */
	private async pullAndReconcile({ full = false } = {}): Promise<boolean> {
		const userId = this.authUser?.id;
		if (!userId) return false;

		if (this.outbox.length > 0 && !this.guestMergePending) await this.flushOutboxNow();

		this.syncStatus = 'syncing';
		const startedAt = Date.now();
		const since = full || this.guestMergePending ? null : this.lastServerCursor;
		const { snapshot, durationMs } = await fetchWorkspaceSnapshotApi(since);
		if (this.authUser?.id !== userId) return false;
		this.lastSyncMs = durationMs;

		if (snapshot.exists) {
			await this.adoptSnapshot(userId, snapshot, startedAt);
		} else {
			// Brand-new account: queue the whole workspace, so a failed upload is retried, not lost
			this.outbox = coalesceMutationOps(buildFullWorkspaceSeedOps(this.state), this.outbox);
			await this.persistOutbox();
			this.guestMergePending = false;
			await saveLastAccountUserId(userId).catch(() => {});
		}

		if (this.outbox.length > 0) await this.flushOutboxNow();
		else if (!this.isFlushing) this.syncStatus = 'synced';
		return !snapshot.exists;
	}

	/** Applies a server snapshot without dropping guest progress or edits the server lacks. */
	private async adoptSnapshot(
		userId: string,
		snapshot: WorkspaceSnapshotResponse,
		startedAt: number
	): Promise<void> {
		const server = applyWorkspaceSnapshot(this.state, snapshot);
		if (!server) return;

		let next: WorkspaceState = { ...server, vocab: [...server.vocab] };
		const migrated = migrateStateIfNeeded(next);
		hydrateSeedMetadata(next);
		if (this.guestMergePending) next = mergeGuestProgress(this.state, next).state;

		if (migrated || this.guestMergePending) {
			this.outbox = coalesceMutationOps(buildChangedRowOps(server, next), this.outbox);
		}

		const recentlyFlushed = this.flushLog.filter((f) => f.at >= startedAt).flatMap((f) => f.ops);
		this.state = replayPendingOps(next, [...recentlyFlushed, ...this.pendingOps()]);
		applyThemeToDom(this.state.profile.theme || 'light');

		this.lastServerCursor = snapshot.server_time;
		this.lastSyncedAt = snapshot.server_time;
		await Promise.all([saveAppState(this.state), this.persistOutbox()]);
		await Promise.all([
			saveSyncCursor({ userId, lastServerTime: snapshot.server_time }),
			saveLastAccountUserId(userId)
		]);
		this.guestMergePending = false;
	}

	private markFlushed(ops: SyncMutationOp[], serverTime: string): void {
		const stamp = Date.parse(serverTime);
		for (const op of ops) this.flushedAt.set(opEntityKey(op), stamp);
		const now = Date.now();
		this.flushLog = this.flushLog.filter((f) => now - f.at < FLUSH_LOG_TTL_MS);
		this.flushLog.push({ at: now, ops });
	}

	private scheduleRetry(): void {
		if (!this.isOnline || this.retryTimer) return;
		const delay = Math.min(MAX_RETRY_MS, BASE_RETRY_MS * Math.pow(2, this.retryAttempt));
		this.retryAttempt = Math.min(this.retryAttempt + 1, 5);
		this.retryTimer = setTimeout(() => {
			this.retryTimer = null;
			void this.flushOutboxNow();
		}, delay);
	}

	private async startRealtimeSubscription(userId: string): Promise<void> {
		await this.unsubscribeRealtime();
		const supabase = await this.ensureSupabase();
		if (!supabase || this.authUser?.id !== userId) return;

		this.realtimeChannel = subscribeRealtimeDeltas(supabase, userId, {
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
		const entityKey = realtimeChangeEntityKey(change);
		// Skip echoes of our own writes by commit time, so other devices' edits always get through
		const ownWrite = entityKey ? this.flushedAt.get(entityKey) : undefined;
		const rowTime = Date.parse(String(change.newRow?.updated_at ?? ''));
		if (ownWrite !== undefined && rowTime <= ownWrite) return;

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

		if (ops.length === 0) return;
		this.broadcast({ type: 'ops', ops });

		// Keep queueing after a session ends: the edits sync when the same account signs back in
		if (!this.authUser && !this.hasKnownAccount) return;

		this.outbox = coalesceMutationOps(this.outbox, ops);
		await this.persistOutbox();
		if (!this.authUser) return;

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
		if (!this.authUser || this.isFlushing) return;
		if (this.guestMergePending) {
			// Never write into an account before reading it: a partial row would look like a full copy
			await this.pullDeltaFromCloud({ silent: true });
			return;
		}
		if (this.outbox.length === 0) return;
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

		try {
			const { lastResult: result, rejected } = await flushIsolatingRejects(
				batchToSend,
				flushMutationsApi,
				isRejectedPayload
			);
			if (!result) return;
			this.inFlightBatch = [];
			this.markFlushed(batchToSend, result.server_time);
			await this.persistOutbox();

			if (rejected.length > 0) {
				console.error('Sync rejected these changes:', rejected);
				this.ui.showToast(
					`${rejected.length} change${rejected.length === 1 ? '' : 's'} could not be backed up. Everything else is synced.`,
					'error'
				);
			}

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
			await this.persistOutbox();

			const status = err instanceof SyncHttpError ? err.status : 0;
			this.syncStatus = this.isOnline ? 'error' : 'offline';

			if (status === 401) {
				if (!this.authExpiredNotified) {
					this.authExpiredNotified = true;
					this.ui.showToast('Session expired — please sign in again to sync your changes.', 'error');
				}
				return;
			}

			if (isRejectedPayload(err)) {
				const msg = err instanceof Error ? err.message : 'Invalid sync payload';
				console.error('Non-retryable Supabase sync error:', status, msg);
				this.ui.showToast(`Sync paused: ${msg}`, 'error');
				return;
			}

			console.error('Batch sync failed; will retry:', err);
			this.scheduleRetry();
		} finally {
			this.isFlushing = false;
		}
	}

	async pullDeltaFromCloud({ full = false, silent = false } = {}): Promise<void> {
		if (!this.authUser) return;
		if (!this.isOnline) {
			this.syncStatus = 'offline';
			if (!silent) this.ui.showToast('Offline — changes will sync when reconnected.', 'error');
			return;
		}

		try {
			await this.pullAndReconcile({ full });
			if (!silent && this.syncStatus === 'synced') {
				this.ui.showToast('Up to date with the cloud.', 'success');
			}
		} catch (err) {
			this.syncStatus = 'error';
			const msg = err instanceof Error ? err.message : 'Sync failed';
			if (!silent) this.ui.showToast(`Cloud refresh failed: ${msg}`, 'error');
			if (this.guestMergePending) this.scheduleRetry();
		}
	}

	async pushFullWorkspaceNow(): Promise<void> {
		if (!this.authUser) return;
		// Goes through the outbox so edits made during the upload are not dropped
		this.outbox = coalesceMutationOps(this.outbox, buildFullWorkspaceSeedOps(this.state));
		await this.persistOutbox();
		await this.flushOutboxNow();
		if (this.syncStatus === 'synced') {
			this.ui.showToast('Everything on this device is backed up.', 'success');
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
			await this.completeSignIn(body.user);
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
			await this.completeSignIn(body.user);
			return { needsEmailConfirmation: false };
		}
		return { needsEmailConfirmation: true };
	}

	private async completeSignIn(user: AuthUserInfo): Promise<void> {
		// Make the browser client pick up the new session cookies before Realtime connects
		const supabase = await this.ensureSupabase();
		await supabase?.auth.getSession().catch(() => {});
		await this.connectAuthenticatedUser(user, { showWelcome: true });
		this.broadcast({ type: 'auth' });
		this.onAuthEvent?.(undefined);
	}

	async signOut(): Promise<void> {
		this.clearSyncTimers();
		// Last chance to upload queued edits; anything left stays queued for the next sign-in
		await this.flushOutboxNow();
		this.clearSyncTimers();
		await this.unsubscribeRealtime();
		await fetch('/api/auth/signout', { method: 'POST', credentials: 'same-origin' });
		await this.supabase?.auth.signOut({ scope: 'local' }).catch(() => {});
		await this.connectAuthenticatedUser(null);
		this.broadcast({ type: 'auth' });
		this.onAuthEvent?.(undefined);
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

	async rateVocabCard(vocabId: string, rating: SrsRating): Promise<void> {
		const target = this.state.vocab.find((v) => v.id === vocabId);
		if (!target) return;
		if (isNewCard(target)) this.updateNewCardLog({ seen: 1 });
		this.tickClock();
		await this.upsertVocab({ ...target, ...scheduleReview(target, rating) });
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
		// While signed out, only add to the account later: never queue deletions of rows unseen here
		const ops =
			!this.authUser && this.hasKnownAccount
				? buildFullWorkspaceSeedOps(this.state)
				: buildWorkspaceReplacementOps(prev, this.state);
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
		this.peerPending.clear();
		this.state = createInitialState();
		applyThemeToDom(this.state.profile.theme);
		this.focusTimer.resetToSegment(-1, this.activePhase, this.state.profile.dailyGoalMin);

		if (this.authUser) {
			await saveLastAccountUserId(this.authUser.id).catch(() => {});
			const ops = buildWorkspaceReplacementOps(prev, this.state);
			await this.enqueueAndPersist(ops);
		} else {
			this.hasKnownAccount = false;
			await this.enqueueAndPersist(buildWorkspaceReplacementOps(prev, this.state));
		}
	}

	async getSupabaseClient(): Promise<SupabaseClient<Database> | null> {
		return this.authUser ? this.ensureSupabase() : null;
	}
}
