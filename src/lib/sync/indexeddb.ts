// IndexedDB persistence layer for workspace state, binary files, offline sync outbox, and delta cursor.
// Backwards-compatible upgrade from v1 (preserving existing user state and uploaded files).

import type { FileRecord, SyncMutationOp, WorkspaceState } from '#lib/types/domain';

const DB_NAME = 'hanzipath_mandarin_db';
const DB_VERSION = 2;
const STORE_STATE = 'state';
const STORE_FILES = 'files';
const STORE_SYNC_META = 'sync_meta';

const STATE_KEY = 'app_state_v1';
const OUTBOX_KEY = 'pending_mutation_ops_v2';
const CURSOR_KEY = 'sync_cursor_v2';
const LAST_ACCOUNT_KEY = 'last_account_user_id_v2';

export interface SyncCursor {
	userId: string;
	lastServerTime: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
	if (dbPromise) return dbPromise;
	dbPromise = new Promise((resolve, reject) => {
		if (typeof indexedDB === 'undefined') {
			dbPromise = null;
			reject(new Error('IndexedDB is unavailable in this browser context.'));
			return;
		}

		const request = indexedDB.open(DB_NAME, DB_VERSION);
		request.onupgradeneeded = () => {
			const db = request.result;
			if (!db.objectStoreNames.contains(STORE_STATE)) {
				db.createObjectStore(STORE_STATE);
			}
			if (!db.objectStoreNames.contains(STORE_FILES)) {
				db.createObjectStore(STORE_FILES, { keyPath: 'id' });
			}
			if (!db.objectStoreNames.contains(STORE_SYNC_META)) {
				db.createObjectStore(STORE_SYNC_META);
			}
		};
		request.onsuccess = () => {
			const db = request.result;
			db.onversionchange = () => {
				db.close();
				dbPromise = null;
			};
			db.onclose = () => {
				dbPromise = null;
			};
			resolve(db);
		};
		request.onerror = () => {
			dbPromise = null;
			reject(request.error);
		};
		request.onblocked = () => {
			dbPromise = null;
			reject(new Error('Local storage upgrade blocked by another open tab.'));
		};
	});
	return dbPromise;
}

export async function loadAppState(): Promise<WorkspaceState | null> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_STATE, 'readonly');
		const req = tx.objectStore(STORE_STATE).get(STATE_KEY);
		req.onsuccess = () => resolve((req.result as WorkspaceState | undefined) || null);
		req.onerror = () => reject(req.error);
		tx.onabort = () => reject(tx.error || new Error('IndexedDB read transaction aborted.'));
	});
}

function toPlainClone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

export async function saveAppState(state: WorkspaceState): Promise<WorkspaceState> {
	const db = await openDB();
	const payload: WorkspaceState = {
		...toPlainClone(state),
		updatedAt: new Date().toISOString()
	};
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_STATE, 'readwrite');
		tx.objectStore(STORE_STATE).put(payload, STATE_KEY);
		tx.oncomplete = () => resolve(payload);
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error || new Error('IndexedDB write transaction aborted.'));
	});
}

export async function loadPendingOutbox(): Promise<SyncMutationOp[]> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_SYNC_META, 'readonly');
		const req = tx.objectStore(STORE_SYNC_META).get(OUTBOX_KEY);
		req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as SyncMutationOp[]) : []);
		req.onerror = () => reject(req.error);
		tx.onabort = () => reject(tx.error || new Error('Outbox read aborted.'));
	});
}

export async function savePendingOutbox(ops: SyncMutationOp[]): Promise<void> {
	const db = await openDB();
	const plainOps = toPlainClone(ops);
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_SYNC_META, 'readwrite');
		tx.objectStore(STORE_SYNC_META).put(plainOps, OUTBOX_KEY);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error || new Error('Outbox write aborted.'));
	});
}

export async function loadSyncCursor(): Promise<SyncCursor | null> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_SYNC_META, 'readonly');
		const req = tx.objectStore(STORE_SYNC_META).get(CURSOR_KEY);
		req.onsuccess = () => resolve((req.result as SyncCursor | undefined) || null);
		req.onerror = () => reject(req.error);
		tx.onabort = () => reject(tx.error || new Error('Sync cursor read aborted.'));
	});
}

export async function saveSyncCursor(cursor: SyncCursor | null): Promise<void> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_SYNC_META, 'readwrite');
		if (cursor) {
			tx.objectStore(STORE_SYNC_META).put(cursor, CURSOR_KEY);
		} else {
			tx.objectStore(STORE_SYNC_META).delete(CURSOR_KEY);
		}
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error || new Error('Sync cursor write aborted.'));
	});
}

export async function loadLastAccountUserId(): Promise<string | null> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_SYNC_META, 'readonly');
		const req = tx.objectStore(STORE_SYNC_META).get(LAST_ACCOUNT_KEY);
		req.onsuccess = () =>
			resolve(typeof req.result === 'string' && req.result ? req.result : null);
		req.onerror = () => reject(req.error);
		tx.onabort = () => reject(tx.error || new Error('Last account read aborted.'));
	});
}

export async function saveLastAccountUserId(userId: string | null): Promise<void> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_SYNC_META, 'readwrite');
		if (userId) {
			tx.objectStore(STORE_SYNC_META).put(userId, LAST_ACCOUNT_KEY);
		} else {
			tx.objectStore(STORE_SYNC_META).delete(LAST_ACCOUNT_KEY);
		}
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error || new Error('Last account write aborted.'));
	});
}

export async function saveFileRecord(
	input: Omit<FileRecord, 'updatedAt'> & { updatedAt?: string }
): Promise<FileRecord> {
	const db = await openDB();
	const record: FileRecord = {
		id: input.id,
		name: input.name,
		mimeType: input.mimeType || 'application/octet-stream',
		size: input.size || (input.blob ? input.blob.size : 0),
		blob: input.blob,
		updatedAt: input.updatedAt || new Date().toISOString()
	};
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_FILES, 'readwrite');
		tx.objectStore(STORE_FILES).put(record);
		tx.oncomplete = () => resolve(record);
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error || new Error('IndexedDB file write aborted.'));
	});
}

export async function getFileRecord(id: string): Promise<FileRecord | null> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_FILES, 'readonly');
		const req = tx.objectStore(STORE_FILES).get(id);
		req.onsuccess = () => resolve((req.result as FileRecord | undefined) || null);
		req.onerror = () => reject(req.error);
		tx.onabort = () => reject(tx.error || new Error('IndexedDB file read aborted.'));
	});
}

export async function deleteFileRecord(id: string): Promise<void> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_FILES, 'readwrite');
		tx.objectStore(STORE_FILES).delete(id);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error || new Error('IndexedDB file delete aborted.'));
	});
}

export async function clearAllStorage(): Promise<void> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction([STORE_STATE, STORE_FILES, STORE_SYNC_META], 'readwrite');
		tx.objectStore(STORE_STATE).clear();
		tx.objectStore(STORE_FILES).clear();
		tx.objectStore(STORE_SYNC_META).clear();
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error || new Error('IndexedDB clear aborted.'));
	});
}
