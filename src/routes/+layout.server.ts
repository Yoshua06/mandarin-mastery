import type { LayoutServerLoad } from './$types';
import type { WorkspaceSnapshotResponse } from '#lib/types/domain';

export const load: LayoutServerLoad = async ({ cookies, locals }) => {
	const user = await locals.getAuthUser();
	let initialSnapshot: WorkspaceSnapshotResponse | null = null;

	if (user) {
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
		cookies: cookies.getAll(),
		authUser: user,
		initialSnapshot
	};
};
