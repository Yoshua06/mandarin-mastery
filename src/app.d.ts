import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '#lib/types/database';

export interface AuthUserInfo {
	id: string;
	email: string | null;
	exp?: number;
}

declare global {
	namespace App {
		interface Locals {
			supabase: SupabaseClient<Database>;
			getAuthUser: () => Promise<AuthUserInfo | null>;
		}
	}
}

export {};
