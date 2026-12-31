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
	loadPendingOutbox,
	loadSyncCursor,
	saveAppState,
	saveFileRecord,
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
	type RealtimeRowChange
} from '#lib/sync/outbox';
import {
	deleteFileFromSupabaseStorage,
	fetchWorkspaceSnapshotApi,
	flushMutationsApi,
	subscribeRealtimeDeltas,
	uploadFileToSupabaseStorage
} from '#lib/sync/engine';
import {
	computeNextReviewIso,
	formatBytes,
	hydrateSeedMetadata,
	migrateStateIfNeeded,
	todayIso,
	uid
} from '#lib/utils/state-utils';
import { toggleMarkdownCheckbox } from '#lib/utils/markdown';
import type { AuthUserInfo } from '../../app';
import { ui } from './ui.svelte';
import { focusTimer } from './timer.svelte';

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

class WorkspaceStore {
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

	private supabase: SupabaseClient<Database> | null = null;
	private outbox: SyncMutationOp[] = [];
	private lastServerCursor: string | null = null;
	private flushTimer: ReturnType<typeof setTimeout> | null = null;
	private retryTimer: ReturnType<typeof setTimeout> | null = null;
	private retryAttempt = 0;
	private isFlushing = false;
	private realtimeChannel: RealtimeChannel | null = null;
	private suppressEchoUntil = 0;
	private bootPromise: Promise<void> | null = null;
	private activeUserIdBooted: string | null = null;

	getPhaseById(id: string): Phase | undefined {
		return this.state.phases.find((p) => p.id === id);
	}

	/**
	 * Synchronous SSR seeding before client hydration so initial HTML already renders real user data
	 * when signed in (or clean starter curriculum when anonymous).
	 */
	seedFromServer(user: AuthUserInfo | null, snapshot: WorkspaceSnapshotResponse | null): void {
		this.authUser = user;
		if (snapshot && snapshot.exists) {
			const hydrated = applyWorkspaceSnapshot(this.state, snapshot);
			if (hydrated) {
				migrateStateIfNeeded(hydrated);
				hydrateSeedMetadata(hydrated);
				this.state = hydrated;
				this.lastServerCursor = snapshot.server_time;
				this.lastSyncedAt = snapshot.server_time;
				this.syncStatus = 'synced';
			}
		} else if (!user) {
			this.syncStatus = 'local';
		}
	}

	/**
	 * Client-side bootstrap: hydrates IndexedDB local cache + persistent offline outbox,
	 * reconciles with SSR/cloud snapshot via single-RPC delta sync, and opens zero-refetch Realtime.
	 */
	async initClient(
		supabase: SupabaseClient<Database>,
		user: AuthUserInfo | null,
		ssrSnapshot: WorkspaceSnapshotResponse | null
	): Promise<void> {
		this.supabase = supabase;
		if (typeof navigator !== 'undefined') {
			this.isOnline = navigator.onLine;
		}

		// Prevent duplicate boot runs for the same user
		const targetKey = user?.id || '__local__';
		if (this.bootPromise && this.activeUserIdBooted === targetKey) {
			return this.bootPromise;
		}
		this.activeUserIdBooted = targetKey;

		this.bootPromise = (async () => {
			try {
				const [savedLocal, savedOutbox, savedCursor] = await Promise.all([
					loadAppState().catch(() => null),
					loadPendingOutbox().catch(() => []),
					loadSyncCursor().catch(() => null)
				]);

				this.outbox = savedOutbox;
				this.pendingOpsCount = this.outbox.length;
				if (savedCursor && user && savedCursor.userId === user.id) {
					this.lastServerCursor = savedCursor.lastServerTime;
				}

				if (user && ssrSnapshot && ssrSnapshot.exists) {
					// SSR already fetched fresh snapshot in 1 RPC; apply and save locally
					const merged = applyWorkspaceSnapshot(savedLocal || createInitialState(), ssrSnapshot);
					if (merged) {
						migrateStateIfNeeded(merged);
						hydrateSeedMetadata(merged);
						this.state = merged;
						this.lastServerCursor = ssrSnapshot.server_time;
						this.lastSyncedAt = ssrSnapshot.server_time;
						await Promise.all([
							saveAppState(this.state),
							saveSyncCursor({ userId: user.id, lastServerTime: ssrSnapshot.server_time })
						]);
					}
				} else if (savedLocal && savedLocal.phases && savedLocal.lessons) {
					const migrated = migrateStateIfNeeded(savedLocal);
					hydrateSeedMetadata(savedLocal);
					this.state = savedLocal;
					if (migrated) await saveAppState(this.state);
				} else {
					this.state = createInitialState();
					await saveAppState(this.state);
				}

				applyThemeToDom(this.state.profile.theme || 'light');
				focusTimer.resetToSegment(-1, this.activePhase, this.state.profile.dailyGoalMin);
				this.hydrated = true;

				if (user) {
					await this.connectAuthenticatedUser(user, {
						skipInitialPull: Boolean(ssrSnapshot?.exists),
						showWelcome: false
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

	handleOnlineChange(online: boolean): void {
		this.isOnline = online;
		if (online && this.authUser) {
			if (this.outbox.length > 0) {
				void this.flushOutboxNow();
			} else {
				void this.pullDeltaFromCloud({ silent: true });
			}
		} else if (!online && this.authUser) {
			this.syncStatus = 'offline';
		}
	}

	flushOnPageHide(): void {
		if (!this.authUser || this.outbox.length === 0) return;
		if (this.flushTimer) {
			clearTimeout(this.flushTimer);
			this.flushTimer = null;
		}
		// Keepalive fetch ensures in-flight edits finish cleanly on tab close
		const batch = [...this.outbox];
		void flushMutationsApi(batch, { keepalive: true })
			.then(() => {
				this.outbox = [];
				this.pendingOpsCount = 0;
				void savePendingOutbox([]);
			})
			.catch(() => {
				// Remains persisted in IndexedDB outbox for next session
			});
	}

	// ---------- Cloud Session & Realtime Lifecycle ----------

	async connectAuthenticatedUser(
		user: AuthUserInfo | null,
		{ skipInitialPull = false, showWelcome = false } = {}
	): Promise<void> {
		this.authUser = user;
		if (!user) {
			this.syncStatus = 'local';
			this.realtimeConnected = false;
			this.lastServerCursor = null;
			await this.unsubscribeRealtime();
			await saveSyncCursor(null).catch(() => {});
			return;
		}

		// Flush any queued offline mutations before pulling so local edits are never overwritten
		if (this.outbox.length > 0 && this.isOnline) {
			await this.flushOutboxNow();
		}

		if (!skipInitialPull) {
			this.syncStatus = 'syncing';
			try {
				const cursorToUse =
					this.lastServerCursor && this.state.lessons.length > 0 ? this.lastServerCursor : null;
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
						ui.showToast('Signed in! Loaded your synced Mandarin workspace.', 'success');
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
						ui.showToast('Signed in! Synced your workspace to Supabase Realtime.', 'success');
					}
				}
			} catch (err) {
				this.syncStatus = this.isOnline ? 'error' : 'offline';
				const msg = err instanceof Error ? err.message : 'Sync error';
				if (showWelcome) ui.showToast(`Supabase sync error: ${msg}`, 'error');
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
		// Never overwrite active text editing in open inputs/textareas
		if (typeof document !== 'undefined') {
			const tag = document.activeElement?.tagName;
			if (tag === 'TEXTAREA' || tag === 'INPUT') {
				return;
			}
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
		this.pendingOpsCount = this.outbox.length;
		await savePendingOutbox(this.outbox).catch(() => {});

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

		if (this.flushTimer) {
			clearTimeout(this.flushTimer);
			this.flushTimer = null;
		}
		if (this.retryTimer) {
			clearTimeout(this.retryTimer);
			this.retryTimer = null;
		}

		this.isFlushing = true;
		this.syncStatus = 'syncing';
		const batchToSend = [...this.outbox];
		this.suppressEchoUntil = Date.now() + 2200;

		try {
			const result = await flushMutationsApi(batchToSend);
			// Remove only the exact operations we sent; keep any new ones appended mid-flight
			const sentCount = batchToSend.length;
			this.outbox = this.outbox.slice(sentCount);
			this.pendingOpsCount = this.outbox.length;
			await savePendingOutbox(this.outbox).catch(() => {});

			this.lastServerCursor = result.server_time;
			this.lastSyncedAt = result.server_time;
			this.lastSyncMs = result.durationMs;
			this.retryAttempt = 0;

			if (this.authUser) {
				await saveSyncCursor({
					userId: this.authUser.id,
					lastServerTime: result.server_time
				}).catch(() => {});
			}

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
			this.syncStatus = this.isOnline ? 'error' : 'offline';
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
			if (!silent) ui.showToast('Offline — changes will sync when reconnected.', 'error');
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
				ui.showToast(
					since ? `Synced delta in ${durationMs}ms!` : `Refreshed full workspace in ${durationMs}ms!`,
					'success'
				);
			}
		} catch (err) {
			this.syncStatus = 'error';
			const msg = err instanceof Error ? err.message : 'Sync failed';
			if (!silent) ui.showToast(`Cloud refresh failed: ${msg}`, 'error');
		}
	}

	async pushFullWorkspaceNow(): Promise<void> {
		if (!this.authUser) return;
		this.syncStatus = 'syncing';
		try {
			const ops = buildFullWorkspaceSeedOps(this.state);
			this.suppressEchoUntil = Date.now() + 2500;
			const res = await flushMutationsApi(ops);
			this.outbox = [];
			this.pendingOpsCount = 0;
			await savePendingOutbox([]);
			this.lastServerCursor = res.server_time;
			this.lastSyncedAt = res.server_time;
			this.lastSyncMs = res.durationMs;
			await saveSyncCursor({ userId: this.authUser.id, lastServerTime: res.server_time });
			this.syncStatus = 'synced';
			ui.showToast(`Synced ${res.applied} items in 1 atomic batch (${res.durationMs}ms)!`, 'success');
		} catch (err) {
			this.syncStatus = 'error';
			const msg = err instanceof Error ? err.message : 'Sync failed';
			ui.showToast(`Sync failed: ${msg}`, 'error');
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
		await this.unsubscribeRealtime();
		await fetch('/api/auth/signout', { method: 'POST', credentials: 'same-origin' });
		await this.supabase?.auth.signOut().catch(() => {});
		this.outbox = [];
		this.pendingOpsCount = 0;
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
		focusTimer.resetToSegment(-1, this.activePhase, this.state.profile.dailyGoalMin);
		await this.enqueueAndPersist([workspaceToOp(this.state)]);
	}

	async setActivePhase(phaseId: string): Promise<void> {
		this.state.profile = { ...this.state.profile, activePhaseId: phaseId };
		focusTimer.resetToSegment(-1, this.activePhase, this.state.profile.dailyGoalMin);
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
		const idx = this.state.lessons.findIndex((l) => l.id === lesson.id);
		if (idx >= 0) {
			const next = [...this.state.lessons];
			next[idx] = lesson;
			this.state.lessons = next;
		} else {
			this.state.lessons = [...this.state.lessons, lesson];
		}
		await this.enqueueAndPersist([lessonToOp(lesson)]);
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
		const idx = this.state.materials.findIndex((m) => m.id === material.id);
		if (idx >= 0) {
			const next = [...this.state.materials];
			next[idx] = material;
			this.state.materials = next;
		} else {
			this.state.materials = [material, ...this.state.materials];
		}
		await this.enqueueAndPersist([materialToOp(material)]);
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
						ui.showToast(`Local save OK, cloud file upload failed: ${msg}`, 'error');
					}
				} else {
					oversizedForCloud++;
				}
			}

			const mat: Material = {
				id: uid('mat'),
				title: file.name.replace(/\.[^.]+$/, ''),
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
			ui.showToast(
				`Saved ${count} file(s) locally (${oversizedForCloud} exceeded the 25 MB cloud limit).`
			);
		} else if (count > 0) {
			ui.showToast(
				cloudUploaded > 0
					? `Saved ${count} file(s) locally & synced to private Supabase Storage!`
					: `Saved ${count} file(s) to your local Vault!`,
				'success'
			);
		}
	}

	async upsertVocab(item: VocabItem): Promise<void> {
		const idx = this.state.vocab.findIndex((v) => v.id === item.id);
		if (idx >= 0) {
			const next = [...this.state.vocab];
			next[idx] = item;
			this.state.vocab = next;
		} else {
			this.state.vocab = [item, ...this.state.vocab];
		}
		await this.enqueueAndPersist([vocabToOp(item)]);
	}

	async rateVocabCard(vocabId: string, mastery: number): Promise<void> {
		const target = this.state.vocab.find((v) => v.id === vocabId);
		if (!target) return;
		const updated: VocabItem = {
			...target,
			mastery,
			nextReview: computeNextReviewIso(mastery)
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
			minutes: Math.min(1440, Math.max(1, Number(input.minutes) || 30)),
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
		migrateStateIfNeeded(nextState);
		hydrateSeedMetadata(nextState);
		this.state = nextState;
		applyThemeToDom(this.state.profile.theme || 'light');
		const ops = buildWorkspaceReplacementOps(prev, this.state);
		await this.enqueueAndPersist(ops);
	}

	async resetToStarterCurriculum(): Promise<void> {
		const prev = this.state;
		await clearAllStorage();
		this.state = createInitialState();
		applyThemeToDom(this.state.profile.theme);
		focusTimer.resetToSegment(-1, this.activePhase, this.state.profile.dailyGoalMin);
		if (this.authUser) {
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

export const workspace = new WorkspaceStore();
