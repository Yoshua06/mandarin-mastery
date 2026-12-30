# HanziPath · 汉语之路

Personal **Simplified Mandarin (Zero → Expert)** lesson tracker, 30-minute daily focus studio, vocabulary & tone lab, and local/GitHub-synced learning materials vault.

Tailored for: **Simplified Chinese (`简体字`) · 30 min/day · Everyday Conversation & Travel → Business, Tech & Work**.

## Features

- **Today & 30-Min Focus Timer**: Segmented daily study timer matched to your active phase, 12-week consistency heatmap, streak counter, and weekday action plan.
- **Lessons & Zero-to-Expert Roadmap**: All 7 phases (Phase 0 → Phase 6, aligned with **HSK 3.0 Levels 1–9** and CEFR A1–C2), interactive exit checklists, lesson guides, auto-saving Markdown notes, linked materials, and custom lesson creation.
- **Learning Materials Vault**: Drag-and-drop real files (PDFs, MP3/M4A audio, images, Markdown, CSVs) directly into browser **IndexedDB** with in-app previews, plus curated Simplified + Travel/Tech/Work resources and Markdown cheat sheets.
- **Vocab & Tone Lab**: 30 pre-loaded everyday/travel/tech/work words with Web Speech (`zh-CN`) normal & slow audio, Pinyin hide/show toggle, interactive Flashcards with hotkeys (`Space`, `1/2/3`), Anki CSV export, and a clickable **20 Tone-Pair Matrix**.
- **Built-in GitHub Repository Sync**: Push/pull your progress (`data/progress.json`) and uploaded material files (`data/materials/`) to **any public or private GitHub repository** from any device.

## Running Locally or in GitHub Codespaces

```bash
npm start
# Opens at http://127.0.0.1:4173
```

In **GitHub Codespaces**, open the repo and port `4173` automatically starts and opens the preview.

## Setting Up Private GitHub Cloud Sync

Because GitHub Pages hosts the app publicly, we recommend storing your personal study logs and uploaded files in a **separate private repository**:

1. Create a new **Private** GitHub repository (e.g. `mandarin-mastery-data`) initialized with a README.
2. Go to **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
   - **Repository access**: Only select repositories → pick `mandarin-mastery-data`.
   - **Permissions**: Repository permissions → **Contents: Read and write**.
3. Open **GitHub Sync** in the HanziPath sidebar, enter your GitHub username, `mandarin-mastery-data`, and your token, then click **Test Connection** and **Push ↑**.

Your token is saved **only inside your browser's `localStorage`** and is never uploaded to GitHub or included in JSON backups.
