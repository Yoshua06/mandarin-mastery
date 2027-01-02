# HanziPath · 汉语之路

Production-grade, 100% self-contained **Simplified Mandarin (Zero → Expert)** learning platform built with **SvelteKit 3**, **Svelte 5 (Runes)**, **TypeScript**, **Bun**, and **Supabase Postgres RPC + Realtime + Private Storage**.

Tailored for: **Simplified Chinese (`简体字`) · 30 min/day · Everyday Conversation & Travel → Business, Tech & Work**.

---

## Architecture & Why SvelteKit 3 + Bun

- **Framework — SvelteKit 3 + Svelte 5 (Runes)**: Zero virtual-DOM runtime with compiled fine-grained reactivity (`$state`, `$derived`, `$effect`), ideal for high-frequency interactive learning tools (wall-clock timer ticks, synced TTS story playback, live vocab/grammar/character filtering, flashcard hotkeys, voice shadowing) with minimal client JavaScript.
- **Runtime — Bun**: Fast installs (`bun install`), native test runner (`bun test`), Vite 8 bundling with Brotli/Gzip precompression (`@sveltejs/adapter-node` running natively on Bun via `bun ./build/index.js` — compatible across Bun 1.2+ and Bun 1.4+).
- **Offline-First + High-Efficiency Database & API Sync**:
  - **Single-Roundtrip Bootstrap & Delta Sync (`GET /api/workspace?since=...`)**: Backed by the `SECURITY INVOKER` Postgres RPC `get_workspace_snapshot(p_since)` — replaces 5 separate full-table queries with **1 SQL round-trip** on initial load (and SSR preloading in `+layout.server.ts`), and returns only changed rows + delete tombstones on subsequent syncs.
  - **Atomic Coalesced Mutation Batching (`POST /api/workspace/mutations`)**: Local mutations apply optimistically in `<2ms` to Svelte 5 state + IndexedDB, coalesce duplicate rapid edits to the same entity in a persisted offline outbox, validate via **Zod**, and flush in **1 atomic Postgres transaction** (`apply_workspace_mutations`) instead of rewriting all tables on every click.
  - **Zero-Refetch Realtime**: Supabase `postgres_changes` events (`REPLICA IDENTITY FULL`) patch rows directly into reactive client state + IndexedDB without triggering HTTP refetches.
  - **Optimized Postgres Indexes & RLS**: Composite & partial B-tree indexes (`(user_id, updated_at DESC)`, `(user_id, next_review NULLS FIRST) WHERE mastery < 3`, `(user_id, favorite DESC, created_at DESC)`), automatic `updated_at` and tombstone triggers, strict RLS on every table, and cookie-synchronized `@supabase/ssr` auth verified with `getClaims()`.
  - **Private Storage Streaming**: Short-lived signed URLs (`GET /api/storage/signed-url`) for large PDF/audio files alongside local IndexedDB caching.

---

## Built-In Learning Platform

- **Today & 30-Min Focus Timer (`/`)**: Wall-clock accurate segmented daily timer (stays live in the sidebar/mobile bar), 12-week consistency heatmap, streak counter, and weekday action plan.
- **Lessons & HSK 3.0 Roadmap (`/lessons`)**: Phases 0–6 with exit milestones, interactive Markdown checklists, auto-saving lesson notes, 5-tone & vocabulary audio cards, and 1-click studio launchers.
- **Stories & Grammar (`/stories`)**: 9 original graded stories & dialogues (Phase 0 → Phase 6) with synced line-by-line `zh-CN` audio, Pinyin/English toggles, 1-click vocab saving, and comprehension quizzes, plus a 13-unit Grammar Handbook (A1–C2).
- **Offline**: a service worker caches the app shell, so every page works without a connection and edits sync when it returns. Signed-in HTML and API responses are never cached.
- **Practice Studio (`/practice`)**: Interactive Pinyin Sound Chart, Blind Ear & Tone Trainer + 20 Tone-Pair Matrix (`R`/`1–4`/`Enter` hotkeys), Character & Radical Anatomy Explorer, Vocab Bank with Anki CSV export, Flashcards with a daily review queue (due words + 10 new a day, growing intervals, `Space`/`1`–`4` hotkeys), Typing Drills & In-Browser Voice Shadowing Studio.
- **Internal Materials Vault (`/vault`)**: 11 built-in Study Handbooks + personal Markdown notes and drag-and-drop uploaded files (PDFs, audio, images, Markdown/CSV) stored in IndexedDB and synced privately via Supabase Storage (`≤ 25 MB`).
- **30-Min Weekly Playbook (`/schedule`)**: Structured 7-day study splits across Stages A–D.

---

## Getting Started (Bun)

```bash
# 1. Copy environment variables
cp .env.example .env

# 2. Install dependencies
bun install

# 3. Run development server (http://localhost:4173)
bun run dev
```

### Quality Checks & Production Server

```bash
bun run check   # SvelteKit sync + svelte-check strict TypeScript validation
bun test        # Unit tests (sync outbox, guest/cloud merge, curriculum migration, SRS, content integrity, Markdown XSS, Zod schemas)
bun run build   # Precompressed production build (Brotli + Gzip)
bun run start   # Launch production server natively on Bun (bun ./build/index.js)
```

### Docker Production Deployment

```bash
docker build \
  --build-arg PUBLIC_SUPABASE_URL="https://qdwxnoxwrszmeqoddfrt.supabase.co" \
  --build-arg PUBLIC_SUPABASE_PUBLISHABLE_KEY="your-publishable-key" \
  -t hanzipath:latest .

docker run -p 4173:4173 -e ORIGIN="https://your-domain.com" hanzipath:latest
```

### Database Migrations

Reproducible SQL migrations live in [`supabase/migrations/`](./supabase/migrations/). Apply `20270102_add_vocab_srs_fields.sql` to sync flashcard intervals between devices; the app still runs without it, but each device then estimates intervals from the next review date. Production hardening tip: enable **Leaked Password Protection** in Supabase Auth settings (`Authentication → Providers / Password Security`).
