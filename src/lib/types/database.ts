export type Json =
	| string
	| number
	| boolean
	| null
	| { [key: string]: Json | undefined }
	| Json[];

export type Database = {
	__InternalSupabase: {
		PostgrestVersion: '17.2';
	};
	public: {
		Tables: {
			lessons: {
				Row: {
					completed_at: string | null;
					duration_min: number;
					guide: string;
					id: string;
					material_ids: string[];
					phase_id: string;
					show_tone_quick_bar: boolean;
					sort_order: number;
					status: string;
					story_id: string | null;
					summary: string;
					tags: string[];
					title: string;
					updated_at: string;
					user_id: string;
					user_notes: string;
					vocab_ids: string[];
				};
				ComputedFields: never;
				Insert: {
					completed_at?: string | null;
					duration_min?: number;
					guide?: string;
					id: string;
					material_ids?: string[];
					phase_id: string;
					show_tone_quick_bar?: boolean;
					sort_order?: number;
					status?: string;
					story_id?: string | null;
					summary?: string;
					tags?: string[];
					title: string;
					updated_at?: string;
					user_id: string;
					user_notes?: string;
					vocab_ids?: string[];
				};
				Update: {
					completed_at?: string | null;
					duration_min?: number;
					guide?: string;
					id?: string;
					material_ids?: string[];
					phase_id?: string;
					show_tone_quick_bar?: boolean;
					sort_order?: number;
					status?: string;
					story_id?: string | null;
					summary?: string;
					tags?: string[];
					title?: string;
					updated_at?: string;
					user_id?: string;
					user_notes?: string;
					vocab_ids?: string[];
				};
				Relationships: [];
			};
			materials: {
				Row: {
					content: string;
					created_at: string;
					favorite: boolean;
					file_id: string | null;
					file_mime: string | null;
					file_name: string | null;
					file_size: number | null;
					id: string;
					notes: string;
					phase_id: string;
					storage_path: string | null;
					tags: string[];
					title: string;
					type: string;
					updated_at: string;
					user_id: string;
				};
				ComputedFields: never;
				Insert: {
					content?: string;
					created_at?: string;
					favorite?: boolean;
					file_id?: string | null;
					file_mime?: string | null;
					file_name?: string | null;
					file_size?: number | null;
					id: string;
					notes?: string;
					phase_id: string;
					storage_path?: string | null;
					tags?: string[];
					title: string;
					type: string;
					updated_at?: string;
					user_id: string;
				};
				Update: {
					content?: string;
					created_at?: string;
					favorite?: boolean;
					file_id?: string | null;
					file_mime?: string | null;
					file_name?: string | null;
					file_size?: number | null;
					id?: string;
					notes?: string;
					phase_id?: string;
					storage_path?: string | null;
					tags?: string[];
					title?: string;
					type?: string;
					updated_at?: string;
					user_id?: string;
				};
				Relationships: [];
			};
			study_logs: {
				Row: {
					created_at: string;
					id: string;
					minutes: number;
					note: string;
					phase_id: string;
					study_date: string;
					updated_at: string;
					user_id: string;
				};
				ComputedFields: never;
				Insert: {
					created_at?: string;
					id: string;
					minutes: number;
					note?: string;
					phase_id?: string;
					study_date: string;
					updated_at?: string;
					user_id: string;
				};
				Update: {
					created_at?: string;
					id?: string;
					minutes?: number;
					note?: string;
					phase_id?: string;
					study_date?: string;
					updated_at?: string;
					user_id?: string;
				};
				Relationships: [];
			};
			sync_tombstones: {
				Row: {
					deleted_at: string;
					entity_id: string;
					entity_type: string;
					user_id: string;
				};
				ComputedFields: never;
				Insert: {
					deleted_at?: string;
					entity_id: string;
					entity_type: string;
					user_id: string;
				};
				Update: {
					deleted_at?: string;
					entity_id?: string;
					entity_type?: string;
					user_id?: string;
				};
				Relationships: [];
			};
			user_workspaces: {
				Row: {
					created_at: string;
					curriculum_version: number;
					phases: NonNullable<Json>;
					profile: NonNullable<Json>;
					updated_at: string;
					user_id: string;
				};
				ComputedFields: never;
				Insert: {
					created_at?: string;
					curriculum_version?: number;
					phases?: NonNullable<Json>;
					profile?: NonNullable<Json>;
					updated_at?: string;
					user_id: string;
				};
				Update: {
					created_at?: string;
					curriculum_version?: number;
					phases?: NonNullable<Json>;
					profile?: NonNullable<Json>;
					updated_at?: string;
					user_id?: string;
				};
				Relationships: [];
			};
			vocab_items: {
				Row: {
					category: string;
					example: string;
					ease: number | null;
					example_en: string;
					hanzi: string;
					id: string;
					interval_days: number | null;
					mastery: number;
					meaning: string;
					next_review: string | null;
					phase_id: string;
					pinyin: string;
					tones: string;
					updated_at: string;
					user_id: string;
				};
				ComputedFields: never;
				Insert: {
					category?: string;
					example?: string;
					ease?: number | null;
					example_en?: string;
					hanzi: string;
					id: string;
					interval_days?: number | null;
					mastery?: number;
					meaning: string;
					next_review?: string | null;
					phase_id?: string;
					pinyin: string;
					tones?: string;
					updated_at?: string;
					user_id: string;
				};
				Update: {
					category?: string;
					example?: string;
					ease?: number | null;
					example_en?: string;
					hanzi?: string;
					id?: string;
					interval_days?: number | null;
					mastery?: number;
					meaning?: string;
					next_review?: string | null;
					phase_id?: string;
					pinyin?: string;
					tones?: string;
					updated_at?: string;
					user_id?: string;
				};
				Relationships: [];
			};
		};
		Views: {
			[_ in never]: never;
		};
		Functions: {
			apply_workspace_mutations: { Args: { p_ops: Json }; Returns: Json };
			get_workspace_snapshot: { Args: { p_since?: string | null }; Returns: Json };
		};
		Enums: {
			[_ in never]: never;
		};
		CompositeTypes: {
			[_ in never]: never;
		};
	};
};
