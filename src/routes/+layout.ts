import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ data, depends }) => {
	depends('supabase:auth');

	return {
		authUser: data.authUser,
		initialSnapshot: data.initialSnapshot
	};
};
