// High-efficiency Cloud Sync Engine for HanziPath:
// - Single-roundtrip SSR/API snapshot & cursor-based delta sync (GET /api/workspace?since=...)
// - Atomic coalesced batch mutation push (POST /api/workspace/mutations -> Postgres RPC)
// - Zero-refetch granular Supabase Realtime row patching (INSERT/UPDATE/DELETE)
// - Private Supabase Storage uploads + signed streaming URLs

import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '#lib/types/database';
import type { SyncMutationOp, WorkspaceSnapshotResponse } from '#lib/types/domain';
import type { RealtimeRowChange } from './outbox';

const STORAGE_BUCKET = 'learning-materials';
const MAX_BATCH_OPS = 400;
const MAX_KEEPALIVE_BYTES = 60 * 1024; // Browsers cap keepalive fetch body at 64 KiB

export class SyncHttpError extends Error {
	status: number;
	constructor(message: string, status: number) {
		super(message);
		this.name = 'SyncHttpError';
		this.status = status;
	}
}

export interface MutationFlushResult {
	applied: number;
	server_time: string;
	durationMs: number;
}

export async function fetchWorkspaceSnapshotApi(
	since?: string | null
): Promise<{ snapshot: WorkspaceSnapshotResponse; durationMs: number }> {
	const t0 = performance.now();
	const url = since
		? `/api/workspace?since=${encodeURIComponent(since)}`
		: '/api/workspace';
	const res = await fetch(url, {
		method: 'GET',
		credentials: 'same-origin',
		headers: { Accept: 'application/json' }
	});
	const body = await res.json().catch(() => ({}));
	if (!res.ok) {
		throw new SyncHttpError(body?.error || `Workspace fetch failed (${res.status})`, res.status);
	}
	return {
		snapshot: body as WorkspaceSnapshotResponse,
		durationMs: Math.round(performance.now() - t0)
	};
}

export async function flushMutationsApi(
	ops: SyncMutationOp[],
	{ keepalive = false } = {}
): Promise<MutationFlushResult> {
	if (ops.length === 0) {
		return { applied: 0, server_time: new Date().toISOString(), durationMs: 0 };
	}

	const t0 = performance.now();
	let totalApplied = 0;
	let lastServerTime = new Date().toISOString();

	for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
		const chunk = ops.slice(i, i + MAX_BATCH_OPS);
		const payload = JSON.stringify({ ops: chunk });
		// Only pass keepalive when serialized payload fits comfortably inside the 64 KiB browser limit
		const useKeepalive = keepalive && new TextEncoder().encode(payload).byteLength <= MAX_KEEPALIVE_BYTES;
		const res = await fetch('/api/workspace/mutations', {
			method: 'POST',
			credentials: 'same-origin',
			keepalive: useKeepalive,
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
			body: payload
		});
		const body = await res.json().catch(() => ({}));
		if (!res.ok) {
			throw new SyncHttpError(body?.error || `Mutation sync failed (${res.status})`, res.status);
		}
		totalApplied += Number(body?.applied) || chunk.length;
		if (body?.server_time) lastServerTime = String(body.server_time);
	}

	return {
		applied: totalApplied,
		server_time: lastServerTime,
		durationMs: Math.round(performance.now() - t0)
	};
}

// ---------- Private Supabase Storage Bucket Sync ----------

function buildStoragePath(userId: string, fileId: string, fileName: string): string {
	const safe = (fileName || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
	return `${userId}/${fileId}_${safe}`;
}

export async function uploadFileToSupabaseStorage(
	supabase: SupabaseClient<Database>,
	userId: string,
	{ id, name, blob, mimeType }: { id: string; name: string; blob: Blob; mimeType?: string }
): Promise<string> {
	const storagePath = buildStoragePath(userId, id, name);
	const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(storagePath, blob, {
		contentType: mimeType || 'application/octet-stream',
		upsert: true
	});
	if (error) throw error;
	return storagePath;
}

export async function downloadFileFromSupabaseStorage(
	supabase: SupabaseClient<Database>,
	storagePath: string
): Promise<Blob> {
	const { data, error } = await supabase.storage.from(STORAGE_BUCKET).download(storagePath);
	if (error) throw error;
	return data;
}

export async function fetchSignedStorageUrl(storagePath: string): Promise<string> {
	const res = await fetch(`/api/storage/signed-url?path=${encodeURIComponent(storagePath)}`, {
		credentials: 'same-origin'
	});
	const body = await res.json().catch(() => ({}));
	if (!res.ok || !body?.signedUrl) {
		throw new SyncHttpError(body?.error || 'Could not obtain signed storage URL.', res.status);
	}
	return String(body.signedUrl);
}

export async function deleteFileFromSupabaseStorage(
	supabase: SupabaseClient<Database>,
	storagePath: string | null | undefined
): Promise<void> {
	if (!storagePath) return;
	const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
	if (error) throw error;
}

// ---------- Zero-Refetch Realtime Postgres Changes Subscription ----------

const WATCHED_TABLES = [
	'user_workspaces',
	'lessons',
	'materials',
	'vocab_items',
	'study_logs'
] as const;

export function subscribeRealtimeDeltas(
	supabase: SupabaseClient<Database>,
	userId: string,
	callbacks: {
		onRowChange: (change: RealtimeRowChange) => void;
		onSubscribed?: (isReconnect: boolean) => void;
		onDisconnected?: () => void;
	}
): RealtimeChannel {
	let hasSubscribedOnce = false;
	const channel = supabase.channel(`hanzipath-delta-${userId}`);

	for (const table of WATCHED_TABLES) {
		channel.on(
			'postgres_changes',
			{
				event: '*',
				schema: 'public',
				table,
				filter: `user_id=eq.${userId}`
			},
			(payload) => {
				const eventType = payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE';
				callbacks.onRowChange({
					table,
					eventType,
					newRow:
						payload.new && Object.keys(payload.new).length > 0
							? (payload.new as Record<string, unknown>)
							: null,
					oldRow:
						payload.old && Object.keys(payload.old).length > 0
							? (payload.old as Record<string, unknown>)
							: null
				});
			}
		);
	}

	channel.subscribe((status) => {
		if (status === 'SUBSCRIBED') {
			const isReconnect = hasSubscribedOnce;
			hasSubscribedOnce = true;
			callbacks.onSubscribed?.(isReconnect);
		} else if (status === 'CLOSED' || status === 'TIMED_OUT' || status === 'CHANNEL_ERROR') {
			callbacks.onDisconnected?.();
		}
	});

	return channel;
}
