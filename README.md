# HanziPath · 汉语之路

100% self-contained **Simplified Mandarin (Zero → Expert)** learning platform with built-in interactive study tools and **Supabase Realtime** cloud sync + private file storage.

Tailored for: **Simplified Chinese (`简体字`) · 30 min/day · Everyday Conversation & Travel → Business, Tech & Work**.

## Built-In Learning Platform (Zero External Resources Required)

- **Today & 30-Min Focus Timer**: Segmented daily timer aligned with your active phase, 12-week consistency heatmap, streak counter, and weekday action plan.
- **Lessons & HSK 3.0 Roadmap**: Phases 0–6 with exit milestones, interactive checkboxes, auto-saving Markdown notes, inline 5-tone & vocabulary audio cards, and 1-click launchers into every built-in study tool.
- **Stories & Grammar**:
  - **9 Original Graded Stories & Dialogues (Phase 0 → Phase 6)**: Shanghai coffee shop, ordering lunch & WeChat Pay, Didi & hotel check-in, busy Monday at work, Beijing high-speed rail trip, Feishu pre-launch product sync, AI product landing essay, Spoken vs. Formal Executive Memo, and Classical Roots in modern speeches — with per-line `zh-CN` audio, Pinyin/English toggles, 1-click vocab saving, and comprehension quizzes.
  - **12-Unit Grammar Handbook (A1–C2)** with formulas, common mistake warnings, and audio examples.
- **Practice Studio**:
  - **Interactive Pinyin Sound Chart** with mouth/tongue guides for `j/q/x`, `zh/ch/sh/r`, `z/c/s`, and `ü`.
  - **Blind Ear & Tone Trainer** (Single 4 Tones, 20 Tone Pairs, and Pinyin Sound Traps) + clickable **20 Tone-Pair Matrix**.
  - **Character & Radical Anatomy Explorer** (18 semantic radicals + 18 phono-semantic character breakdowns).
  - **Vocabulary Bank & Flashcards SRS** (40+ starter words, Pinyin toggle, `Space`/`1`/`2`/`3` hotkeys, CSV export).
  - **Typing Drills & In-Browser Voice Shadowing Recorder** (compare your recorded voice against native audio).
- **Internal Materials Vault**: 11 built-in Study Handbooks + your own Markdown notes and uploaded files (PDFs, MP3/M4A audio, images, CSVs) saved locally in IndexedDB and synced privately via **Supabase Storage**.

## Supabase Realtime Cloud Sync

Backed by Supabase Postgres (`mandarin-mastery`), protected by **Row Level Security (RLS)** on every table (`user_workspaces`, `lessons`, `materials`, `vocab_items`, `study_logs`) and a private `learning-materials` Storage bucket (`25 MB`/file). Sign in with Email & Password in the sidebar to sync progress and uploaded files in real time across devices.

## Local / Codespaces Preview

```bash
npm start
# Serves at http://127.0.0.1:4173
```
