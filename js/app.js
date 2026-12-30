import {
  CURRICULUM_VERSION,
  INITIAL_LESSONS,
  createInitialState,
  TONE_PAIR_MATRIX,
  WEEKLY_SCHEDULES,
} from './seed-data.js';
import {
  loadAppState,
  saveAppState,
  saveFileRecord,
  getFileRecord,
  deleteFileRecord,
  listAllFileRecords,
  clearAllStorage,
  formatBytes,
} from './db.js';
import {
  loadSyncConfig,
  saveSyncConfig,
  isSyncConfigured,
  testGitHubConnection,
  pushStateToGitHub,
  pullStateFromGitHub,
} from './github-sync.js';
import { speakMandarin, isSpeechSupported } from './speech.js';
import { escapeHtml, renderMarkdown, toggleMarkdownCheckbox } from './markdown.js';

// App runtime state
let state = null;
let currentView = 'dashboard';
let selectedPhaseFilter = 'phase-0';
let lessonSearch = '';
let lessonStatusFilter = 'all';
let lessonTagFilter = 'all';

let vaultSearch = '';
let vaultPhaseFilter = 'all';
let vaultTypeFilter = 'all';
let vaultTagFilter = 'all';
let vaultFavoritesOnly = false;

let vocabSubtab = 'bank'; // 'bank' | 'flashcards' | 'tones'
let vocabSearch = '';
let vocabCategoryFilter = 'all';
let vocabShowPinyin = true;
let toneSlowMode = false;

// Flashcard session state
let fcDeckFilter = 'all';
let fcIndex = 0;
let fcFlipped = false;
let fcShowFrontPinyin = false;

// Schedule view selected stage
let scheduleStageId = 'stage-a';

// Study timer state
let timerState = {
  segmentIndex: -1, // -1 = full 30m session, 0..2 = active phase split
  totalSeconds: 30 * 60,
  remainingSeconds: 30 * 60,
  running: false,
  intervalId: null,
  elapsedSecondsThisRun: 0,
};

// Active drawer/modal tracking
let activeDrawerLessonId = null;
let activePreviewObjectUrl = null;
let autoSyncTimer = null;
let isSyncing = false;

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// ---------- Utilities ----------

function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + i * 0.16 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.16 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.6);
    });
  } catch {
    // ignore audio block
  }
}

function showToast(message, type = 'default') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

async function persist({ triggerAutoSync = true } = {}) {
  await saveAppState(state);
  updateSidebarCounters();
  if (triggerAutoSync) {
    scheduleAutoSync();
  }
}

function scheduleAutoSync() {
  const cfg = loadSyncConfig();
  if (!cfg.autoSync || !isSyncConfigured(cfg)) return;
  if (autoSyncTimer) clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(() => {
    runGitHubPush({ silent: true });
  }, 4500);
}

function getActivePhase() {
  return state.phases.find((p) => p.id === state.profile.activePhaseId) || state.phases[0];
}

function getPhaseById(id) {
  return state.phases.find((p) => p.id === id);
}

function stageIdForPhase(phaseId) {
  if (phaseId === 'phase-0') return 'stage-a';
  if (phaseId === 'phase-1' || phaseId === 'phase-2') return 'stage-b';
  if (phaseId === 'phase-3') return 'stage-c';
  return 'stage-d';
}

function calculateStreak(logs) {
  const dates = new Set(logs.filter((l) => (l.minutes || 0) > 0).map((l) => l.date));
  if (dates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  const todayStr = todayIso();
  if (!dates.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    const key = `${y}-${m}-${d}`;
    if (dates.has(key)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function getMinutesForDate(dateStr) {
  return state.studyLogs
    .filter((l) => l.date === dateStr)
    .reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);
}

function getTotalStudyMinutes() {
  return state.studyLogs.reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);
}

function tagBadgeClass(tag) {
  if (tag === 'Business/Tech' || tag === 'Work') return 'badge-indigo';
  if (tag === 'Travel') return 'badge-gold';
  if (tag === 'Phonetics') return 'badge-vermilion';
  return 'badge-jade';
}

// ---------- Theme & Sidebar Chrome ----------

function applyTheme(theme) {
  const mode = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', mode);
  const label = document.getElementById('theme-toggle-label');
  if (label) label.textContent = mode === 'dark' ? 'Light' : 'Dark';
}

function updateSidebarCounters() {
  const done = state.lessons.filter((l) => l.status === 'completed').length;
  const total = state.lessons.length;
  const lEl = document.getElementById('nav-lessons-count');
  const vEl = document.getElementById('nav-vault-count');
  const wEl = document.getElementById('nav-vocab-count');
  const metaEl = document.getElementById('brand-meta');

  if (lEl) lEl.textContent = `${done}/${total}`;
  if (vEl) vEl.textContent = String(state.materials.length);
  if (wEl) wEl.textContent = String(state.vocab.length);
  if (metaEl) metaEl.textContent = `${state.profile.script} · ${state.profile.dailyGoalMin}m/day`;
}

function updateSyncIndicators() {
  const cfg = loadSyncConfig();
  const configured = isSyncConfigured(cfg);
  const dots = [document.getElementById('sidebar-sync-dot'), document.getElementById('mobile-sync-dot')];
  dots.forEach((dot) => {
    if (!dot) return;
    dot.className = 'sync-dot';
    if (isSyncing) dot.classList.add('syncing');
    else if (configured) dot.classList.add('connected');
  });

  const titleEl = document.getElementById('sidebar-sync-title');
  const subEl = document.getElementById('sidebar-sync-sub');
  if (titleEl && subEl) {
    if (isSyncing) {
      titleEl.textContent = 'Syncing GitHub...';
      subEl.textContent = `${cfg.owner}/${cfg.repo}`;
    } else if (configured) {
      titleEl.textContent = 'GitHub Connected';
      const last = cfg.lastSyncAt
        ? `Last ${cfg.lastSyncDirection || 'sync'}: ${new Date(cfg.lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        : `${cfg.owner}/${cfg.repo}`;
      subEl.textContent = last;
    } else {
      titleEl.textContent = 'GitHub Sync';
      subEl.textContent = 'Local IndexedDB · Connect repo';
    }
  }
}

// ---------- Timer Engine ----------

function resetTimerToSegment(segIdx) {
  stopTimerInterval();
  const phase = getActivePhase();
  timerState.segmentIndex = segIdx;
  const mins =
    segIdx === -1
      ? state.profile.dailyGoalMin || 30
      : (phase.timerSplits[segIdx]?.minutes || 10);
  timerState.totalSeconds = mins * 60;
  timerState.remainingSeconds = mins * 60;
  timerState.elapsedSecondsThisRun = 0;
  if (currentView === 'dashboard') updateTimerDom();
}

function stopTimerInterval() {
  timerState.running = false;
  if (timerState.intervalId) {
    clearInterval(timerState.intervalId);
    timerState.intervalId = null;
  }
}

function toggleTimer() {
  if (timerState.running) {
    stopTimerInterval();
  } else {
    if (timerState.remainingSeconds <= 0) {
      timerState.remainingSeconds = timerState.totalSeconds;
    }
    timerState.running = true;
    timerState.intervalId = setInterval(() => {
      timerState.remainingSeconds -= 1;
      timerState.elapsedSecondsThisRun += 1;
      if (timerState.remainingSeconds <= 0) {
        timerState.remainingSeconds = 0;
        stopTimerInterval();
        playGentleChime();
        showToast('Study block complete! Great work — log your minutes.', 'success');
      }
      if (currentView === 'dashboard') updateTimerDom();
    }, 1000);
  }
  if (currentView === 'dashboard') updateTimerDom();
}

function updateTimerDom() {
  const clockEl = document.getElementById('timer-clock');
  const toggleEl = document.getElementById('timer-toggle-btn');
  const barEl = document.getElementById('timer-progress-bar');
  const labelEl = document.getElementById('timer-phase-label');
  if (!clockEl) return;

  clockEl.textContent = formatClock(timerState.remainingSeconds);
  if (toggleEl) toggleEl.textContent = timerState.running ? 'Pause' : (timerState.elapsedSecondsThisRun > 0 ? 'Resume' : 'Start Timer');
  if (barEl) {
    const pct = timerState.totalSeconds > 0
      ? ((timerState.totalSeconds - timerState.remainingSeconds) / timerState.totalSeconds) * 100
      : 0;
    barEl.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }
  if (labelEl) {
    const phase = getActivePhase();
    labelEl.textContent =
      timerState.segmentIndex === -1
        ? `Full ${state.profile.dailyGoalMin}-minute daily session (${phase.code})`
        : `Segment ${timerState.segmentIndex + 1}: ${phase.timerSplits[timerState.segmentIndex]?.label || ''}`;
  }

  document.querySelectorAll('.segment-pill').forEach((btn) => {
    const idx = Number(btn.dataset.seg);
    btn.classList.toggle('active', idx === timerState.segmentIndex);
  });
}

// ---------- Navigation & Main Render ----------

function navigate(view) {
  currentView = view;
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  closeMobileSidebar();
  renderCurrentView();
}

function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.remove('open');
}

function renderCurrentView() {
  const main = document.getElementById('main-content');
  if (!main) return;
  if (currentView === 'dashboard') renderDashboard(main);
  else if (currentView === 'lessons') renderLessonsView(main);
  else if (currentView === 'vault') renderVaultView(main);
  else if (currentView === 'vocab') renderVocabView(main);
  else if (currentView === 'schedule') renderScheduleView(main);
}

// ---------- View 1: Dashboard ----------

function renderDashboard(root) {
  const activePhase = getActivePhase();
  const todayStr = todayIso();
  const todayMins = getMinutesForDate(todayStr);
  const goalMins = state.profile.dailyGoalMin || 30;
  const totalMins = getTotalStudyMinutes();
  const streak = calculateStreak(state.studyLogs);
  const completedLessons = state.lessons.filter((l) => l.status === 'completed').length;
  const masteredVocab = state.vocab.filter((v) => v.mastery >= 2).length;

  // Next recommended lesson
  const nextLesson =
    state.lessons.find((l) => l.phaseId === activePhase.id && l.status === 'in_progress') ||
    state.lessons.find((l) => l.phaseId === activePhase.id && l.status === 'not_started') ||
    state.lessons.find((l) => l.status !== 'completed') ||
    state.lessons[0];

  // Today's weekday plan from weekly schedule
  const stage = WEEKLY_SCHEDULES[stageIdForPhase(activePhase.id)] || WEEKLY_SCHEDULES['stage-a'];
  const weekdayName = DAY_NAMES[new Date().getDay()];
  const todayPlan = stage.days.find((d) => d.day === weekdayName) || stage.days[0];

  // Build 12-week (84-day) heatmap
  const heatmapCols = [];
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 83);
  for (let w = 0; w < 12; w++) {
    const cells = [];
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(start);
      cellDate.setDate(start.getDate() + w * 7 + d);
      const iso = `${cellDate.getFullYear()}-${String(cellDate.getMonth() + 1).padStart(2, '0')}-${String(cellDate.getDate()).padStart(2, '0')}`;
      const mins = getMinutesForDate(iso);
      let lvl = '';
      if (mins >= goalMins) lvl = 'lvl-3';
      else if (mins >= Math.round(goalMins * 0.5)) lvl = 'lvl-2';
      else if (mins > 0) lvl = 'lvl-1';
      const isToday = iso === todayStr ? 'today' : '';
      cells.push(`<div class="heatmap-cell ${lvl} ${isToday}" title="${iso}: ${mins} min"></div>`);
    }
    heatmapCols.push(`<div class="heatmap-col">${cells.join('')}</div>`);
  }

  const recentLogs = [...state.studyLogs].sort((a, b) => (b.createdAt || b.date).localeCompare(a.createdAt || a.date)).slice(0, 6);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Today's Mandarin Studio</h1>
        <p class="page-subtitle">
          Active Focus: <strong>${escapeHtml(activePhase.code)} — ${escapeHtml(activePhase.title)}</strong> (${escapeHtml(activePhase.hsk)} · ${escapeHtml(activePhase.cefr)})
        </p>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" id="dash-log-btn">+ Log Study Session</button>
        <button class="btn" id="dash-sync-btn">GitHub Sync</button>
      </div>
    </div>

    <section class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Study Streak</div>
        <div class="stat-value">${streak} <span style="font-size:15px;font-weight:600;color:var(--ink-muted)">days</span></div>
        <div class="stat-sub">Today: <strong>${todayMins} / ${goalMins} min</strong></div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total Logged Time</div>
        <div class="stat-value">${(totalMins / 60).toFixed(1)} <span style="font-size:15px;font-weight:600;color:var(--ink-muted)">hrs</span></div>
        <div class="stat-sub">${totalMins} min across ${state.studyLogs.length} sessions</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Lessons Completed</div>
        <div class="stat-value">${completedLessons} <span style="font-size:15px;font-weight:600;color:var(--ink-muted)">/ ${state.lessons.length}</span></div>
        <div class="stat-sub">${escapeHtml(activePhase.code)} · ${escapeHtml(activePhase.timeline30m)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Vocabulary Bank</div>
        <div class="stat-value">${state.vocab.length} <span style="font-size:15px;font-weight:600;color:var(--ink-muted)">words</span></div>
        <div class="stat-sub">${masteredVocab} mastered · Target ${activePhase.targetWords}</div>
      </div>
    </section>

    <section class="dashboard-grid">
      <div class="card timer-card">
        <div>
          <h2 class="card-title">30-Minute Focus Timer</h2>
          <p class="card-desc">Run the full daily session or step through ${escapeHtml(activePhase.code)}'s recommended split.</p>
        </div>

        <div class="timer-segment-pills">
          <button class="segment-pill ${timerState.segmentIndex === -1 ? 'active' : ''}" data-seg="-1">Full ${goalMins}m</button>
          ${activePhase.timerSplits
            .map(
              (seg, i) =>
                `<button class="segment-pill ${timerState.segmentIndex === i ? 'active' : ''}" data-seg="${i}">${seg.minutes}m · ${escapeHtml(seg.label)}</button>`
            )
            .join('')}
        </div>

        <div class="timer-display-wrap">
          <div>
            <div class="timer-clock" id="timer-clock">${formatClock(timerState.remainingSeconds)}</div>
            <div class="timer-phase-label" id="timer-phase-label"></div>
          </div>
          <div class="timer-controls">
            <button class="btn btn-primary" id="timer-toggle-btn">${timerState.running ? 'Pause' : 'Start Timer'}</button>
            <button class="btn" id="timer-reset-btn">Reset</button>
            <button class="btn btn-jade" id="timer-log-now-btn">Log Minutes</button>
          </div>
        </div>

        <div class="progress-track">
          <div class="progress-fill" id="timer-progress-bar" style="width:0%"></div>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <h2 class="card-title">${escapeHtml(weekdayName)}'s 30-Min Plan</h2>
            <p class="card-desc">${escapeHtml(stage.label)}</p>
          </div>
          <button class="btn btn-sm btn-ghost" id="dash-view-schedule-btn">Full Week →</button>
        </div>

        <ul class="plan-block-list">
          ${todayPlan.blocks
            .map(
              (blk, idx) => `
              <li class="plan-block-item">
                <span class="plan-step-num">${idx + 1}</span>
                <span>${escapeHtml(blk)}</span>
              </li>`
            )
            .join('')}
        </ul>

        ${
          nextLesson
            ? `
          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1;">
              <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;color:var(--accent);letter-spacing:0.04em;">Next Up Lesson</div>
              <div style="font-weight:650;font-size:14px;margin-top:2px;">${escapeHtml(nextLesson.title)}</div>
            </div>
            <button class="btn btn-sm btn-primary" id="dash-open-next-lesson" data-lesson-id="${nextLesson.id}">Open Lesson →</button>
          </div>`
            : ''
        }
      </div>
    </section>

    <section class="dashboard-grid">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <h2 class="card-title">12-Week Consistency Heatmap</h2>
            <p class="card-desc">Every 30-minute session compounds into fluency.</p>
          </div>
          <span class="badge badge-jade">${todayMins >= goalMins ? 'Goal Hit Today ✓' : `${Math.max(0, goalMins - todayMins)}m left today`}</span>
        </div>
        <div class="heatmap-grid">${heatmapCols.join('')}</div>
        <div class="heatmap-legend">
          <span>12 weeks ago</span>
          <span>Darker jade = ≥ ${goalMins} min/day · Today outlined in red</span>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <h2 class="card-title">Recent Study Logs</h2>
            <p class="card-desc">Track active sessions &amp; passive commute audio.</p>
          </div>
          <button class="btn btn-sm" id="dash-quick-30-btn">+ Quick 30m</button>
        </div>

        ${
          recentLogs.length === 0
            ? `<div class="empty-state" style="margin-top:12px;padding:24px;">No sessions logged yet. Start the timer above or click <strong>+ Quick 30m</strong> after Day 1!</div>`
            : `<div class="log-list">
                ${recentLogs
                  .map((log) => {
                    const ph = getPhaseById(log.phaseId);
                    return `
                      <div class="log-row">
                        <div style="min-width:0;">
                          <div style="font-weight:600;">${escapeHtml(log.note || 'Mandarin study session')}</div>
                          <div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(log.date)} · ${escapeHtml(ph?.code || 'General')}</div>
                        </div>
                        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                          <span class="badge badge-jade">${log.minutes}m</span>
                          <button class="icon-btn delete-log-btn" data-log-id="${log.id}" title="Delete log">✕</button>
                        </div>
                      </div>`;
                  })
                  .join('')}
              </div>`
        }
      </div>
    </section>
  `;

  updateTimerDom();

  document.getElementById('dash-log-btn')?.addEventListener('click', () => openLogSessionModal());
  document.getElementById('dash-sync-btn')?.addEventListener('click', () => openGitHubSyncModal());
  document.getElementById('dash-view-schedule-btn')?.addEventListener('click', () => navigate('schedule'));
  document.getElementById('dash-open-next-lesson')?.addEventListener('click', (e) => {
    openLessonDrawer(e.currentTarget.dataset.lessonId);
  });

  document.querySelectorAll('.segment-pill').forEach((btn) => {
    btn.addEventListener('click', () => resetTimerToSegment(Number(btn.dataset.seg)));
  });

  document.getElementById('timer-toggle-btn')?.addEventListener('click', toggleTimer);
  document.getElementById('timer-reset-btn')?.addEventListener('click', () => resetTimerToSegment(timerState.segmentIndex));
  document.getElementById('timer-log-now-btn')?.addEventListener('click', () => {
    const elapsedMins = Math.max(1, Math.round(timerState.elapsedSecondsThisRun / 60));
    const suggested = timerState.elapsedSecondsThisRun >= 60 ? elapsedMins : Math.round(timerState.totalSeconds / 60);
    openLogSessionModal(suggested);
  });

  document.getElementById('dash-quick-30-btn')?.addEventListener('click', async () => {
    state.studyLogs.push({
      id: uid('log'),
      date: todayIso(),
      minutes: state.profile.dailyGoalMin || 30,
      phaseId: state.profile.activePhaseId,
      note: `${getActivePhase().code} daily 30-min session`,
      createdAt: new Date().toISOString(),
    });
    await persist();
    showToast(`Logged ${state.profile.dailyGoalMin || 30} minutes for today!`, 'success');
    renderDashboard(root);
  });

  root.querySelectorAll('.delete-log-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.studyLogs = state.studyLogs.filter((l) => l.id !== btn.dataset.logId);
      await persist();
      renderDashboard(root);
    });
  });
}

// ---------- View 2: Lessons & Roadmap ----------

function renderLessonsView(root) {
  const phaseObj = selectedPhaseFilter === 'all' ? null : getPhaseById(selectedPhaseFilter);

  const filteredLessons = state.lessons
    .filter((l) => (selectedPhaseFilter === 'all' ? true : l.phaseId === selectedPhaseFilter))
    .filter((l) => (lessonStatusFilter === 'all' ? true : l.status === lessonStatusFilter))
    .filter((l) => (lessonTagFilter === 'all' ? true : (l.tags || []).includes(lessonTagFilter)))
    .filter((l) => {
      if (!lessonSearch.trim()) return true;
      const q = lessonSearch.toLowerCase();
      return (
        l.title.toLowerCase().includes(q) ||
        (l.summary || '').toLowerCase().includes(q) ||
        (l.userNotes || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const pa = getPhaseById(a.phaseId)?.index ?? 99;
      const pb = getPhaseById(b.phaseId)?.index ?? 99;
      if (pa !== pb) return pa - pb;
      return (a.order || 0) - (b.order || 0);
    });

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Lessons &amp; Zero-to-Expert Roadmap</h1>
        <p class="page-subtitle">Aligned with HSK 3.0 (Levels 1–9) · Click any lesson to study the guide, take notes, and attach materials.</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" id="add-lesson-btn">+ Add Custom Lesson</button>
      </div>
    </div>

    <div class="phase-tabs">
      <button class="phase-tab ${selectedPhaseFilter === 'all' ? 'active' : ''}" data-phase="all">
        <span class="phase-tab-code">All Phases</span>
        <span class="phase-tab-meta">${state.lessons.filter((l) => l.status === 'completed').length}/${state.lessons.length} done</span>
      </button>
      ${state.phases
        .map((p) => {
          const pLessons = state.lessons.filter((l) => l.phaseId === p.id);
          const pDone = pLessons.filter((l) => l.status === 'completed').length;
          return `
            <button class="phase-tab ${selectedPhaseFilter === p.id ? 'active' : ''}" data-phase="${p.id}">
              <span class="phase-tab-code">${escapeHtml(p.code)} ${state.profile.activePhaseId === p.id ? '●' : ''}</span>
              <span class="phase-tab-meta">${escapeHtml(p.hsk)} · ${pDone}/${pLessons.length}</span>
            </button>`;
        })
        .join('')}
    </div>

    ${
      phaseObj
        ? `
      <section class="phase-banner">
        <div>
          <div class="phase-banner-hanzi">${escapeHtml(phaseObj.code)} · ${escapeHtml(phaseObj.hanzi)}</div>
          <h2>${escapeHtml(phaseObj.title)}</h2>
          <p class="card-desc" style="font-size:13.5px;">${escapeHtml(phaseObj.description)}</p>
          <div class="phase-specs">
            <span class="badge badge-vermilion">${escapeHtml(phaseObj.hsk)} · ${escapeHtml(phaseObj.cefr)}</span>
            <span class="badge badge-jade">${phaseObj.targetWords.toLocaleString()} words · ${phaseObj.targetChars.toLocaleString()} chars</span>
            <span class="badge">${escapeHtml(phaseObj.timeline30m)} at 30m/day</span>
            ${
              state.profile.activePhaseId !== phaseObj.id
                ? `<button class="btn btn-xs btn-primary" id="set-active-phase-btn">Set as Active Phase</button>`
                : `<span class="badge badge-gold">Active Phase</span>`
            }
          </div>
        </div>
        <div class="checklist-box">
          <div style="font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--ink-secondary);">
            ${escapeHtml(phaseObj.code)} Exit Milestones (${phaseObj.exitChecklist.filter((c) => c.done).length}/${phaseObj.exitChecklist.length})
          </div>
          ${phaseObj.exitChecklist
            .map(
              (c) => `
            <label class="checklist-item ${c.done ? 'done' : ''}">
              <input type="checkbox" class="phase-check-input" data-phase-id="${phaseObj.id}" data-check-id="${c.id}" ${c.done ? 'checked' : ''} />
              <span>${escapeHtml(c.text)}</span>
            </label>`
            )
            .join('')}
        </div>
      </section>`
        : ''
    }

    <div class="filter-bar">
      <input type="search" class="input search-input" id="lesson-search" placeholder="Search lessons or your notes..." value="${escapeHtml(lessonSearch)}" />
      <select class="select" id="lesson-status-filter">
        <option value="all" ${lessonStatusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
        <option value="not_started" ${lessonStatusFilter === 'not_started' ? 'selected' : ''}>Not Started</option>
        <option value="in_progress" ${lessonStatusFilter === 'in_progress' ? 'selected' : ''}>In Progress</option>
        <option value="completed" ${lessonStatusFilter === 'completed' ? 'selected' : ''}>Completed</option>
      </select>
      <select class="select" id="lesson-tag-filter">
        <option value="all" ${lessonTagFilter === 'all' ? 'selected' : ''}>All Focus Areas</option>
        <option value="Phonetics" ${lessonTagFilter === 'Phonetics' ? 'selected' : ''}>Phonetics</option>
        <option value="Everyday" ${lessonTagFilter === 'Everyday' ? 'selected' : ''}>Everyday</option>
        <option value="Travel" ${lessonTagFilter === 'Travel' ? 'selected' : ''}>Travel</option>
        <option value="Work" ${lessonTagFilter === 'Work' ? 'selected' : ''}>Work</option>
        <option value="Business/Tech" ${lessonTagFilter === 'Business/Tech' ? 'selected' : ''}>Business/Tech</option>
      </select>
    </div>

    ${
      filteredLessons.length === 0
        ? `<div class="empty-state">No lessons match your current filter. Click <strong>+ Add Custom Lesson</strong> to create one.</div>`
        : `<div class="lesson-list">
            ${filteredLessons
              .map((l) => {
                const ph = getPhaseById(l.phaseId);
                const statusBadge =
                  l.status === 'completed'
                    ? '<span class="badge badge-jade">Completed ✓</span>'
                    : l.status === 'in_progress'
                    ? '<span class="badge badge-vermilion">In Progress</span>'
                    : '<span class="badge">Not Started</span>';
                return `
                  <article class="lesson-card ${l.status}" data-lesson-id="${l.id}">
                    <div class="lesson-main">
                      <div class="lesson-title-row">
                        <span class="badge">${escapeHtml(ph?.code || '')}</span>
                        <span class="lesson-title">${escapeHtml(l.title)}</span>
                        ${statusBadge}
                      </div>
                      <p class="lesson-summary">${escapeHtml(l.summary || '')}</p>
                      <div class="lesson-meta-row">
                        <span class="badge">${l.durationMin || 30}m</span>
                        ${(l.tags || []).map((t) => `<span class="badge ${tagBadgeClass(t)}">${escapeHtml(t)}</span>`).join('')}
                        ${l.userNotes?.trim() ? `<span class="badge">Has Notes</span>` : ''}
                        ${(l.materialIds || []).length ? `<span class="badge">${l.materialIds.length} materials</span>` : ''}
                      </div>
                    </div>
                    <div class="lesson-actions">
                      <button class="btn btn-sm toggle-complete-btn" data-lesson-id="${l.id}">
                        ${l.status === 'completed' ? 'Reopen' : 'Mark Done'}
                      </button>
                    </div>
                  </article>`;
              })
              .join('')}
          </div>`
    }
  `;

  root.querySelectorAll('.phase-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedPhaseFilter = btn.dataset.phase;
      renderLessonsView(root);
    });
  });

  document.getElementById('set-active-phase-btn')?.addEventListener('click', async () => {
    state.profile.activePhaseId = phaseObj.id;
    scheduleStageId = stageIdForPhase(phaseObj.id);
    resetTimerToSegment(-1);
    await persist();
    showToast(`Active phase switched to ${phaseObj.code}!`, 'success');
    renderLessonsView(root);
  });

  root.querySelectorAll('.phase-check-input').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const ph = getPhaseById(cb.dataset.phaseId);
      const item = ph?.exitChecklist.find((c) => c.id === cb.dataset.checkId);
      if (item) {
        item.done = cb.checked;
        await persist();
        renderLessonsView(root);
      }
    });
  });

  document.getElementById('lesson-search')?.addEventListener('input', (e) => {
    lessonSearch = e.target.value;
    renderLessonsView(root);
  });
  document.getElementById('lesson-status-filter')?.addEventListener('change', (e) => {
    lessonStatusFilter = e.target.value;
    renderLessonsView(root);
  });
  document.getElementById('lesson-tag-filter')?.addEventListener('change', (e) => {
    lessonTagFilter = e.target.value;
    renderLessonsView(root);
  });
  document.getElementById('add-lesson-btn')?.addEventListener('click', () => openLessonFormModal());

  root.querySelectorAll('.lesson-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.toggle-complete-btn')) return;
      openLessonDrawer(card.dataset.lessonId);
    });
  });

  root.querySelectorAll('.toggle-complete-btn').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const lesson = state.lessons.find((l) => l.id === btn.dataset.lessonId);
      if (!lesson) return;
      lesson.status = lesson.status === 'completed' ? 'in_progress' : 'completed';
      lesson.completedAt = lesson.status === 'completed' ? new Date().toISOString() : null;
      await persist();
      showToast(lesson.status === 'completed' ? `Completed "${lesson.title}"!` : 'Marked in progress.');
      renderLessonsView(root);
    });
  });
}

// ---------- Lesson Workspace Slide-Over Drawer ----------

function openLessonDrawer(lessonId) {
  const lesson = state.lessons.find((l) => l.id === lessonId);
  if (!lesson) return;
  activeDrawerLessonId = lessonId;

  const overlay = document.getElementById('drawer-overlay');
  const panel = document.getElementById('drawer-panel');
  const ph = getPhaseById(lesson.phaseId);
  const linkedMaterials = (lesson.materialIds || [])
    .map((id) => state.materials.find((m) => m.id === id))
    .filter(Boolean);
  const availableToLink = state.materials.filter((m) => !(lesson.materialIds || []).includes(m.id));

  const lessonVocab = (lesson.vocabIds && lesson.vocabIds.length)
    ? lesson.vocabIds.map((vid) => state.vocab.find((v) => v.id === vid)).filter(Boolean)
    : state.vocab.filter((v) => v.phaseId === lesson.phaseId).slice(0, 8);

  panel.innerHTML = `
    <div class="drawer-header">
      <div style="min-width:0;">
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <span class="badge badge-vermilion">${escapeHtml(ph?.code || '')} · ${escapeHtml(ph?.hsk || '')}</span>
          <span class="badge">${lesson.durationMin || 30} min</span>
          ${(lesson.tags || []).map((t) => `<span class="badge ${tagBadgeClass(t)}">${escapeHtml(t)}</span>`).join('')}
        </div>
        <h2 style="margin:8px 0 4px;font-size:19px;">${escapeHtml(lesson.title)}</h2>
        <p class="card-desc">${escapeHtml(lesson.summary || '')}</p>
      </div>
      <button class="icon-btn" id="close-drawer-btn" aria-label="Close lesson">✕</button>
    </div>

    <div class="drawer-body">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;background:var(--bg-subtle);padding:12px 14px;border-radius:var(--radius-sm);">
        <div style="display:flex;align-items:center;gap:8px;">
          <label style="font-size:12.5px;font-weight:600;color:var(--ink-secondary);">Status</label>
          <select class="select" id="drawer-status-select" style="padding:5px 10px;">
            <option value="not_started" ${lesson.status === 'not_started' ? 'selected' : ''}>Not Started</option>
            <option value="in_progress" ${lesson.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
            <option value="completed" ${lesson.status === 'completed' ? 'selected' : ''}>Completed ✓</option>
          </select>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-jade" id="drawer-log-time-btn">+ Log ${lesson.durationMin || 30}m</button>
          <button class="btn btn-sm" id="drawer-edit-lesson-btn">Edit</button>
          <button class="btn btn-sm btn-danger" id="drawer-delete-lesson-btn">Delete</button>
        </div>
      </div>

      <!-- Materials & Quick Practice Tools prominently right at the top -->
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--accent);">Learning Materials &amp; Tools (${linkedMaterials.length})</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${lesson.phaseId === 'phase-0' ? `<button class="btn btn-xs btn-primary" id="drawer-jump-tones-btn">🔊 Open Tone &amp; Pinyin Lab</button>` : ''}
            <button class="btn btn-xs" id="drawer-jump-flashcards-btn">Practice Flashcards →</button>
            <button class="btn btn-xs" id="drawer-jump-vault-btn">Full Vault →</button>
          </div>
        </div>

        ${
          linkedMaterials.length === 0
            ? `<div style="font-size:13px;color:var(--ink-muted);padding:12px;background:var(--bg-subtle);border-radius:var(--radius-sm);">No materials linked yet. Attach links, PDFs, audio, or notes from your Materials Vault below.</div>`
            : `<div class="drawer-materials-grid">
                ${linkedMaterials
                  .map(
                    (m) => `
                  <div class="drawer-mat-chip">
                    <div style="min-width:0;flex:1;">
                      <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(m.title)}">${escapeHtml(m.title)}</div>
                      <div style="font-size:11.5px;color:var(--ink-muted);">${escapeHtml(m.type)}</div>
                    </div>
                    <div style="display:flex;gap:4px;flex-shrink:0;align-items:center;">
                      ${
                        m.url
                          ? `<a class="btn btn-xs btn-primary" href="${escapeHtml(m.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>`
                          : `<button class="btn btn-xs btn-primary drawer-preview-mat-btn" data-mat-id="${m.id}">Read</button>`
                      }
                      <button class="icon-btn drawer-unlink-mat-btn" data-mat-id="${m.id}" title="Unlink" style="padding:3px 5px;">✕</button>
                    </div>
                  </div>`
                  )
                  .join('')}
              </div>`
        }

        ${
          availableToLink.length > 0
            ? `<div style="display:flex;gap:6px;margin-top:8px;align-items:center;">
                <select class="select" id="drawer-link-material-select" style="padding:5px 9px;flex:1;font-size:12.5px;">
                  <option value="">+ Attach another material from Vault (PDFs, audio, links, notes)...</option>
                  ${availableToLink.map((m) => `<option value="${m.id}">${escapeHtml(m.title)} (${escapeHtml(m.type)})</option>`).join('')}
                </select>
                <button class="btn btn-xs" id="drawer-link-material-btn">Attach</button>
              </div>`
            : ''
        }
      </div>

      ${
        lesson.guide
          ? `<div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--ink-muted);">Lesson Guide (Click Checkboxes to Track)</div>
              </div>
              <div class="md-prose card" id="drawer-lesson-guide" style="padding:16px 18px;">${renderMarkdown(lesson.guide, { interactiveChecks: true })}</div>
            </div>`
          : ''
      }

      ${
        lesson.showToneQuickBar
          ? `<div>
              <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--ink-muted);margin-bottom:8px;">Built-In Audio Practice: The 4 Tones + Neutral Tone (Click to Hear)</div>
              <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:7px;">
                ${[
                  { t: '1st (55)', zh: '妈', py: 'mā', desc: 'High flat' },
                  { t: '2nd (35)', zh: '麻', py: 'má', desc: 'Rising' },
                  { t: '3rd (21)', zh: '马', py: 'mǎ', desc: 'Low flat' },
                  { t: '4th (51)', zh: '骂', py: 'mà', desc: 'Sharp fall' },
                  { t: 'Neutral', zh: '吗', py: 'ma', desc: 'Light tap' },
                ]
                  .map(
                    (item) => `
                  <button class="tone-cell-btn speak-btn" data-text="${item.zh}" data-slow="0" style="padding:8px 5px;">
                    <div class="tone-cell-pair">${item.t}</div>
                    <div class="tone-cell-hanzi">${item.zh}</div>
                    <div class="tone-cell-pinyin">${item.py}</div>
                    <div class="tone-cell-en">${item.desc}</div>
                  </button>`
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }

      ${
        lessonVocab.length > 0
          ? `<div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--ink-muted);">Lesson Vocabulary Audio Cards (${lessonVocab.length} words)</div>
                <span style="font-size:11.5px;color:var(--ink-muted);">🔊 Normal · 🐢 Slow</span>
              </div>
              <div class="drawer-vocab-grid">
                ${lessonVocab
                  .map(
                    (v) => `
                  <div class="drawer-vocab-item">
                    <div class="drawer-vocab-head">
                      <span class="drawer-vocab-zh">${escapeHtml(v.hanzi)}</span>
                      <div class="speak-group">
                        <button class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="0" title="Listen normal" style="padding:2px 6px;">🔊</button>
                        <button class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="1" title="Listen slow" style="padding:2px 6px;">🐢</button>
                      </div>
                    </div>
                    <div class="drawer-vocab-py">${escapeHtml(v.pinyin)}</div>
                    <div class="drawer-vocab-en">${escapeHtml(v.meaning)}</div>
                  </div>`
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }

      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--ink-muted);">Your Lesson Notes (Markdown)</div>
          <span style="font-size:11.5px;color:var(--ink-muted);" id="notes-save-indicator">Auto-saved locally</span>
        </div>
        <textarea class="textarea" id="drawer-notes-input" rows="5" placeholder="Practice typing nihao, qingwen, xiexie, or jot down tutor feedback & tricky tones...">${escapeHtml(lesson.userNotes || '')}</textarea>
      </div>
    </div>
  `;

  overlay.classList.remove('hidden');
  overlay.setAttribute('aria-hidden', 'false');

  document.getElementById('close-drawer-btn')?.addEventListener('click', closeLessonDrawer);

  document.getElementById('drawer-jump-tones-btn')?.addEventListener('click', () => {
    vocabSubtab = 'tones';
    closeLessonDrawer();
    navigate('vocab');
  });
  document.getElementById('drawer-jump-flashcards-btn')?.addEventListener('click', () => {
    vocabSubtab = 'flashcards';
    closeLessonDrawer();
    navigate('vocab');
  });
  document.getElementById('drawer-jump-vault-btn')?.addEventListener('click', () => {
    vaultPhaseFilter = lesson.phaseId;
    closeLessonDrawer();
    navigate('vault');
  });

  // Interactive checklist checkboxes inside Lesson Guide
  panel.querySelectorAll('#drawer-lesson-guide .md-check-input').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const idx = Number(cb.dataset.checkIndex);
      lesson.guide = toggleMarkdownCheckbox(lesson.guide || '', idx);
      await persist();
      openLessonDrawer(lesson.id);
    });
  });

  // Speak buttons inside drawer (5 tones bar + lesson vocab cards)
  bindSpeakButtons(panel);

  document.getElementById('drawer-status-select')?.addEventListener('change', async (e) => {
    lesson.status = e.target.value;
    lesson.completedAt = lesson.status === 'completed' ? new Date().toISOString() : null;
    await persist();
    showToast(`Lesson status updated to ${lesson.status.replace('_', ' ')}.`);
    renderCurrentView();
  });

  document.getElementById('drawer-log-time-btn')?.addEventListener('click', async () => {
    state.studyLogs.push({
      id: uid('log'),
      date: todayIso(),
      minutes: lesson.durationMin || 30,
      phaseId: lesson.phaseId,
      note: lesson.title,
      createdAt: new Date().toISOString(),
    });
    await persist();
    showToast(`Logged ${lesson.durationMin || 30}m for "${lesson.title}"!`, 'success');
    renderCurrentView();
  });

  let notesTimer = null;
  document.getElementById('drawer-notes-input')?.addEventListener('input', (e) => {
    lesson.userNotes = e.target.value;
    const ind = document.getElementById('notes-save-indicator');
    if (ind) ind.textContent = 'Saving...';
    if (notesTimer) clearTimeout(notesTimer);
    notesTimer = setTimeout(async () => {
      await persist();
      if (ind) ind.textContent = 'Saved ✓';
    }, 450);
  });

  document.getElementById('drawer-edit-lesson-btn')?.addEventListener('click', () => {
    openLessonFormModal(lesson);
  });

  document.getElementById('drawer-delete-lesson-btn')?.addEventListener('click', async () => {
    if (!confirm(`Delete lesson "${lesson.title}"?`)) return;
    state.lessons = state.lessons.filter((l) => l.id !== lesson.id);
    await persist();
    closeLessonDrawer();
    showToast('Lesson deleted.');
    renderCurrentView();
  });

  document.getElementById('drawer-link-material-btn')?.addEventListener('click', async () => {
    const sel = document.getElementById('drawer-link-material-select');
    const matId = sel?.value;
    if (!matId) return;
    lesson.materialIds = [...(lesson.materialIds || []), matId];
    await persist();
    openLessonDrawer(lesson.id);
  });

  panel.querySelectorAll('.drawer-unlink-mat-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      lesson.materialIds = (lesson.materialIds || []).filter((id) => id !== btn.dataset.matId);
      await persist();
      openLessonDrawer(lesson.id);
    });
  });

  panel.querySelectorAll('.drawer-preview-mat-btn').forEach((btn) => {
    btn.addEventListener('click', () => openMaterialPreviewModal(btn.dataset.matId));
  });
}

function closeLessonDrawer() {
  activeDrawerLessonId = null;
  const overlay = document.getElementById('drawer-overlay');
  overlay.classList.add('hidden');
  overlay.setAttribute('aria-hidden', 'true');
  renderCurrentView();
}

// ---------- View 3: Materials Vault ----------

function renderVaultView(root) {
  const filtered = state.materials
    .filter((m) => (vaultPhaseFilter === 'all' ? true : m.phaseId === vaultPhaseFilter))
    .filter((m) => (vaultTypeFilter === 'all' ? true : m.type === vaultTypeFilter))
    .filter((m) => (vaultTagFilter === 'all' ? true : (m.tags || []).includes(vaultTagFilter)))
    .filter((m) => (vaultFavoritesOnly ? Boolean(m.favorite) : true))
    .filter((m) => {
      if (!vaultSearch.trim()) return true;
      const q = vaultSearch.toLowerCase();
      return (
        m.title.toLowerCase().includes(q) ||
        (m.notes || '').toLowerCase().includes(q) ||
        (m.content || '').toLowerCase().includes(q) ||
        (m.fileName || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)));

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Learning Materials Vault</h1>
        <p class="page-subtitle">Store PDFs, audio clips, Anki CSVs, cheat sheets, Markdown notes, and curated links — persisted in IndexedDB &amp; syncable to GitHub.</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" id="vault-upload-btn">+ Upload File</button>
        <button class="btn" id="vault-add-note-btn">+ New Note</button>
        <button class="btn" id="vault-add-link-btn">+ Add Link</button>
      </div>
    </div>

    <div class="dropzone" id="vault-dropzone">
      <input type="file" id="vault-file-input" class="hidden" multiple />
      <div class="dropzone-title">Drop files here to store in your Materials Vault (or click to browse)</div>
      <div class="dropzone-sub">Supports PDFs, MP3/M4A audio, images, Markdown/TXT notes, spreadsheets &amp; Anki CSVs · Stored locally + syncable to GitHub (≤ 12 MB/file)</div>
    </div>

    <div class="filter-bar">
      <input type="search" class="input search-input" id="vault-search" placeholder="Search materials, files, or notes..." value="${escapeHtml(vaultSearch)}" />
      <select class="select" id="vault-phase-filter">
        <option value="all" ${vaultPhaseFilter === 'all' ? 'selected' : ''}>All Phases</option>
        ${state.phases.map((p) => `<option value="${p.id}" ${vaultPhaseFilter === p.id ? 'selected' : ''}>${escapeHtml(p.code)} (${escapeHtml(p.hsk)})</option>`).join('')}
      </select>
      <select class="select" id="vault-type-filter">
        <option value="all" ${vaultTypeFilter === 'all' ? 'selected' : ''}>All Types</option>
        <option value="Uploaded File" ${vaultTypeFilter === 'Uploaded File' ? 'selected' : ''}>Uploaded File</option>
        <option value="Note / Markdown" ${vaultTypeFilter === 'Note / Markdown' ? 'selected' : ''}>Note / Markdown</option>
        <option value="Link / Web" ${vaultTypeFilter === 'Link / Web' ? 'selected' : ''}>Link / Web</option>
        <option value="App / Tool" ${vaultTypeFilter === 'App / Tool' ? 'selected' : ''}>App / Tool</option>
        <option value="Book / Reader" ${vaultTypeFilter === 'Book / Reader' ? 'selected' : ''}>Book / Reader</option>
        <option value="Podcast / Audio" ${vaultTypeFilter === 'Podcast / Audio' ? 'selected' : ''}>Podcast / Audio</option>
        <option value="Video" ${vaultTypeFilter === 'Video' ? 'selected' : ''}>Video</option>
      </select>
      <select class="select" id="vault-tag-filter">
        <option value="all" ${vaultTagFilter === 'all' ? 'selected' : ''}>All Focuses</option>
        <option value="Phonetics" ${vaultTagFilter === 'Phonetics' ? 'selected' : ''}>Phonetics</option>
        <option value="Everyday" ${vaultTagFilter === 'Everyday' ? 'selected' : ''}>Everyday</option>
        <option value="Travel" ${vaultTagFilter === 'Travel' ? 'selected' : ''}>Travel</option>
        <option value="Work" ${vaultTagFilter === 'Work' ? 'selected' : ''}>Work</option>
        <option value="Business/Tech" ${vaultTagFilter === 'Business/Tech' ? 'selected' : ''}>Business/Tech</option>
      </select>
      <button class="btn btn-sm ${vaultFavoritesOnly ? 'btn-primary' : ''}" id="vault-fav-btn">★ Favorites</button>
    </div>

    ${
      filtered.length === 0
        ? `<div class="empty-state">No materials found. Upload a file, add a web resource, or create a Markdown study note!</div>`
        : `<div class="vault-grid">
            ${filtered
              .map((m) => {
                const ph = getPhaseById(m.phaseId);
                const isFile = m.type === 'Uploaded File';
                const isNote = m.type === 'Note / Markdown';
                return `
                  <article class="material-card">
                    <div>
                      <div class="material-head">
                        <h3 class="material-title">${escapeHtml(m.title)}</h3>
                        <button class="star-btn ${m.favorite ? 'active' : ''}" data-mat-id="${m.id}" title="Toggle favorite">${m.favorite ? '★' : '☆'}</button>
                      </div>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;">
                        <span class="badge badge-vermilion">${escapeHtml(m.type)}</span>
                        ${ph ? `<span class="badge">${escapeHtml(ph.code)}</span>` : ''}
                        ${isFile && m.fileSize ? `<span class="badge">${formatBytes(m.fileSize)}</span>` : ''}
                        ${(m.tags || []).slice(0, 2).map((t) => `<span class="badge ${tagBadgeClass(t)}">${escapeHtml(t)}</span>`).join('')}
                      </div>
                      <p class="material-notes">${escapeHtml(m.notes || (isFile ? m.fileName : '') || 'Click to open or edit.')}</p>
                    </div>
                    <div class="material-foot">
                      <div style="display:flex;gap:6px;">
                        ${
                          isFile || isNote
                            ? `<button class="btn btn-xs btn-primary preview-mat-btn" data-mat-id="${m.id}">${isNote ? 'Read / Edit' : 'Preview'}</button>`
                            : m.url
                            ? `<a class="btn btn-xs btn-primary" href="${escapeHtml(m.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>`
                            : ''
                        }
                        <button class="btn btn-xs edit-mat-btn" data-mat-id="${m.id}">Edit</button>
                      </div>
                      <button class="icon-btn delete-mat-btn" data-mat-id="${m.id}" title="Delete material">✕</button>
                    </div>
                  </article>`;
              })
              .join('')}
          </div>`
    }
  `;

  const fileInput = document.getElementById('vault-file-input');
  const dropzone = document.getElementById('vault-dropzone');

  document.getElementById('vault-upload-btn')?.addEventListener('click', () => fileInput?.click());
  dropzone?.addEventListener('click', () => fileInput?.click());

  dropzone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('drag-over');
  });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
  dropzone?.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    if (e.dataTransfer?.files?.length) {
      await handleVaultFileUpload(e.dataTransfer.files);
      renderVaultView(root);
    }
  });

  fileInput?.addEventListener('change', async (e) => {
    if (e.target.files?.length) {
      await handleVaultFileUpload(e.target.files);
      fileInput.value = '';
      renderVaultView(root);
    }
  });

  document.getElementById('vault-add-note-btn')?.addEventListener('click', () => openMaterialFormModal(null, 'Note / Markdown'));
  document.getElementById('vault-add-link-btn')?.addEventListener('click', () => openMaterialFormModal(null, 'Link / Web'));

  document.getElementById('vault-search')?.addEventListener('input', (e) => {
    vaultSearch = e.target.value;
    renderVaultView(root);
  });
  document.getElementById('vault-phase-filter')?.addEventListener('change', (e) => {
    vaultPhaseFilter = e.target.value;
    renderVaultView(root);
  });
  document.getElementById('vault-type-filter')?.addEventListener('change', (e) => {
    vaultTypeFilter = e.target.value;
    renderVaultView(root);
  });
  document.getElementById('vault-tag-filter')?.addEventListener('change', (e) => {
    vaultTagFilter = e.target.value;
    renderVaultView(root);
  });
  document.getElementById('vault-fav-btn')?.addEventListener('click', () => {
    vaultFavoritesOnly = !vaultFavoritesOnly;
    renderVaultView(root);
  });

  root.querySelectorAll('.star-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const m = state.materials.find((item) => item.id === btn.dataset.matId);
      if (!m) return;
      m.favorite = !m.favorite;
      await persist();
      renderVaultView(root);
    });
  });

  root.querySelectorAll('.preview-mat-btn').forEach((btn) => {
    btn.addEventListener('click', () => openMaterialPreviewModal(btn.dataset.matId));
  });

  root.querySelectorAll('.edit-mat-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = state.materials.find((item) => item.id === btn.dataset.matId);
      if (m) openMaterialFormModal(m);
    });
  });

  root.querySelectorAll('.delete-mat-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const m = state.materials.find((item) => item.id === btn.dataset.matId);
      if (!m || !confirm(`Delete "${m.title}" from your Vault?`)) return;
      if (m.fileId) {
        await deleteFileRecord(m.fileId);
      }
      state.materials = state.materials.filter((item) => item.id !== m.id);
      state.lessons.forEach((l) => {
        if (l.materialIds) l.materialIds = l.materialIds.filter((id) => id !== m.id);
      });
      await persist();
      showToast('Material removed.');
      renderVaultView(root);
    });
  });
}

async function handleVaultFileUpload(fileList) {
  let count = 0;
  for (const file of Array.from(fileList)) {
    const fileId = uid('file');
    await saveFileRecord({
      id: fileId,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      blob: file,
    });

    state.materials.unshift({
      id: uid('mat'),
      title: file.name.replace(/\.[^.]+$/, ''),
      phaseId: state.profile.activePhaseId,
      type: 'Uploaded File',
      tags: ['Everyday'],
      url: '',
      favorite: false,
      notes: `Uploaded file: ${file.name} (${formatBytes(file.size)})`,
      content: '',
      fileId,
      fileName: file.name,
      fileSize: file.size,
      fileMime: file.type || 'application/octet-stream',
      createdAt: new Date().toISOString(),
    });
    count++;
  }
  await persist();
  showToast(`Saved ${count} file${count > 1 ? 's' : ''} to your Materials Vault!`, 'success');
}

// ---------- View 4: Vocab & Tone Lab ----------

function renderVocabView(root) {
  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Vocab &amp; Tone Lab</h1>
        <p class="page-subtitle">Practice Simplified recognition, hear Mandarin pronunciation (normal &amp; slow), drill flashcards, and master all 20 tone pairs.</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" id="add-vocab-btn">+ Add Word</button>
        <button class="btn" id="export-anki-btn">Export Anki CSV</button>
      </div>
    </div>

    <div class="subtabs">
      <button class="subtab ${vocabSubtab === 'bank' ? 'active' : ''}" data-subtab="bank">Vocab Bank (${state.vocab.length})</button>
      <button class="subtab ${vocabSubtab === 'flashcards' ? 'active' : ''}" data-subtab="flashcards">Flashcards Practice</button>
      <button class="subtab ${vocabSubtab === 'tones' ? 'active' : ''}" data-subtab="tones">Tone &amp; Pinyin Lab</button>
    </div>

    <div id="vocab-subview"></div>
  `;

  root.querySelectorAll('.subtab').forEach((btn) => {
    btn.addEventListener('click', () => {
      vocabSubtab = btn.dataset.subtab;
      renderVocabView(root);
    });
  });

  document.getElementById('add-vocab-btn')?.addEventListener('click', () => openVocabFormModal());
  document.getElementById('export-anki-btn')?.addEventListener('click', exportVocabToAnkiCsv);

  const subContainer = document.getElementById('vocab-subview');
  if (vocabSubtab === 'bank') renderVocabBank(subContainer);
  else if (vocabSubtab === 'flashcards') renderFlashcardStudio(subContainer);
  else renderToneLab(subContainer);
}

function renderVocabBank(container) {
  const filtered = state.vocab.filter((v) => {
    if (vocabCategoryFilter !== 'all' && v.category !== vocabCategoryFilter) return false;
    if (!vocabSearch.trim()) return true;
    const q = vocabSearch.toLowerCase();
    return (
      v.hanzi.includes(vocabSearch.trim()) ||
      (v.pinyin || '').toLowerCase().includes(q) ||
      (v.meaning || '').toLowerCase().includes(q)
    );
  });

  container.innerHTML = `
    <div class="filter-bar">
      <input type="search" class="input search-input" id="vocab-search" placeholder="Search Hanzi, Pinyin, or English..." value="${escapeHtml(vocabSearch)}" />
      <select class="select" id="vocab-cat-filter">
        <option value="all" ${vocabCategoryFilter === 'all' ? 'selected' : ''}>All Categories</option>
        <option value="Everyday" ${vocabCategoryFilter === 'Everyday' ? 'selected' : ''}>Everyday</option>
        <option value="Travel" ${vocabCategoryFilter === 'Travel' ? 'selected' : ''}>Travel</option>
        <option value="Work" ${vocabCategoryFilter === 'Work' ? 'selected' : ''}>Work</option>
        <option value="Business/Tech" ${vocabCategoryFilter === 'Business/Tech' ? 'selected' : ''}>Business/Tech</option>
      </select>
      <button class="btn btn-sm ${vocabShowPinyin ? '' : 'btn-primary'}" id="toggle-pinyin-btn">
        ${vocabShowPinyin ? 'Hide Pinyin (Test Recognition)' : 'Show Pinyin'}
      </button>
    </div>

    ${
      filtered.length === 0
        ? `<div class="empty-state">No vocabulary words match. Add your first word above!</div>`
        : `<div class="vocab-grid">
            ${filtered
              .map((v) => {
                const masteryBadge =
                  v.mastery >= 2
                    ? '<span class="badge badge-jade">Mastered</span>'
                    : v.mastery === 1
                    ? '<span class="badge badge-gold">Learning</span>'
                    : '<span class="badge">New</span>';
                return `
                  <div class="vocab-card">
                    <div class="vocab-top">
                      <div>
                        <div class="vocab-hanzi">${escapeHtml(v.hanzi)}</div>
                        ${vocabShowPinyin ? `<div class="vocab-pinyin">${escapeHtml(v.pinyin)}</div>` : `<div class="vocab-pinyin" style="color:var(--ink-muted);font-weight:500;">(Pinyin hidden)</div>`}
                      </div>
                      <div class="speak-group">
                        <button class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="0" title="Listen normal speed">🔊</button>
                        <button class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="1" title="Listen slow (0.6x)">🐢</button>
                      </div>
                    </div>
                    <div class="vocab-meaning">${escapeHtml(v.meaning)}</div>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                      <span class="badge ${tagBadgeClass(v.category)}">${escapeHtml(v.category)}</span>
                      ${v.tones ? `<span class="badge">${escapeHtml(v.tones)}</span>` : ''}
                      ${masteryBadge}
                    </div>
                    ${
                      v.example
                        ? `<div class="vocab-example">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                              <div class="vocab-example-zh">${escapeHtml(v.example)}</div>
                              <button class="icon-btn speak-btn" data-text="${escapeHtml(v.example)}" data-slow="0" title="Speak example">🔊</button>
                            </div>
                            ${v.exampleEn ? `<div class="vocab-example-en">${escapeHtml(v.exampleEn)}</div>` : ''}
                          </div>`
                        : ''
                    }
                    <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:auto;padding-top:4px;">
                      <button class="btn btn-xs edit-vocab-btn" data-vocab-id="${v.id}">Edit</button>
                      <button class="btn btn-xs btn-ghost del-vocab-btn" data-vocab-id="${v.id}">Delete</button>
                    </div>
                  </div>`;
              })
              .join('')}
          </div>`
    }
  `;

  document.getElementById('vocab-search')?.addEventListener('input', (e) => {
    vocabSearch = e.target.value;
    renderVocabBank(container);
  });
  document.getElementById('vocab-cat-filter')?.addEventListener('change', (e) => {
    vocabCategoryFilter = e.target.value;
    renderVocabBank(container);
  });
  document.getElementById('toggle-pinyin-btn')?.addEventListener('click', () => {
    vocabShowPinyin = !vocabShowPinyin;
    renderVocabBank(container);
  });

  bindSpeakButtons(container);

  container.querySelectorAll('.edit-vocab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = state.vocab.find((item) => item.id === btn.dataset.vocabId);
      if (v) openVocabFormModal(v);
    });
  });

  container.querySelectorAll('.del-vocab-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.vocab = state.vocab.filter((item) => item.id !== btn.dataset.vocabId);
      await persist();
      renderVocabBank(container);
    });
  });
}

function getFlashcardDeck() {
  return state.vocab.filter((v) => {
    if (fcDeckFilter === 'all') return true;
    if (fcDeckFilter === 'needs_practice') return (v.mastery || 0) < 2;
    return v.category === fcDeckFilter;
  });
}

function renderFlashcardStudio(container) {
  const deck = getFlashcardDeck();
  if (fcIndex >= deck.length) fcIndex = 0;
  const card = deck[fcIndex];

  container.innerHTML = `
    <div class="filter-bar" style="justify-content:center;">
      <select class="select" id="fc-deck-select">
        <option value="all" ${fcDeckFilter === 'all' ? 'selected' : ''}>All Words (${state.vocab.length})</option>
        <option value="needs_practice" ${fcDeckFilter === 'needs_practice' ? 'selected' : ''}>Needs Practice (${state.vocab.filter((v) => (v.mastery || 0) < 2).length})</option>
        <option value="Everyday" ${fcDeckFilter === 'Everyday' ? 'selected' : ''}>Everyday</option>
        <option value="Travel" ${fcDeckFilter === 'Travel' ? 'selected' : ''}>Travel</option>
        <option value="Work" ${fcDeckFilter === 'Work' ? 'selected' : ''}>Work</option>
        <option value="Business/Tech" ${fcDeckFilter === 'Business/Tech' ? 'selected' : ''}>Business/Tech</option>
      </select>
      <button class="btn btn-sm ${fcShowFrontPinyin ? 'btn-primary' : ''}" id="fc-pinyin-toggle">
        Front Pinyin: ${fcShowFrontPinyin ? 'ON' : 'OFF'}
      </button>
    </div>

    ${
      !card
        ? `<div class="empty-state">All cards in this deck are mastered! Switch deck filter or add new words.</div>`
        : `<div class="flashcard-wrap">
            <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--ink-muted);">
              <span>Card ${fcIndex + 1} of ${deck.length} · ${escapeHtml(card.category)}</span>
              <span>Shortcuts: Space = flip · 1 / 2 / 3 = rate</span>
            </div>

            <div class="flashcard" id="flashcard-surface">
              <div class="flashcard-hanzi">${escapeHtml(card.hanzi)}</div>
              ${fcShowFrontPinyin || fcFlipped ? `<div class="flashcard-pinyin">${escapeHtml(card.pinyin)} ${card.tones ? `· ${escapeHtml(card.tones)}` : ''}</div>` : ''}
              ${
                fcFlipped
                  ? `
                <div class="flashcard-meaning">${escapeHtml(card.meaning)}</div>
                ${
                  card.example
                    ? `<div class="vocab-example" style="margin-top:16px;max-width:440px;width:100%;">
                        <div class="vocab-example-zh">${escapeHtml(card.example)}</div>
                        <div class="vocab-example-en">${escapeHtml(card.exampleEn || '')}</div>
                      </div>`
                    : ''
                }
                <div class="speak-group" style="margin-top:14px;">
                  <button class="btn btn-sm speak-btn" data-text="${escapeHtml(card.hanzi)}" data-slow="0">🔊 Word</button>
                  <button class="btn btn-sm speak-btn" data-text="${escapeHtml(card.hanzi)}" data-slow="1">🐢 Slow</button>
                  ${card.example ? `<button class="btn btn-sm speak-btn" data-text="${escapeHtml(card.example)}" data-slow="0">🔊 Sentence</button>` : ''}
                </div>`
                  : `<div style="margin-top:18px;font-size:13px;color:var(--ink-muted);">Click card or press Space to reveal Pinyin &amp; meaning</div>`
              }
            </div>

            <div class="flashcard-actions">
              ${
                fcFlipped
                  ? `
                <button class="btn btn-danger fc-rate-btn" data-mastery="0">1 · Again</button>
                <button class="btn fc-rate-btn" data-mastery="1">2 · Learning</button>
                <button class="btn btn-jade fc-rate-btn" data-mastery="2">3 · Mastered ✓</button>`
                  : `<button class="btn btn-primary" id="fc-flip-btn">Reveal Answer (Space)</button>`
              }
            </div>
          </div>`
    }
  `;

  document.getElementById('fc-deck-select')?.addEventListener('change', (e) => {
    fcDeckFilter = e.target.value;
    fcIndex = 0;
    fcFlipped = false;
    renderFlashcardStudio(container);
  });
  document.getElementById('fc-pinyin-toggle')?.addEventListener('click', () => {
    fcShowFrontPinyin = !fcShowFrontPinyin;
    renderFlashcardStudio(container);
  });

  document.getElementById('flashcard-surface')?.addEventListener('click', (e) => {
    if (e.target.closest('.speak-btn')) return;
    fcFlipped = !fcFlipped;
    if (fcFlipped && card) speakMandarin(card.hanzi);
    renderFlashcardStudio(container);
  });
  document.getElementById('fc-flip-btn')?.addEventListener('click', () => {
    fcFlipped = true;
    if (card) speakMandarin(card.hanzi);
    renderFlashcardStudio(container);
  });

  container.querySelectorAll('.fc-rate-btn').forEach((btn) => {
    btn.addEventListener('click', () => rateCurrentFlashcard(Number(btn.dataset.mastery)));
  });

  bindSpeakButtons(container);
}

async function rateCurrentFlashcard(newMastery) {
  const deck = getFlashcardDeck();
  const card = deck[fcIndex];
  if (!card) return;
  card.mastery = newMastery;
  card.nextReview = new Date().toISOString();
  await persist();
  fcFlipped = false;
  fcIndex = (fcIndex + 1) % Math.max(1, getFlashcardDeck().length);
  const sub = document.getElementById('vocab-subview');
  if (sub && currentView === 'vocab' && vocabSubtab === 'flashcards') {
    renderFlashcardStudio(sub);
  }
}

function renderToneLab(container) {
  container.innerHTML = `
    <div class="dashboard-grid" style="margin-bottom:18px;">
      <div class="card">
        <h2 class="card-title">The 4 Tones + Neutral Tone</h2>
        <p class="card-desc">Click any syllable to hear its pitch contour (scale 1 = lowest, 5 = highest).</p>
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:14px;">
          ${[
            { t: '1st (55)', zh: '妈', py: 'mā', desc: 'High flat' },
            { t: '2nd (35)', zh: '麻', py: 'má', desc: 'Rising' },
            { t: '3rd (21)', zh: '马', py: 'mǎ', desc: 'Low flat' },
            { t: '4th (51)', zh: '骂', py: 'mà', desc: 'Sharp fall' },
            { t: 'Neutral', zh: '吗', py: 'ma', desc: 'Light tap' },
          ]
            .map(
              (item) => `
            <button class="tone-cell-btn speak-btn" data-text="${item.zh}" data-slow="${toneSlowMode ? '1' : '0'}">
              <div class="tone-cell-pair">${item.t}</div>
              <div class="tone-cell-hanzi">${item.zh}</div>
              <div class="tone-cell-pinyin">${item.py}</div>
              <div class="tone-cell-en">${item.desc}</div>
            </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="card">
        <h2 class="card-title">The 4 Pinyin Sound Traps</h2>
        <ul style="margin:10px 0 0;padding-left:18px;font-size:13.5px;color:var(--ink-secondary);display:flex;flex-direction:column;gap:7px;">
          <li><strong>j / q / x</strong>: Smile lightly, tip of tongue tucked behind <em>bottom</em> teeth (<code>谢谢 xièxie</code>, <code>请问 qǐngwèn</code>).</li>
          <li><strong>zh / ch / sh / r</strong>: Curl tongue tip slightly <em>back</em> toward roof of mouth (<code>中国 Zhōngguó</code>).</li>
          <li><strong>z / c / s</strong>: Tongue flat behind top teeth (<code>z</code> ≈ ds in cads, <code>c</code> ≈ ts in cats).</li>
          <li><strong>ü (and u after j/q/x/y)</strong>: "ee" tongue + tightly rounded "oo" lips (<code>去 qù</code>, <code>旅行 lǚxíng</code>).</li>
        </ul>
      </div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
        <div>
          <h2 class="card-title">Interactive 20 Tone-Pair Matrix</h2>
          <p class="card-desc">Click any cell to hear the tone pair spoken in Mainland Mandarin (${isSpeechSupported() ? 'Web Speech zh-CN ready' : 'browser speech unavailable'}).</p>
        </div>
        <button class="btn btn-sm ${toneSlowMode ? 'btn-primary' : ''}" id="tone-slow-toggle">
          🐢 Slow Speed (0.6x): ${toneSlowMode ? 'ON' : 'OFF'}
        </button>
      </div>

      <div class="tone-matrix-wrap">
        <table class="tone-matrix">
          <thead>
            <tr>
              <th>1st ↓ / 2nd →</th>
              <th>+ Tone 1</th>
              <th>+ Tone 2</th>
              <th>+ Tone 3</th>
              <th>+ Tone 4</th>
              <th>+ Neutral</th>
            </tr>
          </thead>
          <tbody>
            ${TONE_PAIR_MATRIX.map(
              (row, rIdx) => `
              <tr>
                <th>Tone ${rIdx + 1}</th>
                ${row
                  .map(
                    (cell) => `
                  <td>
                    <button class="tone-cell-btn speak-btn" data-text="${escapeHtml(cell.hanzi)}" data-slow="${toneSlowMode ? '1' : '0'}">
                      <div class="tone-cell-pair">${escapeHtml(cell.pair)}</div>
                      <div class="tone-cell-hanzi">${escapeHtml(cell.hanzi)}</div>
                      <div class="tone-cell-pinyin">${escapeHtml(cell.pinyin)}</div>
                      <div class="tone-cell-en">${escapeHtml(cell.meaning)}</div>
                    </button>
                  </td>`
                  )
                  .join('')}
              </tr>`
            ).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('tone-slow-toggle')?.addEventListener('click', () => {
    toneSlowMode = !toneSlowMode;
    renderToneLab(container);
  });

  bindSpeakButtons(container);
}

function bindSpeakButtons(scope) {
  scope.querySelectorAll('.speak-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const text = btn.dataset.text;
      const slow = btn.dataset.slow === '1';
      const ok = speakMandarin(text, { slow });
      if (!ok) showToast('Speech synthesis is unavailable in this browser.', 'error');
    });
  });
}

function exportVocabToAnkiCsv() {
  const rows = state.vocab.map((v) =>
    [v.hanzi, v.pinyin, v.meaning, v.example || '', v.exampleEn || '', v.category || '']
      .map((field) => `"${String(field).replace(/"/g, '""')}"`)
      .join(',')
  );
  const csv = '\uFEFF' + ['Hanzi,Pinyin,Meaning,Example,ExampleEn,Tags', ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `hanzipath-anki-vocab-${todayIso()}.csv`);
  showToast(`Exported ${state.vocab.length} words to Anki CSV!`, 'success');
}

// ---------- View 5: 30-Min Schedule ----------

function renderScheduleView(root) {
  const stage = WEEKLY_SCHEDULES[scheduleStageId] || WEEKLY_SCHEDULES['stage-a'];
  const todayName = DAY_NAMES[new Date().getDay()];

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Your 30-Minute/Day Weekly Playbook</h1>
        <p class="page-subtitle">Simplified Chinese · Recognition &amp; Pinyin typing first · Everyday &amp; Travel → Business/Tech &amp; Work.</p>
      </div>
    </div>

    <div class="phase-tabs">
      ${Object.values(WEEKLY_SCHEDULES)
        .map(
          (st) => `
        <button class="phase-tab ${scheduleStageId === st.id ? 'active' : ''}" data-stage="${st.id}">
          <span class="phase-tab-code">${escapeHtml(st.label)}</span>
          <span class="phase-tab-meta">${escapeHtml(st.subtitle)}</span>
        </button>`
        )
        .join('')}
    </div>

    <div class="schedule-grid" style="margin-bottom:20px;">
      ${stage.days
        .map(
          (d) => `
        <div class="day-card ${d.day === todayName ? 'is-today' : ''}">
          <h3>
            <span>${escapeHtml(d.day)}</span>
            ${d.day === todayName ? '<span class="badge badge-vermilion">Today</span>' : ''}
          </h3>
          <ul>
            ${d.blocks.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
          </ul>
        </div>`
        )
        .join('')}
    </div>

    <div class="dashboard-grid">
      <div class="card">
        <h2 class="card-title">Zero-Extra-Time Passive Audio Multiplier</h2>
        <p class="card-desc">Keep desk study strictly at 30 min/day — optionally play re-listened Mandarin audio on walks/commutes to double yearly speed.</p>
        <div style="margin-top:12px;display:flex;flex-direction:column;gap:8px;font-size:13px;">
          <div class="log-row"><span><strong>Travel Survival (HSK 1–2)</strong></span><span>Month 8–10 (pure 30m) · <strong>Month 5–6</strong> (+audio)</span></div>
          <div class="log-row"><span><strong>Everyday Chat (HSK 3)</strong></span><span>Month 18–22 · <strong>Month 12–14</strong> (+audio)</span></div>
          <div class="log-row"><span><strong>Workplace Bridge (HSK 4)</strong></span><span>Year 3–3.5 · <strong>Year 2</strong> (+audio)</span></div>
          <div class="log-row"><span><strong>Business/Tech Fluency (HSK 5)</strong></span><span>Year 5–6 · <strong>Year 3–3.5</strong> (+audio)</span></div>
        </div>
      </div>

      <div class="card">
        <h2 class="card-title">7 Golden Rules for 30 Min/Day</h2>
        <ol style="margin:10px 0 0;padding-left:18px;font-size:13px;color:var(--ink-secondary);display:flex;flex-direction:column;gap:6px;">
          <li><strong>Fix tones in Month 1</strong> — 2 tutor checks early beat 2 years of unlearning.</li>
          <li><strong>Skip handwriting from memory</strong> — prioritize character recognition + Pinyin typing.</li>
          <li><strong>Cap SRS at 7–8 minutes/day</strong> (max 5 new words) so input &amp; speaking dominate.</li>
          <li><strong>Turn off Pinyin early</strong> when re-reading Du Chinese / graded stories.</li>
          <li><strong>Read at 95–98% comprehension</strong> so reading feels addictive, not exhausting.</li>
          <li><strong>One 30m tutor call per week</strong> replaces that day’s study slot cleanly.</li>
          <li><strong>Pivot to real tech &amp; work media at Phase 3</strong> (少数派, 36Kr, 硅谷101, 晚点 LatePost).</li>
        </ol>
      </div>
    </div>
  `;

  root.querySelectorAll('.phase-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      scheduleStageId = btn.dataset.stage;
      renderScheduleView(root);
    });
  });
}

// ---------- Modals ----------

function openModal(html, { wide = false } = {}) {
  const overlay = document.getElementById('modal-overlay');
  const dialog = document.getElementById('modal-dialog');
  dialog.className = `modal-dialog ${wide ? 'wide' : ''}`;
  dialog.innerHTML = html;
  overlay.classList.remove('hidden');
  overlay.setAttribute('aria-hidden', 'false');
}

function closeModal() {
  if (activePreviewObjectUrl) {
    URL.revokeObjectURL(activePreviewObjectUrl);
    activePreviewObjectUrl = null;
  }
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.add('hidden');
  overlay.setAttribute('aria-hidden', 'true');
}

function openLogSessionModal(defaultMinutes = null) {
  const mins = defaultMinutes || state.profile.dailyGoalMin || 30;
  openModal(`
    <div class="modal-head">
      <h3>Log Study Session</h3>
      <button class="icon-btn" id="close-modal-btn">✕</button>
    </div>
    <form class="form-grid" id="log-session-form">
      <div class="form-row-2">
        <div class="field">
          <label>Date</label>
          <input type="date" class="input" name="date" value="${todayIso()}" required />
        </div>
        <div class="field">
          <label>Minutes Studied</label>
          <input type="number" class="input" name="minutes" min="1" max="600" value="${mins}" required />
        </div>
      </div>
      <div class="field">
        <label>Phase</label>
        <select class="select" name="phaseId">
          ${state.phases.map((p) => `<option value="${p.id}" ${p.id === state.profile.activePhaseId ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>What did you practice?</label>
        <input type="text" class="input" name="note" placeholder="e.g., Tone pair matrix + HelloChinese Lesson 1 + 10m audio" />
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" id="cancel-modal-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Log</button>
      </div>
    </form>
  `);

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('cancel-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('log-session-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.studyLogs.push({
      id: uid('log'),
      date: fd.get('date'),
      minutes: Number(fd.get('minutes')) || 30,
      phaseId: fd.get('phaseId'),
      note: String(fd.get('note') || '').trim() || 'Mandarin study session',
      createdAt: new Date().toISOString(),
    });
    timerState.elapsedSecondsThisRun = 0;
    await persist();
    closeModal();
    showToast('Study session logged!', 'success');
    renderCurrentView();
  });
}

function openLessonFormModal(existing = null) {
  const isEdit = Boolean(existing);
  openModal(`
    <div class="modal-head">
      <h3>${isEdit ? 'Edit Lesson' : 'Add Custom Lesson'}</h3>
      <button class="icon-btn" id="close-modal-btn">✕</button>
    </div>
    <form class="form-grid" id="lesson-form">
      <div class="field">
        <label>Lesson Title</label>
        <input type="text" class="input" name="title" value="${escapeHtml(existing?.title || '')}" placeholder="e.g., iTalki Session #3: Hotel Check-in & Didi" required />
      </div>
      <div class="form-row-2">
        <div class="field">
          <label>Phase</label>
          <select class="select" name="phaseId">
            ${state.phases
              .map(
                (p) =>
                  `<option value="${p.id}" ${(existing?.phaseId || (selectedPhaseFilter !== 'all' ? selectedPhaseFilter : state.profile.activePhaseId)) === p.id ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="field">
          <label>Duration (minutes)</label>
          <input type="number" class="input" name="durationMin" min="5" max="240" value="${existing?.durationMin || 30}" />
        </div>
      </div>
      <div class="field">
        <label>Tags (comma separated: Phonetics, Everyday, Travel, Work, Business/Tech)</label>
        <input type="text" class="input" name="tags" value="${escapeHtml((existing?.tags || ['Everyday']).join(', '))}" />
      </div>
      <div class="field">
        <label>Short Summary</label>
        <input type="text" class="input" name="summary" value="${escapeHtml(existing?.summary || '')}" placeholder="Key goal for this 30-minute session" />
      </div>
      <div class="field">
        <label>Lesson Guide / Outline (Markdown)</label>
        <textarea class="textarea" name="guide" rows="5" placeholder="### Key Phrases&#10;- ...">${escapeHtml(existing?.guide || '')}</textarea>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" id="cancel-modal-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Lesson'}</button>
      </div>
    </form>
  `);

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('cancel-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('lesson-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const tags = String(fd.get('tags') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const phaseId = fd.get('phaseId');

    if (isEdit) {
      existing.title = String(fd.get('title')).trim();
      existing.phaseId = phaseId;
      existing.durationMin = Number(fd.get('durationMin')) || 30;
      existing.tags = tags;
      existing.summary = String(fd.get('summary') || '').trim();
      existing.guide = String(fd.get('guide') || '');
    } else {
      const samePhase = state.lessons.filter((l) => l.phaseId === phaseId);
      state.lessons.push({
        id: uid('les'),
        phaseId,
        order: samePhase.length + 1,
        title: String(fd.get('title')).trim(),
        durationMin: Number(fd.get('durationMin')) || 30,
        tags,
        status: 'not_started',
        completedAt: null,
        summary: String(fd.get('summary') || '').trim(),
        guide: String(fd.get('guide') || ''),
        userNotes: '',
        materialIds: [],
      });
    }

    await persist();
    closeModal();
    showToast(isEdit ? 'Lesson updated.' : 'Custom lesson added!', 'success');
    if (activeDrawerLessonId && isEdit) openLessonDrawer(existing.id);
    renderCurrentView();
  });
}

function openMaterialFormModal(existing = null, defaultType = 'Link / Web') {
  const isEdit = Boolean(existing);
  const matType = existing?.type || defaultType;

  openModal(
    `
    <div class="modal-head">
      <h3>${isEdit ? 'Edit Material' : matType === 'Note / Markdown' ? 'New Markdown Study Note' : 'Add Learning Material'}</h3>
      <button class="icon-btn" id="close-modal-btn">✕</button>
    </div>
    <form class="form-grid" id="material-form">
      <div class="field">
        <label>Title</label>
        <input type="text" class="input" name="title" value="${escapeHtml(existing?.title || '')}" placeholder="e.g., Beijing Business Trip Phrases" required />
      </div>
      <div class="form-row-2">
        <div class="field">
          <label>Type</label>
          <select class="select" name="type" id="mat-type-select" ${matType === 'Uploaded File' ? 'disabled' : ''}>
            ${['Link / Web', 'Note / Markdown', 'App / Tool', 'Book / Reader', 'Podcast / Audio', 'Video', ...(matType === 'Uploaded File' ? ['Uploaded File'] : [])]
              .map((t) => `<option value="${t}" ${matType === t ? 'selected' : ''}>${t}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label>Phase</label>
          <select class="select" name="phaseId">
            ${state.phases.map((p) => `<option value="${p.id}" ${(existing?.phaseId || state.profile.activePhaseId) === p.id ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field" id="mat-url-field" style="${matType === 'Note / Markdown' || matType === 'Uploaded File' ? 'display:none;' : ''}">
        <label>URL (https://...)</label>
        <input type="url" class="input" name="url" value="${escapeHtml(existing?.url || '')}" placeholder="https://..." />
      </div>
      <div class="field">
        <label>Focus Tags (comma separated)</label>
        <input type="text" class="input" name="tags" value="${escapeHtml((existing?.tags || ['Everyday']).join(', '))}" />
      </div>
      <div class="field">
        <label>Short Description / Notes</label>
        <input type="text" class="input" name="notes" value="${escapeHtml(existing?.notes || '')}" placeholder="Why this resource is useful or when to use it" />
      </div>
      <div class="field" id="mat-content-field" style="${matType === 'Note / Markdown' ? '' : 'display:none;'}">
        <label>Markdown Content</label>
        <textarea class="textarea" name="content" rows="9" placeholder="# Topic&#10;- Key phrases...">${escapeHtml(existing?.content || '')}</textarea>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" id="cancel-modal-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Save to Vault'}</button>
      </div>
    </form>
  `,
    { wide: matType === 'Note / Markdown' }
  );

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('cancel-modal-btn')?.addEventListener('click', closeModal);

  document.getElementById('mat-type-select')?.addEventListener('change', (e) => {
    const val = e.target.value;
    document.getElementById('mat-url-field').style.display = val === 'Note / Markdown' ? 'none' : '';
    document.getElementById('mat-content-field').style.display = val === 'Note / Markdown' ? '' : 'none';
  });

  document.getElementById('material-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const chosenType = matType === 'Uploaded File' ? 'Uploaded File' : String(fd.get('type'));
    const tags = String(fd.get('tags') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (isEdit) {
      existing.title = String(fd.get('title')).trim();
      existing.type = chosenType;
      existing.phaseId = fd.get('phaseId');
      existing.url = String(fd.get('url') || '').trim();
      existing.tags = tags;
      existing.notes = String(fd.get('notes') || '').trim();
      existing.content = String(fd.get('content') || '');
    } else {
      state.materials.unshift({
        id: uid('mat'),
        title: String(fd.get('title')).trim(),
        type: chosenType,
        phaseId: fd.get('phaseId'),
        url: String(fd.get('url') || '').trim(),
        tags,
        favorite: false,
        notes: String(fd.get('notes') || '').trim(),
        content: String(fd.get('content') || ''),
        fileId: null,
        createdAt: new Date().toISOString(),
      });
    }

    await persist();
    closeModal();
    showToast(isEdit ? 'Material updated.' : 'Saved to Materials Vault!', 'success');
    renderCurrentView();
  });
}

async function openMaterialPreviewModal(matId) {
  const m = state.materials.find((item) => item.id === matId);
  if (!m) return;

  if (m.type === 'Note / Markdown') {
    openModal(
      `
      <div class="modal-head">
        <div>
          <h3>${escapeHtml(m.title)}</h3>
          <div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(m.notes || 'Markdown Note')}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-sm" id="preview-edit-note-btn">Edit Note</button>
          <button class="icon-btn" id="close-modal-btn">✕</button>
        </div>
      </div>
      <div class="md-prose" style="padding:4px 2px;">${renderMarkdown(m.content || '_Empty note._')}</div>
    `,
      { wide: true }
    );
    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    document.getElementById('preview-edit-note-btn')?.addEventListener('click', () => {
      closeModal();
      openMaterialFormModal(m);
    });
    return;
  }

  if (m.type === 'Uploaded File' && m.fileId) {
    const record = await getFileRecord(m.fileId);
    if (!record || !record.blob) {
      showToast('File binary not found locally. If synced to GitHub, click Pull in GitHub Sync.', 'error');
      return;
    }

    const url = URL.createObjectURL(record.blob);
    activePreviewObjectUrl = url;
    const mime = record.mimeType || '';
    const nameLower = (record.name || '').toLowerCase();

    let bodyHtml = '';
    if (mime.includes('pdf') || nameLower.endsWith('.pdf')) {
      bodyHtml = `<iframe class="preview-frame" src="${url}" title="${escapeHtml(m.title)}"></iframe>`;
    } else if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/.test(nameLower)) {
      bodyHtml = `<img class="preview-img" src="${url}" alt="${escapeHtml(m.title)}" />`;
    } else if (mime.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|aac)$/.test(nameLower)) {
      bodyHtml = `<div class="card" style="text-align:center;padding:30px;"><audio controls src="${url}" style="width:100%;max-width:520px;"></audio></div>`;
    } else if (mime.startsWith('text/') || /\.(md|txt|csv|json)$/.test(nameLower)) {
      const txt = await record.blob.text();
      bodyHtml = nameLower.endsWith('.md')
        ? `<div class="md-prose card">${renderMarkdown(txt)}</div>`
        : `<pre style="background:var(--bg-subtle);padding:14px;border-radius:var(--radius-sm);overflow:auto;max-height:60vh;font-family:var(--font-mono);font-size:12.5px;">${escapeHtml(txt)}</pre>`;
    } else {
      bodyHtml = `<div class="empty-state">Preview is not supported for <strong>${escapeHtml(record.name)}</strong> (${formatBytes(record.size)}). Use the Download button above to open it locally.</div>`;
    }

    openModal(
      `
      <div class="modal-head">
        <div>
          <h3>${escapeHtml(m.title)}</h3>
          <div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(record.name)} · ${formatBytes(record.size)}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <a class="btn btn-sm btn-primary" href="${url}" download="${escapeHtml(record.name)}">Download ↓</a>
          <button class="icon-btn" id="close-modal-btn">✕</button>
        </div>
      </div>
      ${bodyHtml}
    `,
      { wide: true }
    );
    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  }
}

function openVocabFormModal(existing = null) {
  const isEdit = Boolean(existing);
  openModal(`
    <div class="modal-head">
      <h3>${isEdit ? 'Edit Word' : 'Add Vocabulary Word'}</h3>
      <button class="icon-btn" id="close-modal-btn">✕</button>
    </div>
    <form class="form-grid" id="vocab-form">
      <div class="form-row-2">
        <div class="field">
          <label>Simplified Hanzi</label>
          <input type="text" class="input" name="hanzi" value="${escapeHtml(existing?.hanzi || '')}" placeholder="e.g., 方案" required />
        </div>
        <div class="field">
          <label>Pinyin</label>
          <input type="text" class="input" name="pinyin" value="${escapeHtml(existing?.pinyin || '')}" placeholder="e.g., fāng'àn" required />
        </div>
      </div>
      <div class="form-row-2">
        <div class="field">
          <label>English Meaning</label>
          <input type="text" class="input" name="meaning" value="${escapeHtml(existing?.meaning || '')}" placeholder="Plan / Proposal" required />
        </div>
        <div class="field">
          <label>Tone Pattern (optional)</label>
          <input type="text" class="input" name="tones" value="${escapeHtml(existing?.tones || '')}" placeholder="e.g., 1+4" />
        </div>
      </div>
      <div class="form-row-2">
        <div class="field">
          <label>Category</label>
          <select class="select" name="category">
            ${['Everyday', 'Travel', 'Work', 'Business/Tech']
              .map((c) => `<option value="${c}" ${(existing?.category || 'Everyday') === c ? 'selected' : ''}>${c}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label>Phase</label>
          <select class="select" name="phaseId">
            ${state.phases.map((p) => `<option value="${p.id}" ${(existing?.phaseId || state.profile.activePhaseId) === p.id ? 'selected' : ''}>${escapeHtml(p.code)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field">
        <label>Example Sentence (Hanzi)</label>
        <input type="text" class="input" name="example" value="${escapeHtml(existing?.example || '')}" placeholder="这个技术方案非常清晰。" />
      </div>
      <div class="field">
        <label>Example Translation (English)</label>
        <input type="text" class="input" name="exampleEn" value="${escapeHtml(existing?.exampleEn || '')}" placeholder="This technical proposal is very clear." />
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" id="cancel-modal-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Word' : 'Add to Bank'}</button>
      </div>
    </form>
  `);

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('cancel-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('vocab-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    if (isEdit) {
      existing.hanzi = String(fd.get('hanzi')).trim();
      existing.pinyin = String(fd.get('pinyin')).trim();
      existing.meaning = String(fd.get('meaning')).trim();
      existing.tones = String(fd.get('tones') || '').trim();
      existing.category = String(fd.get('category'));
      existing.phaseId = String(fd.get('phaseId'));
      existing.example = String(fd.get('example') || '').trim();
      existing.exampleEn = String(fd.get('exampleEn') || '').trim();
    } else {
      state.vocab.unshift({
        id: uid('v'),
        hanzi: String(fd.get('hanzi')).trim(),
        pinyin: String(fd.get('pinyin')).trim(),
        meaning: String(fd.get('meaning')).trim(),
        tones: String(fd.get('tones') || '').trim(),
        category: String(fd.get('category')),
        phaseId: String(fd.get('phaseId')),
        example: String(fd.get('example') || '').trim(),
        exampleEn: String(fd.get('exampleEn') || '').trim(),
        mastery: 0,
        nextReview: null,
      });
    }
    await persist();
    closeModal();
    showToast(isEdit ? 'Word updated.' : 'Added word to Vocab Bank!', 'success');
    renderCurrentView();
  });
}

// ---------- GitHub Sync Modal ----------

function openGitHubSyncModal() {
  const cfg = loadSyncConfig();
  const configured = isSyncConfigured(cfg);

  openModal(
    `
    <div class="modal-head">
      <h3>GitHub Repository Sync</h3>
      <button class="icon-btn" id="close-modal-btn">✕</button>
    </div>

    <div class="callout" style="margin-bottom:14px;">
      <strong>Sync across laptop, phone &amp; work devices using GitHub as your backend.</strong><br/>
      Your lessons, notes, streak, vocabulary, and uploaded files (≤ 12 MB/file) sync into <code>data/progress.json</code> and <code>data/materials/</code> inside <em>any</em> public or <strong>private</strong> GitHub repo.<br/>
      <strong>Privacy tip:</strong> Create a separate private repo (e.g. <code>mandarin-mastery-data</code>) and a Fine-Grained Personal Access Token with <code>Contents: Read and write</code> scoped only to that repo. Your token stays strictly inside this browser's localStorage and is never uploaded.
    </div>

    <form class="form-grid" id="github-sync-form">
      <div class="form-row-2">
        <div class="field">
          <label>GitHub Username / Owner</label>
          <input type="text" class="input" name="owner" value="${escapeHtml(cfg.owner)}" placeholder="e.g., yoshuap" required />
        </div>
        <div class="field">
          <label>Repository Name (Public or Private)</label>
          <input type="text" class="input" name="repo" value="${escapeHtml(cfg.repo)}" placeholder="e.g., mandarin-mastery-data" required />
        </div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label>Branch</label>
          <input type="text" class="input" name="branch" value="${escapeHtml(cfg.branch || 'main')}" required />
        </div>
        <div class="field">
          <label>Progress File Path</label>
          <input type="text" class="input" name="dataPath" value="${escapeHtml(cfg.dataPath || 'data/progress.json')}" required />
        </div>
      </div>

      <div class="field">
        <label>Fine-Grained Personal Access Token (Contents: Read &amp; Write)</label>
        <input type="password" class="input" name="token" value="${escapeHtml(cfg.token)}" placeholder="github_pat_..." required />
        <span class="field-hint">Stored locally in this browser only — never pushed to GitHub or exported in backups.</span>
      </div>

      <label class="checklist-item" style="margin-top:2px;">
        <input type="checkbox" name="autoSync" ${cfg.autoSync ? 'checked' : ''} />
        <span>Auto-push changes to GitHub after edits (4-second debounce)</span>
      </label>

      <div id="sync-status-box" style="font-size:12.5px;color:var(--ink-secondary);padding:8px 10px;background:var(--bg-subtle);border-radius:var(--radius-sm);">
        ${
          cfg.lastSyncAt
            ? `Last ${escapeHtml(cfg.lastSyncDirection || 'sync')}: <strong>${new Date(cfg.lastSyncAt).toLocaleString()}</strong>`
            : 'Not synced yet. Save &amp; Test Connection, then click Push to GitHub.'
        }
      </div>

      <div class="modal-footer" style="justify-content:space-between;flex-wrap:wrap;">
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm" id="sync-test-btn">Test Connection</button>
          ${configured ? `<button type="button" class="btn btn-sm btn-danger" id="sync-disconnect-btn">Disconnect</button>` : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="submit" class="btn btn-sm">Save Config</button>
          <button type="button" class="btn btn-sm" id="sync-pull-btn">Pull ↓</button>
          <button type="button" class="btn btn-sm btn-primary" id="sync-push-btn">Push ↑</button>
        </div>
      </div>
    </form>
  `,
    { wide: true }
  );

  const readFormCfg = () => {
    const form = document.getElementById('github-sync-form');
    const fd = new FormData(form);
    const current = loadSyncConfig();
    return saveSyncConfig({
      ...current,
      owner: String(fd.get('owner') || '').trim(),
      repo: String(fd.get('repo') || '').trim(),
      branch: String(fd.get('branch') || 'main').trim() || 'main',
      dataPath: String(fd.get('dataPath') || 'data/progress.json').trim() || 'data/progress.json',
      token: String(fd.get('token') || '').trim(),
      autoSync: Boolean(fd.get('autoSync')),
    });
  };

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);

  document.getElementById('github-sync-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    readFormCfg();
    updateSyncIndicators();
    showToast('GitHub Sync settings saved!', 'success');
  });

  document.getElementById('sync-test-btn')?.addEventListener('click', async () => {
    const box = document.getElementById('sync-status-box');
    try {
      const c = readFormCfg();
      if (box) box.textContent = 'Testing GitHub API connection...';
      const info = await testGitHubConnection(c);
      updateSyncIndicators();
      if (box) {
        box.innerHTML = `Connected to <strong>${escapeHtml(info.fullName)}</strong> (${info.isPrivate ? 'Private' : 'Public'} repo · branch <code>${escapeHtml(info.defaultBranch)}</code>) ✓`;
      }
      showToast(`Connected to ${info.fullName}!`, 'success');
    } catch (err) {
      if (box) box.textContent = `Connection failed: ${err.message}`;
      showToast(`GitHub connection failed: ${err.message}`, 'error');
    }
  });

  document.getElementById('sync-push-btn')?.addEventListener('click', async () => {
    readFormCfg();
    await runGitHubPush({ silent: false });
    const box = document.getElementById('sync-status-box');
    const latest = loadSyncConfig();
    if (box && latest.lastSyncAt) {
      box.innerHTML = `Pushed successfully at <strong>${new Date(latest.lastSyncAt).toLocaleString()}</strong> ✓`;
    }
  });

  document.getElementById('sync-pull-btn')?.addEventListener('click', async () => {
    readFormCfg();
    await runGitHubPull();
    closeModal();
  });

  document.getElementById('sync-disconnect-btn')?.addEventListener('click', () => {
    saveSyncConfig({
      owner: '',
      repo: '',
      branch: 'main',
      dataPath: 'data/progress.json',
      materialsDir: 'data/materials',
      token: '',
      autoSync: false,
      lastSyncAt: null,
      lastSyncDirection: null,
    });
    updateSyncIndicators();
    closeModal();
    showToast('Disconnected GitHub Sync. Local data stays safe in IndexedDB.');
  });
}

async function runGitHubPush({ silent = false } = {}) {
  const cfg = loadSyncConfig();
  if (!isSyncConfigured(cfg)) {
    if (!silent) showToast('Configure GitHub owner, repo, and token first.', 'error');
    return;
  }
  if (isSyncing) return;
  isSyncing = true;
  updateSyncIndicators();

  try {
    const files = await listAllFileRecords();
    const res = await pushStateToGitHub(state, files, cfg);
    if (!silent) {
      const fileNote = res.syncedFiles.length ? ` (+${res.syncedFiles.length} uploaded files)` : '';
      const skipNote = res.skippedFiles.length ? ` · Skipped: ${res.skippedFiles.join(', ')}` : '';
      showToast(`Synced to GitHub${fileNote}!${skipNote}`, 'success');
    }
  } catch (err) {
    showToast(`GitHub push failed: ${err.message}`, 'error');
  } finally {
    isSyncing = false;
    updateSyncIndicators();
  }
}

async function runGitHubPull() {
  const cfg = loadSyncConfig();
  if (!isSyncConfigured(cfg)) {
    showToast('Configure GitHub owner, repo, and token first.', 'error');
    return;
  }
  if (isSyncing) return;
  isSyncing = true;
  updateSyncIndicators();

  try {
    const localFiles = await listAllFileRecords();
    const map = new Map(localFiles.map((f) => [f.id, f]));
    const res = await pullStateFromGitHub(map, cfg);

    for (const fileRec of res.downloadedFiles) {
      await saveFileRecord(fileRec);
    }

    state = res.state;
    await saveAppState(state);
    applyTheme(state.profile?.theme || 'light');
    updateSidebarCounters();
    renderCurrentView();
    const dlMsg = res.downloadedFiles.length ? ` (+${res.downloadedFiles.length} material files)` : '';
    showToast(`Pulled latest progress from GitHub${dlMsg}!`, 'success');
  } catch (err) {
    showToast(`GitHub pull failed: ${err.message}`, 'error');
  } finally {
    isSyncing = false;
    updateSyncIndicators();
  }
}

// ---------- Settings & Local Backup Modal ----------

function openSettingsModal() {
  openModal(`
    <div class="modal-head">
      <h3>Settings &amp; Local Backup</h3>
      <button class="icon-btn" id="close-modal-btn">✕</button>
    </div>

    <form class="form-grid" id="settings-form">
      <div class="form-row-2">
        <div class="field">
          <label>Daily Study Goal (minutes)</label>
          <input type="number" class="input" name="dailyGoalMin" min="5" max="240" value="${state.profile.dailyGoalMin || 30}" />
        </div>
        <div class="field">
          <label>Active Learning Phase</label>
          <select class="select" name="activePhaseId">
            ${state.phases.map((p) => `<option value="${p.id}" ${p.id === state.profile.activePhaseId ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:6px;">
        <button type="submit" class="btn btn-primary">Save Preferences</button>
      </div>
    </form>

    <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:10px;">
      <div style="font-size:12.5px;font-weight:700;text-transform:uppercase;color:var(--ink-muted);">Data Portability (Offline JSON Snapshot)</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-sm" id="export-json-btn">Export JSON Backup ↓</button>
        <button class="btn btn-sm" id="import-json-btn">Import JSON Backup ↑</button>
        <input type="file" id="import-json-input" accept="application/json" class="hidden" />
        <button class="btn btn-sm btn-danger" id="reset-all-btn" style="margin-left:auto;">Reset Starter Data</button>
      </div>
    </div>
  `);

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);

  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.profile.dailyGoalMin = Number(fd.get('dailyGoalMin')) || 30;
    state.profile.activePhaseId = String(fd.get('activePhaseId'));
    scheduleStageId = stageIdForPhase(state.profile.activePhaseId);
    resetTimerToSegment(-1);
    await persist();
    closeModal();
    showToast('Preferences saved!', 'success');
    renderCurrentView();
  });

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const payload = JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), state }, null, 2);
    downloadBlob(new Blob([payload], { type: 'application/json' }), `hanzipath-backup-${todayIso()}.json`);
    showToast('Downloaded JSON backup!', 'success');
  });

  const importInput = document.getElementById('import-json-input');
  document.getElementById('import-json-btn')?.addEventListener('click', () => importInput?.click());
  importInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const nextState = parsed.state || parsed;
      if (!nextState.phases || !nextState.lessons) throw new Error('Invalid backup file.');
      state = nextState;
      await persist();
      applyTheme(state.profile?.theme || 'light');
      closeModal();
      showToast('Backup restored successfully!', 'success');
      renderCurrentView();
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error');
    }
  });

  document.getElementById('reset-all-btn')?.addEventListener('click', async () => {
    if (!confirm('Reset all local progress, custom lessons, and uploaded files back to the starter curriculum?')) return;
    await clearAllStorage();
    state = createInitialState();
    await persist({ triggerAutoSync: false });
    applyTheme(state.profile.theme);
    resetTimerToSegment(-1);
    closeModal();
    showToast('Reset back to starter curriculum.');
    renderCurrentView();
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function migrateStateIfNeeded(saved) {
  if (!saved || (saved.curriculumVersion || 1) >= CURRICULUM_VERSION) {
    return false;
  }
  const seedLessonMap = new Map(INITIAL_LESSONS.map((l) => [l.id, l]));
  for (const lesson of saved.lessons || []) {
    const fresh = seedLessonMap.get(lesson.id);
    if (!fresh) continue;
    // Upgrade default lesson guides & attach inline audio vocab/tone bars without touching user notes or status
    if (fresh.guide && !(lesson.guide || '').includes('](https://')) {
      lesson.guide = fresh.guide;
    }
    if (fresh.vocabIds && !lesson.vocabIds) {
      lesson.vocabIds = [...fresh.vocabIds];
    }
    if (fresh.showToneQuickBar && !lesson.showToneQuickBar) {
      lesson.showToneQuickBar = true;
    }
  }
  saved.curriculumVersion = CURRICULUM_VERSION;
  return true;
}

// ---------- Bootstrap ----------

async function init() {
  const saved = await loadAppState();
  if (saved && saved.phases && saved.lessons) {
    state = saved;
    if (migrateStateIfNeeded(state)) {
      await saveAppState(state);
    }
  } else {
    state = createInitialState();
    await saveAppState(state);
  }

  selectedPhaseFilter = state.profile.activePhaseId || 'phase-0';
  scheduleStageId = stageIdForPhase(selectedPhaseFilter);
  applyTheme(state.profile.theme || 'light');
  resetTimerToSegment(-1);
  updateSidebarCounters();
  updateSyncIndicators();

  // Sidebar navigation
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.view));
  });

  // Mobile sidebar toggle
  document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('open');
    document.getElementById('sidebar-backdrop')?.classList.toggle('open');
  });
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  // Footer controls
  document.getElementById('sidebar-sync-card')?.addEventListener('click', openGitHubSyncModal);
  document.getElementById('mobile-sync-btn')?.addEventListener('click', openGitHubSyncModal);
  document.getElementById('open-settings-btn')?.addEventListener('click', openSettingsModal);

  document.getElementById('theme-toggle-btn')?.addEventListener('click', async () => {
    state.profile.theme = state.profile.theme === 'dark' ? 'light' : 'dark';
    applyTheme(state.profile.theme);
    await persist({ triggerAutoSync: false });
  });

  // Overlay click-outside close
  document.getElementById('drawer-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'drawer-overlay') closeLessonDrawer();
  });
  document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-overlay') closeModal();
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!document.getElementById('modal-overlay').classList.contains('hidden')) closeModal();
      else if (!document.getElementById('drawer-overlay').classList.contains('hidden')) closeLessonDrawer();
    }

    // Flashcard hotkeys (ignore when typing in an input)
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (currentView === 'vocab' && vocabSubtab === 'flashcards') {
      if (e.code === 'Space') {
        e.preventDefault();
        const deck = getFlashcardDeck();
        const card = deck[fcIndex];
        fcFlipped = !fcFlipped;
        if (fcFlipped && card) speakMandarin(card.hanzi);
        const sub = document.getElementById('vocab-subview');
        if (sub) renderFlashcardStudio(sub);
      } else if (fcFlipped && ['1', '2', '3'].includes(e.key)) {
        rateCurrentFlashcard(Number(e.key) - 1);
      }
    }
  });

  renderCurrentView();
}

init().catch((err) => {
  console.error('Failed to initialize HanziPath:', err);
  const main = document.getElementById('main-content');
  if (main) {
    main.innerHTML = `<div class="empty-state">Failed to start HanziPath: ${escapeHtml(err.message)}</div>`;
  }
});
