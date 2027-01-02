import type { LayoutServerLoad } from './$types';
import type { WorkspaceSnapshotResponse } from '#lib/types/domain';

export const load: LayoutServerLoad = async ({ locals, depends, isDataRequest }) => {
	// Re-run when the session changes, so sign-in/out in any tab reaches the client store
	depends('supabase:auth');

	const user = await locals.getAuthUser();
	let initialSnapshot: WorkspaceSnapshotResponse | null = null;

	// Client-side refreshes only need the session; the store syncs its own data by delta
	if (user && !isDataRequest) {
		try {
			const { data, error } = await locals.supabase.rpc('get_workspace_snapshot', {
				p_since: null
			});
			if (!error && data) {
				initialSnapshot = data as unknown as WorkspaceSnapshotResponse;
			}
		} catch {
			// Graceful fallback: client hydrates immediately from IndexedDB offline cache
			initialSnapshot = null;
		}
	}

	return {
		authUser: user,
		initialSnapshot
	};
};
