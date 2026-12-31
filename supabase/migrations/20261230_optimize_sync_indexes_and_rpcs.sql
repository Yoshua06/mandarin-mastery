-- HanziPath Production Performance & Sync Migration
-- Applied to Supabase project qdwxnoxwrszmeqoddfrt as optimize_sync_indexes_and_rpcs
-- 100% backwards-compatible, non-destructive upgrade for single-roundtrip bootstrap,
-- incremental delta sync, atomic batch mutations, and composite/partial indexes.

ALTER TABLE public.study_logs
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE public.study_logs
  SET updated_at = COALESCE(created_at, now())
  WHERE updated_at IS NULL;

ALTER TABLE public.user_workspaces REPLICA IDENTITY FULL;
ALTER TABLE public.lessons REPLICA IDENTITY FULL;
ALTER TABLE public.materials REPLICA IDENTITY FULL;
ALTER TABLE public.vocab_items REPLICA IDENTITY FULL;
ALTER TABLE public.study_logs REPLICA IDENTITY FULL;

CREATE INDEX IF NOT EXISTS idx_lessons_user_updated
  ON public.lessons (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_materials_user_fav_created
  ON public.materials (user_id, favorite DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_materials_user_updated
  ON public.materials (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_vocab_user_due
  ON public.vocab_items (user_id, next_review NULLS FIRST)
  WHERE mastery < 3;

CREATE INDEX IF NOT EXISTS idx_vocab_user_updated
  ON public.vocab_items (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_study_logs_user_created
  ON public.study_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_study_logs_user_updated
  ON public.study_logs (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.sync_tombstones (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('lesson', 'material', 'vocab', 'study_log')),
  entity_id text NOT NULL,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, entity_type, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_sync_tombstones_user_deleted
  ON public.sync_tombstones (user_id, deleted_at DESC);

ALTER TABLE public.sync_tombstones ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.sync_tombstones FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sync_tombstones TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sync_tombstones' AND policyname = 'tombstones_select_own'
  ) THEN
    CREATE POLICY tombstones_select_own ON public.sync_tombstones
      FOR SELECT TO authenticated
      USING ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sync_tombstones' AND policyname = 'tombstones_insert_own'
  ) THEN
    CREATE POLICY tombstones_insert_own ON public.sync_tombstones
      FOR INSERT TO authenticated
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sync_tombstones' AND policyname = 'tombstones_update_own'
  ) THEN
    CREATE POLICY tombstones_update_own ON public.sync_tombstones
      FOR UPDATE TO authenticated
      USING ((SELECT auth.uid()) = user_id)
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sync_tombstones' AND policyname = 'tombstones_delete_own'
  ) THEN
    CREATE POLICY tombstones_delete_own ON public.sync_tombstones
      FOR DELETE TO authenticated
      USING ((SELECT auth.uid()) = user_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_workspaces_updated_at ON public.user_workspaces;
CREATE TRIGGER trg_user_workspaces_updated_at
  BEFORE UPDATE ON public.user_workspaces
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_lessons_updated_at ON public.lessons;
CREATE TRIGGER trg_lessons_updated_at
  BEFORE UPDATE ON public.lessons
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_materials_updated_at ON public.materials;
CREATE TRIGGER trg_materials_updated_at
  BEFORE UPDATE ON public.materials
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_vocab_items_updated_at ON public.vocab_items;
CREATE TRIGGER trg_vocab_items_updated_at
  BEFORE UPDATE ON public.vocab_items
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_study_logs_updated_at ON public.study_logs;
CREATE TRIGGER trg_study_logs_updated_at
  BEFORE UPDATE ON public.study_logs
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.record_sync_tombstone()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) = OLD.user_id THEN
    INSERT INTO public.sync_tombstones (user_id, entity_type, entity_id, deleted_at)
    VALUES (OLD.user_id, TG_ARGV[0], OLD.id, now())
    ON CONFLICT (user_id, entity_type, entity_id)
    DO UPDATE SET deleted_at = EXCLUDED.deleted_at;
  END IF;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_sync_tombstone()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) = NEW.user_id THEN
    DELETE FROM public.sync_tombstones
    WHERE user_id = NEW.user_id
      AND entity_type = TG_ARGV[0]
      AND entity_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lessons_tombstone_del ON public.lessons;
CREATE TRIGGER trg_lessons_tombstone_del
  AFTER DELETE ON public.lessons
  FOR EACH ROW EXECUTE FUNCTION public.record_sync_tombstone('lesson');

DROP TRIGGER IF EXISTS trg_lessons_tombstone_ins ON public.lessons;
CREATE TRIGGER trg_lessons_tombstone_ins
  AFTER INSERT ON public.lessons
  FOR EACH ROW EXECUTE FUNCTION public.clear_sync_tombstone('lesson');

DROP TRIGGER IF EXISTS trg_materials_tombstone_del ON public.materials;
CREATE TRIGGER trg_materials_tombstone_del
  AFTER DELETE ON public.materials
  FOR EACH ROW EXECUTE FUNCTION public.record_sync_tombstone('material');

DROP TRIGGER IF EXISTS trg_materials_tombstone_ins ON public.materials;
CREATE TRIGGER trg_materials_tombstone_ins
  AFTER INSERT ON public.materials
  FOR EACH ROW EXECUTE FUNCTION public.clear_sync_tombstone('material');

DROP TRIGGER IF EXISTS trg_vocab_tombstone_del ON public.vocab_items;
CREATE TRIGGER trg_vocab_tombstone_del
  AFTER DELETE ON public.vocab_items
  FOR EACH ROW EXECUTE FUNCTION public.record_sync_tombstone('vocab');

DROP TRIGGER IF EXISTS trg_vocab_tombstone_ins ON public.vocab_items;
CREATE TRIGGER trg_vocab_tombstone_ins
  AFTER INSERT ON public.vocab_items
  FOR EACH ROW EXECUTE FUNCTION public.clear_sync_tombstone('vocab');

DROP TRIGGER IF EXISTS trg_study_logs_tombstone_del ON public.study_logs;
CREATE TRIGGER trg_study_logs_tombstone_del
  AFTER DELETE ON public.study_logs
  FOR EACH ROW EXECUTE FUNCTION public.record_sync_tombstone('study_log');

DROP TRIGGER IF EXISTS trg_study_logs_tombstone_ins ON public.study_logs;
CREATE TRIGGER trg_study_logs_tombstone_ins
  AFTER INSERT ON public.study_logs
  FOR EACH ROW EXECUTE FUNCTION public.clear_sync_tombstone('study_log');

CREATE OR REPLACE FUNCTION public.get_workspace_snapshot(p_since timestamptz DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_now timestamptz := now();
  v_ws public.user_workspaces%ROWTYPE;
  v_exists boolean := false;
  v_workspace_json jsonb := NULL;
  v_lessons jsonb := '[]'::jsonb;
  v_materials jsonb := '[]'::jsonb;
  v_vocab jsonb := '[]'::jsonb;
  v_study_logs jsonb := '[]'::jsonb;
  v_tombstones jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_ws
  FROM public.user_workspaces
  WHERE user_id = v_uid;

  v_exists := FOUND;

  IF NOT v_exists THEN
    RETURN jsonb_build_object(
      'mode', CASE WHEN p_since IS NULL THEN 'full' ELSE 'delta' END,
      'exists', false,
      'server_time', v_now,
      'workspace', NULL,
      'lessons', '[]'::jsonb,
      'materials', '[]'::jsonb,
      'vocab', '[]'::jsonb,
      'study_logs', '[]'::jsonb,
      'tombstones', '[]'::jsonb
    );
  END IF;

  IF p_since IS NULL OR v_ws.updated_at > p_since THEN
    v_workspace_json := jsonb_build_object(
      'user_id', v_ws.user_id,
      'profile', v_ws.profile,
      'phases', v_ws.phases,
      'curriculum_version', v_ws.curriculum_version,
      'created_at', v_ws.created_at,
      'updated_at', v_ws.updated_at
    );
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.phase_id, t.sort_order), '[]'::jsonb)
  INTO v_lessons
  FROM public.lessons t
  WHERE t.user_id = v_uid
    AND (p_since IS NULL OR t.updated_at > p_since);

  SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.favorite DESC, t.created_at DESC), '[]'::jsonb)
  INTO v_materials
  FROM public.materials t
  WHERE t.user_id = v_uid
    AND (p_since IS NULL OR t.updated_at > p_since);

  SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.updated_at DESC), '[]'::jsonb)
  INTO v_vocab
  FROM public.vocab_items t
  WHERE t.user_id = v_uid
    AND (p_since IS NULL OR t.updated_at > p_since);

  SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.study_date DESC, t.created_at DESC), '[]'::jsonb)
  INTO v_study_logs
  FROM public.study_logs t
  WHERE t.user_id = v_uid
    AND (p_since IS NULL OR t.updated_at > p_since);

  IF p_since IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'entity_type', t.entity_type,
        'entity_id', t.entity_id,
        'deleted_at', t.deleted_at
      )
      ORDER BY t.deleted_at ASC
    ), '[]'::jsonb)
    INTO v_tombstones
    FROM public.sync_tombstones t
    WHERE t.user_id = v_uid
      AND t.deleted_at > p_since;
  END IF;

  RETURN jsonb_build_object(
    'mode', CASE WHEN p_since IS NULL THEN 'full' ELSE 'delta' END,
    'exists', true,
    'server_time', v_now,
    'workspace', v_workspace_json,
    'lessons', v_lessons,
    'materials', v_materials,
    'vocab', v_vocab,
    'study_logs', v_study_logs,
    'tombstones', v_tombstones
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_workspace_mutations(p_ops jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_op jsonb;
  v_type text;
  v_payload jsonb;
  v_count integer := 0;
  v_has_deletes boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_ops IS NULL OR jsonb_typeof(p_ops) <> 'array' THEN
    RAISE EXCEPTION 'p_ops must be a JSON array' USING ERRCODE = '22023';
  END IF;

  IF jsonb_array_length(p_ops) > 500 THEN
    RAISE EXCEPTION 'Mutation batch exceeds maximum of 500 operations' USING ERRCODE = '22023';
  END IF;

  FOR v_op IN SELECT value FROM jsonb_array_elements(p_ops)
  LOOP
    v_type := v_op->>'op';
    v_payload := COALESCE(v_op->'data', '{}'::jsonb);

    CASE v_type
      WHEN 'upsert_workspace' THEN
        INSERT INTO public.user_workspaces (user_id, profile, phases, curriculum_version, updated_at)
        VALUES (
          v_uid,
          COALESCE(v_payload->'profile', '{}'::jsonb),
          COALESCE(v_payload->'phases', '[]'::jsonb),
          COALESCE((v_payload->>'curriculum_version')::integer, 3),
          now()
        )
        ON CONFLICT (user_id) DO UPDATE SET
          profile = CASE WHEN v_payload ? 'profile' THEN EXCLUDED.profile ELSE public.user_workspaces.profile END,
          phases = CASE WHEN v_payload ? 'phases' THEN EXCLUDED.phases ELSE public.user_workspaces.phases END,
          curriculum_version = CASE WHEN v_payload ? 'curriculum_version' THEN EXCLUDED.curriculum_version ELSE public.user_workspaces.curriculum_version END,
          updated_at = now();

      WHEN 'upsert_lesson' THEN
        INSERT INTO public.lessons (
          user_id, id, phase_id, sort_order, title, duration_min, tags, status,
          completed_at, summary, guide, user_notes, material_ids, vocab_ids,
          story_id, show_tone_quick_bar, updated_at
        )
        VALUES (
          v_uid,
          v_payload->>'id',
          COALESCE(v_payload->>'phase_id', 'phase-0'),
          COALESCE((v_payload->>'sort_order')::integer, 1),
          COALESCE(v_payload->>'title', 'Untitled Lesson'),
          LEAST(240, GREATEST(5, COALESCE((v_payload->>'duration_min')::integer, 30))),
          COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_payload->'tags', '[]'::jsonb))), '{}'::text[]),
          CASE WHEN (v_payload->>'status') IN ('not_started', 'in_progress', 'completed') THEN v_payload->>'status' ELSE 'not_started' END,
          NULLIF(v_payload->>'completed_at', '')::timestamptz,
          COALESCE(v_payload->>'summary', ''),
          COALESCE(v_payload->>'guide', ''),
          COALESCE(v_payload->>'user_notes', ''),
          COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_payload->'material_ids', '[]'::jsonb))), '{}'::text[]),
          COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_payload->'vocab_ids', '[]'::jsonb))), '{}'::text[]),
          NULLIF(v_payload->>'story_id', ''),
          COALESCE((v_payload->>'show_tone_quick_bar')::boolean, false),
          now()
        )
        ON CONFLICT (user_id, id) DO UPDATE SET
          phase_id = EXCLUDED.phase_id,
          sort_order = EXCLUDED.sort_order,
          title = EXCLUDED.title,
          duration_min = EXCLUDED.duration_min,
          tags = EXCLUDED.tags,
          status = EXCLUDED.status,
          completed_at = EXCLUDED.completed_at,
          summary = EXCLUDED.summary,
          guide = EXCLUDED.guide,
          user_notes = EXCLUDED.user_notes,
          material_ids = EXCLUDED.material_ids,
          vocab_ids = EXCLUDED.vocab_ids,
          story_id = EXCLUDED.story_id,
          show_tone_quick_bar = EXCLUDED.show_tone_quick_bar,
          updated_at = now();

      WHEN 'delete_lesson' THEN
        DELETE FROM public.lessons WHERE user_id = v_uid AND id = (v_op->>'id');
        v_has_deletes := true;

      WHEN 'upsert_material' THEN
        INSERT INTO public.materials (
          user_id, id, title, phase_id, type, tags, favorite, notes, content,
          file_id, storage_path, file_name, file_size, file_mime, created_at, updated_at
        )
        VALUES (
          v_uid,
          v_payload->>'id',
          COALESCE(v_payload->>'title', 'Untitled Material'),
          COALESCE(v_payload->>'phase_id', 'phase-0'),
          COALESCE(v_payload->>'type', 'Note / Markdown'),
          COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_payload->'tags', '[]'::jsonb))), '{}'::text[]),
          COALESCE((v_payload->>'favorite')::boolean, false),
          COALESCE(v_payload->>'notes', ''),
          COALESCE(v_payload->>'content', ''),
          NULLIF(v_payload->>'file_id', ''),
          NULLIF(v_payload->>'storage_path', ''),
          NULLIF(v_payload->>'file_name', ''),
          NULLIF(v_payload->>'file_size', '')::bigint,
          NULLIF(v_payload->>'file_mime', ''),
          COALESCE(NULLIF(v_payload->>'created_at', '')::timestamptz, now()),
          now()
        )
        ON CONFLICT (user_id, id) DO UPDATE SET
          title = EXCLUDED.title,
          phase_id = EXCLUDED.phase_id,
          type = EXCLUDED.type,
          tags = EXCLUDED.tags,
          favorite = EXCLUDED.favorite,
          notes = EXCLUDED.notes,
          content = EXCLUDED.content,
          file_id = EXCLUDED.file_id,
          storage_path = EXCLUDED.storage_path,
          file_name = EXCLUDED.file_name,
          file_size = EXCLUDED.file_size,
          file_mime = EXCLUDED.file_mime,
          updated_at = now();

      WHEN 'delete_material' THEN
        DELETE FROM public.materials WHERE user_id = v_uid AND id = (v_op->>'id');
        v_has_deletes := true;

      WHEN 'upsert_vocab' THEN
        INSERT INTO public.vocab_items (
          user_id, id, hanzi, pinyin, tones, meaning, category, phase_id,
          example, example_en, mastery, next_review, updated_at
        )
        VALUES (
          v_uid,
          v_payload->>'id',
          COALESCE(v_payload->>'hanzi', ''),
          COALESCE(v_payload->>'pinyin', ''),
          COALESCE(v_payload->>'tones', ''),
          COALESCE(v_payload->>'meaning', ''),
          COALESCE(v_payload->>'category', 'Everyday'),
          COALESCE(v_payload->>'phase_id', 'phase-0'),
          COALESCE(v_payload->>'example', ''),
          COALESCE(v_payload->>'example_en', ''),
          LEAST(3, GREATEST(0, COALESCE((v_payload->>'mastery')::smallint, 0))),
          NULLIF(v_payload->>'next_review', '')::timestamptz,
          now()
        )
        ON CONFLICT (user_id, id) DO UPDATE SET
          hanzi = EXCLUDED.hanzi,
          pinyin = EXCLUDED.pinyin,
          tones = EXCLUDED.tones,
          meaning = EXCLUDED.meaning,
          category = EXCLUDED.category,
          phase_id = EXCLUDED.phase_id,
          example = EXCLUDED.example,
          example_en = EXCLUDED.example_en,
          mastery = EXCLUDED.mastery,
          next_review = EXCLUDED.next_review,
          updated_at = now();

      WHEN 'delete_vocab' THEN
        DELETE FROM public.vocab_items WHERE user_id = v_uid AND id = (v_op->>'id');
        v_has_deletes := true;

      WHEN 'upsert_study_log' THEN
        INSERT INTO public.study_logs (
          user_id, id, study_date, minutes, phase_id, note, created_at, updated_at
        )
        VALUES (
          v_uid,
          v_payload->>'id',
          (v_payload->>'study_date')::date,
          LEAST(1440, GREATEST(1, COALESCE((v_payload->>'minutes')::integer, 30))),
          COALESCE(v_payload->>'phase_id', 'phase-0'),
          COALESCE(v_payload->>'note', ''),
          COALESCE(NULLIF(v_payload->>'created_at', '')::timestamptz, now()),
          now()
        )
        ON CONFLICT (user_id, id) DO UPDATE SET
          study_date = EXCLUDED.study_date,
          minutes = EXCLUDED.minutes,
          phase_id = EXCLUDED.phase_id,
          note = EXCLUDED.note,
          updated_at = now();

      WHEN 'delete_study_log' THEN
        DELETE FROM public.study_logs WHERE user_id = v_uid AND id = (v_op->>'id');
        v_has_deletes := true;

      ELSE
        RAISE EXCEPTION 'Unknown mutation operation: %', COALESCE(v_type, '<null>') USING ERRCODE = '22023';
    END CASE;

    v_count := v_count + 1;
  END LOOP;

  IF v_has_deletes THEN
    DELETE FROM public.sync_tombstones
    WHERE user_id = v_uid
      AND deleted_at < now() - interval '30 days';
  END IF;

  RETURN jsonb_build_object(
    'applied', v_count,
    'server_time', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_workspace_snapshot(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_workspace_snapshot(timestamptz) TO authenticated;

REVOKE ALL ON FUNCTION public.apply_workspace_mutations(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_workspace_mutations(jsonb) TO authenticated;
