-- HanziPath per-word spaced repetition
-- Adds the review interval and ease factor used by the SM-2 style scheduler, and teaches
-- apply_workspace_mutations to persist them. Additive and backwards-compatible: both columns are
-- nullable, older clients keep working, and get_workspace_snapshot already returns whole rows.

ALTER TABLE public.vocab_items
  ADD COLUMN IF NOT EXISTS interval_days integer,
  ADD COLUMN IF NOT EXISTS ease real;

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
  v_id text;
  v_storage_path text;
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
          COALESCE((v_payload->>'curriculum_version')::integer, 4),
          now()
        )
        ON CONFLICT (user_id) DO UPDATE SET
          profile = CASE WHEN v_payload ? 'profile' THEN EXCLUDED.profile ELSE public.user_workspaces.profile END,
          phases = CASE WHEN v_payload ? 'phases' THEN EXCLUDED.phases ELSE public.user_workspaces.phases END,
          curriculum_version = CASE WHEN v_payload ? 'curriculum_version' THEN EXCLUDED.curriculum_version ELSE public.user_workspaces.curriculum_version END,
          updated_at = now();

      WHEN 'upsert_lesson' THEN
        v_id := NULLIF(btrim(COALESCE(v_payload->>'id', '')), '');
        IF v_id IS NULL THEN
          RAISE EXCEPTION 'upsert_lesson requires a non-empty id' USING ERRCODE = '22023';
        END IF;

        INSERT INTO public.lessons (
          user_id, id, phase_id, sort_order, title, duration_min, tags, status,
          completed_at, summary, guide, user_notes, material_ids, vocab_ids,
          story_id, show_tone_quick_bar, updated_at
        )
        VALUES (
          v_uid,
          v_id,
          COALESCE(NULLIF(btrim(v_payload->>'phase_id'), ''), 'phase-0'),
          COALESCE((v_payload->>'sort_order')::integer, 1),
          COALESCE(NULLIF(btrim(v_payload->>'title'), ''), 'Untitled Lesson'),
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
        v_id := NULLIF(btrim(COALESCE(v_op->>'id', '')), '');
        IF v_id IS NULL THEN
          RAISE EXCEPTION 'delete_lesson requires a non-empty id' USING ERRCODE = '22023';
        END IF;
        DELETE FROM public.lessons WHERE user_id = v_uid AND id = v_id;
        v_has_deletes := true;

      WHEN 'upsert_material' THEN
        v_id := NULLIF(btrim(COALESCE(v_payload->>'id', '')), '');
        IF v_id IS NULL THEN
          RAISE EXCEPTION 'upsert_material requires a non-empty id' USING ERRCODE = '22023';
        END IF;

        v_storage_path := NULLIF(btrim(COALESCE(v_payload->>'storage_path', '')), '');
        IF v_storage_path IS NOT NULL THEN
          IF left(v_storage_path, length(v_uid::text) + 1) <> (v_uid::text || '/')
            OR position('..' in v_storage_path) > 0
            OR position('\' in v_storage_path) > 0
            OR length(v_storage_path) > 500
          THEN
            RAISE EXCEPTION 'Invalid or unauthorized storage_path' USING ERRCODE = '42501';
          END IF;
        END IF;

        INSERT INTO public.materials (
          user_id, id, title, phase_id, type, tags, favorite, notes, content,
          file_id, storage_path, file_name, file_size, file_mime, created_at, updated_at
        )
        VALUES (
          v_uid,
          v_id,
          COALESCE(NULLIF(btrim(v_payload->>'title'), ''), 'Untitled Material'),
          COALESCE(NULLIF(btrim(v_payload->>'phase_id'), ''), 'phase-0'),
          COALESCE(NULLIF(btrim(v_payload->>'type'), ''), 'Note / Markdown'),
          COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_payload->'tags', '[]'::jsonb))), '{}'::text[]),
          COALESCE((v_payload->>'favorite')::boolean, false),
          COALESCE(v_payload->>'notes', ''),
          COALESCE(v_payload->>'content', ''),
          NULLIF(v_payload->>'file_id', ''),
          v_storage_path,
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
        v_id := NULLIF(btrim(COALESCE(v_op->>'id', '')), '');
        IF v_id IS NULL THEN
          RAISE EXCEPTION 'delete_material requires a non-empty id' USING ERRCODE = '22023';
        END IF;
        DELETE FROM public.materials WHERE user_id = v_uid AND id = v_id;
        v_has_deletes := true;

      WHEN 'upsert_vocab' THEN
        v_id := NULLIF(btrim(COALESCE(v_payload->>'id', '')), '');
        IF v_id IS NULL THEN
          RAISE EXCEPTION 'upsert_vocab requires a non-empty id' USING ERRCODE = '22023';
        END IF;

        INSERT INTO public.vocab_items (
          user_id, id, hanzi, pinyin, tones, meaning, category, phase_id,
          example, example_en, mastery, next_review, interval_days, ease, updated_at
        )
        VALUES (
          v_uid,
          v_id,
          COALESCE(v_payload->>'hanzi', ''),
          COALESCE(v_payload->>'pinyin', ''),
          COALESCE(v_payload->>'tones', ''),
          COALESCE(v_payload->>'meaning', ''),
          COALESCE(NULLIF(btrim(v_payload->>'category'), ''), 'Everyday'),
          COALESCE(NULLIF(btrim(v_payload->>'phase_id'), ''), 'phase-0'),
          COALESCE(v_payload->>'example', ''),
          COALESCE(v_payload->>'example_en', ''),
          LEAST(3, GREATEST(0, COALESCE((v_payload->>'mastery')::smallint, 0))),
          NULLIF(v_payload->>'next_review', '')::timestamptz,
          (v_payload->>'interval_days')::integer,
          (v_payload->>'ease')::real,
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
          interval_days = EXCLUDED.interval_days,
          ease = EXCLUDED.ease,
          updated_at = now();

      WHEN 'delete_vocab' THEN
        v_id := NULLIF(btrim(COALESCE(v_op->>'id', '')), '');
        IF v_id IS NULL THEN
          RAISE EXCEPTION 'delete_vocab requires a non-empty id' USING ERRCODE = '22023';
        END IF;
        DELETE FROM public.vocab_items WHERE user_id = v_uid AND id = v_id;
        v_has_deletes := true;

      WHEN 'upsert_study_log' THEN
        v_id := NULLIF(btrim(COALESCE(v_payload->>'id', '')), '');
        IF v_id IS NULL THEN
          RAISE EXCEPTION 'upsert_study_log requires a non-empty id' USING ERRCODE = '22023';
        END IF;

        INSERT INTO public.study_logs (
          user_id, id, study_date, minutes, phase_id, note, created_at, updated_at
        )
        VALUES (
          v_uid,
          v_id,
          (v_payload->>'study_date')::date,
          LEAST(1440, GREATEST(1, COALESCE((v_payload->>'minutes')::integer, 30))),
          COALESCE(NULLIF(btrim(v_payload->>'phase_id'), ''), 'phase-0'),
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
        v_id := NULLIF(btrim(COALESCE(v_op->>'id', '')), '');
        IF v_id IS NULL THEN
          RAISE EXCEPTION 'delete_study_log requires a non-empty id' USING ERRCODE = '22023';
        END IF;
        DELETE FROM public.study_logs WHERE user_id = v_uid AND id = v_id;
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

REVOKE ALL ON FUNCTION public.apply_workspace_mutations(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_workspace_mutations(jsonb) TO authenticated;
