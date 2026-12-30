import {
  CURRICULUM_VERSION,
  INITIAL_LESSONS,
  INITIAL_MATERIALS,
  INITIAL_VOCAB,
  PHASES,
  TONE_PAIR_MATRIX,
  WEEKLY_SCHEDULES,
  createInitialState,
} from './seed-data.js';
import {
  PINYIN_GROUPS,
  EAR_TRAINER_MODES,
  CHARACTER_RADICALS,
  CHARACTER_ANATOMY,
  GRADED_STORIES,
  GRAMMAR_LIBRARY,
  TYPING_DRILLS,
} from './learning-content.js';
import {
  loadAppState,
  saveAppState,
  saveFileRecord,
  getFileRecord,
  deleteFileRecord,
  clearAllStorage,
  formatBytes,
} from './db.js';
import {
  SUPABASE_URL,
  getSessionUser,
  signUpEmail,
  signInEmail,
  signOutCloud,
  onAuthChange,
  pullWorkspaceFromSupabase,
  pushWorkspaceToSupabase,
  uploadFileToSupabaseStorage,
  downloadFileFromSupabaseStorage,
  deleteFileFromSupabaseStorage,
  subscribeRealtimeWorkspace,
  unsubscribeRealtime,
} from './supabase-sync.js';
import { speakMandarin, isSpeechSupported } from './speech.js';
import { escapeHtml, renderMarkdown, toggleMarkdownCheckbox } from './markdown.js';

// ---------- Runtime State ----------
let state = null;
let currentView = 'dashboard';
let selectedPhaseFilter = 'phase-0';
let lessonSearch = '';
let lessonStatusFilter = 'all';
let lessonTagFilter = 'all';

// Stories & Grammar view state
let storiesSubtab = 'stories'; // 'stories' | 'grammar'
let selectedStoryId = GRADED_STORIES[0].id;
let storyShowPinyin = true;
let storyShowEnglish = true;
let storyQuizAnswers = {};
let grammarSearch = '';
let grammarPhaseFilter = 'all';

// Practice Studio view state
let practiceSubtab = 'pinyin'; // 'pinyin' | 'ear' | 'characters' | 'vocab' | 'flashcards' | 'typing'
let pinyinSlowMode = false;
let toneSlowMode = false;

// Ear Trainer state
let earMode = 'single_tones'; // 'single_tones' | 'tone_pairs' | 'pinyin_traps'
let earCurrentItem = null;
let earAnswered = null;
let earStats = { correct: 0, total: 0, streak: 0 };

// Character Explorer state
let charViewMode = 'anatomy'; // 'anatomy' | 'radicals'
let charSearch = '';

// Vocab & Flashcard state
let vocabSearch = '';
let vocabCategoryFilter = 'all';
let vocabShowPinyin = true;
let fcDeckFilter = 'all';
let fcIndex = 0;
let fcFlipped = false;
let fcShowFrontPinyin = false;

// Typing & Voice Shadowing state
let typingIndex = 0;
let typingResult = null;
let shadowSentenceIdx = 0;
let mediaRecorder = null;
let recordingChunks = [];
let isRecordingVoice = false;
let lastRecordingUrl = null;

// Vault state
let vaultSearch = '';
let vaultPhaseFilter = 'all';
let vaultTypeFilter = 'all';
let vaultTagFilter = 'all';
let vaultFavoritesOnly = false;

// Schedule state
let scheduleStageId = 'stage-a';

// Study Timer state
let timerState = {
  segmentIndex: -1,
  totalSeconds: 30 * 60,
  remainingSeconds: 30 * 60,
  running: false,
  intervalId: null,
  elapsedSecondsThisRun: 0,
};

// Cloud & Modal state
let cloudUser = null;
let cloudSyncStatus = 'local'; // 'local' | 'synced' | 'syncing' | 'error'
let cloudSyncTimer = null;
let activeDrawerLessonId = null;
let activePreviewObjectUrl = null;

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHADOW_PROMPTS = [
  { zh: '你好！请问，这里有咖啡吗？', py: 'Ní hǎo! Qǐngwèn, zhèlǐ yǒu kāfēi ma?', en: 'Hello! Excuse me, do you have coffee here?' },
  { zh: '我要一杯冰美式，少冰不加糖。', py: 'Wǒ yào yì bēi bīng měishì, shǎobīng bù jiātáng.', en: 'I’d like an iced Americano, less ice, no sugar.' },
  { zh: '不好意思，能说慢一点吗？', py: 'Bù hǎoyìsi, néng shuō màn yìdiǎn ma?', en: 'Sorry, could you speak a little slower?' },
  { zh: '师傅，麻烦去这个地址。', py: 'Shīfu, máfan qù zhège dìzhǐ.', en: 'Driver, please go to this address.' },
  { zh: '收到！后端接口已经测试完成了。', py: 'Shōudào! Hòuduān jiēkǒu yǐjīng cèshì wánchéng le.', en: 'Got it! Backend APIs have finished testing.' },
  { zh: '方便的话，我们下午三点对齐一下进度。', py: 'Fāngbiàn de huà, wǒmen xiàwǔ sān diǎn duìqí yíxià jìndù.', en: 'If convenient, let’s align on progress at 3 PM.' },
  { zh: '唯有持续积累，方能行稳致远。', py: 'Wéiyǒu chíxù jīlěi, fāngnéng xíngwěnzhìyuǎn.', en: 'Only through sustained accumulation can one progress steadily and go far.' },
];

// ---------- Utilities ----------

function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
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
    // ignore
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

async function persist({ syncCloud = true } = {}) {
  await saveAppState(state);
  updateSidebarCounters();
  if (syncCloud && cloudUser) {
    scheduleCloudPush();
  }
}

function scheduleCloudPush() {
  if (!cloudUser) return;
  if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
  cloudSyncStatus = 'syncing';
  updateCloudIndicators();
  cloudSyncTimer = setTimeout(async () => {
    try {
      await pushWorkspaceToSupabase(cloudUser.id, state);
      cloudSyncStatus = 'synced';
    } catch (err) {
      cloudSyncStatus = 'error';
      console.error('Supabase sync error:', err);
      showToast(`Cloud sync failed: ${err.message}`, 'error');
    } finally {
      updateCloudIndicators();
    }
  }, 900);
}

async function connectCloudSession(user, { showWelcome = false } = {}) {
  cloudUser = user;
  if (!user) {
    cloudSyncStatus = 'local';
    await unsubscribeRealtime();
    updateCloudIndicators();
    return;
  }

  cloudSyncStatus = 'syncing';
  updateCloudIndicators();

  try {
    const remote = await pullWorkspaceFromSupabase(user.id);
    if (remote && remote.lessons && remote.lessons.length > 0) {
      state = remote;
      migrateStateIfNeeded(state);
      await saveAppState(state);
      applyTheme(state.profile?.theme || 'light');
      updateSidebarCounters();
      renderCurrentView();
      if (showWelcome) showToast('Signed in! Loaded your synced Mandarin workspace.', 'success');
    } else {
      await pushWorkspaceToSupabase(user.id, state);
      if (showWelcome) showToast('Signed in! Uploaded your workspace to Supabase Realtime.', 'success');
    }

    cloudSyncStatus = 'synced';
    updateCloudIndicators();

    await subscribeRealtimeWorkspace(user.id, async () => {
      try {
        const fresh = await pullWorkspaceFromSupabase(user.id);
        if (fresh && fresh.lessons) {
          state = fresh;
          migrateStateIfNeeded(state);
          await saveAppState(state);
          updateSidebarCounters();
          renderCurrentView();
          if (activeDrawerLessonId) openLessonDrawer(activeDrawerLessonId);
        }
      } catch (err) {
        console.warn('Realtime refresh skipped:', err);
      }
    });
  } catch (err) {
    cloudSyncStatus = 'error';
    updateCloudIndicators();
    showToast(`Supabase sync error: ${err.message}`, 'error');
  }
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
  if (!dates.has(todayIso())) cursor.setDate(cursor.getDate() - 1);
  while (true) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (dates.has(key)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else break;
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

// ---------- Theme & Chrome ----------

function applyTheme(theme) {
  const mode = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', mode);
  const label = document.getElementById('theme-toggle-label');
  if (label) label.textContent = mode === 'dark' ? 'Light' : 'Dark';
}

function updateSidebarCounters() {
  const done = state.lessons.filter((l) => l.status === 'completed').length;
  const total = state.lessons.length;
  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };
  setTxt('nav-lessons-count', `${done}/${total}`);
  setTxt('nav-stories-count', String(GRADED_STORIES.length));
  setTxt('nav-vault-count', String(state.materials.length));
  setTxt('nav-vocab-count', String(state.vocab.length));
  setTxt('brand-meta', `${state.profile.script} · ${state.profile.dailyGoalMin}m/day`);
}

function updateCloudIndicators() {
  const dots = [document.getElementById('sidebar-sync-dot'), document.getElementById('mobile-sync-dot')];
  dots.forEach((dot) => {
    if (!dot) return;
    dot.className = 'sync-dot';
    if (cloudSyncStatus === 'syncing') dot.classList.add('syncing');
    else if (cloudUser && cloudSyncStatus === 'synced') dot.classList.add('connected');
  });

  const titleEl = document.getElementById('sidebar-sync-title');
  const subEl = document.getElementById('sidebar-sync-sub');
  if (!titleEl || !subEl) return;

  if (cloudSyncStatus === 'syncing') {
    titleEl.textContent = 'Supabase Syncing...';
    subEl.textContent = cloudUser?.email || 'Updating cloud DB';
  } else if (cloudUser) {
    titleEl.textContent = 'Supabase Realtime ✓';
    subEl.textContent = cloudUser.email;
  } else {
    titleEl.textContent = 'Supabase Cloud';
    subEl.textContent = 'Local mode · Sign in to sync';
  }
}

// ---------- Timer Engine ----------

function resetTimerToSegment(segIdx) {
  stopTimerInterval();
  const phase = getActivePhase();
  timerState.segmentIndex = segIdx;
  const mins = segIdx === -1 ? state.profile.dailyGoalMin || 30 : phase.timerSplits[segIdx]?.minutes || 10;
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
    if (timerState.remainingSeconds <= 0) timerState.remainingSeconds = timerState.totalSeconds;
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
  if (!clockEl) return;
  clockEl.textContent = formatClock(timerState.remainingSeconds);

  const toggleEl = document.getElementById('timer-toggle-btn');
  if (toggleEl) {
    toggleEl.textContent = timerState.running ? 'Pause' : timerState.elapsedSecondsThisRun > 0 ? 'Resume' : 'Start Timer';
  }
  const barEl = document.getElementById('timer-progress-bar');
  if (barEl) {
    const pct = timerState.totalSeconds > 0 ? ((timerState.totalSeconds - timerState.remainingSeconds) / timerState.totalSeconds) * 100 : 0;
    barEl.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }
  const labelEl = document.getElementById('timer-phase-label');
  if (labelEl) {
    const phase = getActivePhase();
    labelEl.textContent =
      timerState.segmentIndex === -1
        ? `Full ${state.profile.dailyGoalMin}-minute daily session (${phase.code})`
        : `Segment ${timerState.segmentIndex + 1}: ${phase.timerSplits[timerState.segmentIndex]?.label || ''}`;
  }
  document.querySelectorAll('.segment-pill').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.seg) === timerState.segmentIndex);
  });
}

// ---------- Navigation ----------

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
  else if (currentView === 'stories') renderStoriesAndGrammarView(main);
  else if (currentView === 'vocab') renderPracticeStudioView(main);
  else if (currentView === 'vault') renderVaultView(main);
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

  const nextLesson =
    state.lessons.find((l) => l.phaseId === activePhase.id && l.status === 'in_progress') ||
    state.lessons.find((l) => l.phaseId === activePhase.id && l.status === 'not_started') ||
    state.lessons.find((l) => l.status !== 'completed') ||
    state.lessons[0];

  const stage = WEEKLY_SCHEDULES[stageIdForPhase(activePhase.id)] || WEEKLY_SCHEDULES['stage-a'];
  const weekdayName = DAY_NAMES[new Date().getDay()];
  const todayPlan = stage.days.find((d) => d.day === weekdayName) || stage.days[0];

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
      cells.push(`<div class="heatmap-cell ${lvl} ${iso === todayStr ? 'today' : ''}" title="${iso}: ${mins} min"></div>`);
    }
    heatmapCols.push(`<div class="heatmap-col">${cells.join('')}</div>`);
  }

  const recentLogs = [...state.studyLogs]
    .sort((a, b) => (b.createdAt || b.date).localeCompare(a.createdAt || a.date))
    .slice(0, 6);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Today's Mandarin Studio</h1>
        <p class="page-subtitle">
          100% Self-Contained Platform · Active Focus: <strong>${escapeHtml(activePhase.code)} — ${escapeHtml(activePhase.title)}</strong> (${escapeHtml(activePhase.hsk)})
        </p>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" id="dash-log-btn">+ Log Study Session</button>
        <button class="btn" id="dash-cloud-btn">${cloudUser ? 'Supabase Realtime ✓' : 'Sign In · Cloud Sync'}</button>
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
        <div class="stat-sub">${masteredVocab} mastered · ${GRADED_STORIES.length} built-in stories</div>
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
            .map((seg, i) => `<button class="segment-pill ${timerState.segmentIndex === i ? 'active' : ''}" data-seg="${i}">${seg.minutes}m · ${escapeHtml(seg.label)}</button>`)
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
            <h2 class="card-title">${escapeHtml(weekdayName)}'s Built-In 30-Min Plan</h2>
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
        <div style="margin-top:14px;display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-xs" id="dash-quick-pinyin">🔊 Pinyin Chart</button>
          <button class="btn btn-xs" id="dash-quick-ear">🎯 Ear Trainer</button>
          <button class="btn btn-xs" id="dash-quick-stories">📖 Graded Stories</button>
          <button class="btn btn-xs" id="dash-quick-typing">⌨️ Typing &amp; Voice</button>
        </div>
        ${
          nextLesson
            ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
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
            <p class="card-desc">Synced across devices when signed into Supabase Cloud.</p>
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
            <p class="card-desc">Log every completed 30-minute session.</p>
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
  document.getElementById('dash-cloud-btn')?.addEventListener('click', () => openCloudModal());
  document.getElementById('dash-view-schedule-btn')?.addEventListener('click', () => navigate('schedule'));
  document.getElementById('dash-quick-pinyin')?.addEventListener('click', () => { practiceSubtab = 'pinyin'; navigate('vocab'); });
  document.getElementById('dash-quick-ear')?.addEventListener('click', () => { practiceSubtab = 'ear'; navigate('vocab'); });
  document.getElementById('dash-quick-stories')?.addEventListener('click', () => { storiesSubtab = 'stories'; navigate('stories'); });
  document.getElementById('dash-quick-typing')?.addEventListener('click', () => { practiceSubtab = 'typing'; navigate('vocab'); });
  document.getElementById('dash-open-next-lesson')?.addEventListener('click', (e) => openLessonDrawer(e.currentTarget.dataset.lessonId));

  document.querySelectorAll('.segment-pill').forEach((btn) => {
    btn.addEventListener('click', () => resetTimerToSegment(Number(btn.dataset.seg)));
  });
  document.getElementById('timer-toggle-btn')?.addEventListener('click', toggleTimer);
  document.getElementById('timer-reset-btn')?.addEventListener('click', () => resetTimerToSegment(timerState.segmentIndex));
  document.getElementById('timer-log-now-btn')?.addEventListener('click', () => {
    const elapsedMins = Math.max(1, Math.round(timerState.elapsedSecondsThisRun / 60));
    openLogSessionModal(timerState.elapsedSecondsThisRun >= 60 ? elapsedMins : Math.round(timerState.totalSeconds / 60));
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
    showToast(`Logged ${state.profile.dailyGoalMin || 30} minutes!`, 'success');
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
      return pa !== pb ? pa - pb : (a.order || 0) - (b.order || 0);
    });

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Lessons &amp; Zero-to-Expert Roadmap</h1>
        <p class="page-subtitle">HSK 3.0 (Levels 1–9) · Every lesson launches directly into HanziPath’s built-in Pinyin, Ear Trainer, Stories, Grammar, and Vocab studios.</p>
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
        ? `<section class="phase-banner">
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
      <input type="search" class="input search-input" id="lesson-search" placeholder="Search lessons or notes..." value="${escapeHtml(lessonSearch)}" />
      <select class="select" id="lesson-status-filter">
        <option value="all" ${lessonStatusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
        <option value="not_started" ${lessonStatusFilter === 'not_started' ? 'selected' : ''}>Not Started</option>
        <option value="in_progress" ${lessonStatusFilter === 'in_progress' ? 'selected' : ''}>In Progress</option>
        <option value="completed" ${lessonStatusFilter === 'completed' ? 'selected' : ''}>Completed</option>
      </select>
      <select class="select" id="lesson-tag-filter">
        <option value="all" ${lessonTagFilter === 'all' ? 'selected' : ''}>All Focuses</option>
        <option value="Phonetics" ${lessonTagFilter === 'Phonetics' ? 'selected' : ''}>Phonetics</option>
        <option value="Everyday" ${lessonTagFilter === 'Everyday' ? 'selected' : ''}>Everyday</option>
        <option value="Travel" ${lessonTagFilter === 'Travel' ? 'selected' : ''}>Travel</option>
        <option value="Work" ${lessonTagFilter === 'Work' ? 'selected' : ''}>Work</option>
        <option value="Business/Tech" ${lessonTagFilter === 'Business/Tech' ? 'selected' : ''}>Business/Tech</option>
      </select>
    </div>

    ${
      filteredLessons.length === 0
        ? `<div class="empty-state">No lessons match your filter.</div>`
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
                        ${l.storyId ? `<span class="badge badge-jade">Built-In Story</span>` : ''}
                        ${l.userNotes?.trim() ? `<span class="badge">Has Notes</span>` : ''}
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

  document.getElementById('lesson-search')?.addEventListener('input', (e) => { lessonSearch = e.target.value; renderLessonsView(root); });
  document.getElementById('lesson-status-filter')?.addEventListener('change', (e) => { lessonStatusFilter = e.target.value; renderLessonsView(root); });
  document.getElementById('lesson-tag-filter')?.addEventListener('change', (e) => { lessonTagFilter = e.target.value; renderLessonsView(root); });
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

// ---------- Lesson Workspace Drawer (100% Built-In Materials & Practice) ----------

function openLessonDrawer(lessonId) {
  const lesson = state.lessons.find((l) => l.id === lessonId);
  if (!lesson) return;
  activeDrawerLessonId = lessonId;

  const overlay = document.getElementById('drawer-overlay');
  const panel = document.getElementById('drawer-panel');
  const ph = getPhaseById(lesson.phaseId);
  const linkedMaterials = (lesson.materialIds || []).map((id) => state.materials.find((m) => m.id === id)).filter(Boolean);
  const availableToLink = state.materials.filter((m) => !(lesson.materialIds || []).includes(m.id));
  const linkedStory = lesson.storyId ? GRADED_STORIES.find((s) => s.id === lesson.storyId) : null;

  const lessonVocab =
    lesson.vocabIds && lesson.vocabIds.length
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

      <!-- Built-In Materials & Direct Interactive Studio Launchers (Zero External Sites!) -->
      <div>
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--accent);margin-bottom:8px;">
          Built-In Study Resources &amp; Interactive Tools
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
          ${linkedStory ? `<button class="btn btn-sm btn-primary" id="drawer-open-story-btn">📖 Open Story: ${escapeHtml(linkedStory.title)}</button>` : ''}
          <button class="btn btn-sm ${lesson.labTab === 'pinyin' ? 'btn-primary' : ''}" id="drawer-open-pinyin-btn">🔊 Pinyin Chart</button>
          <button class="btn btn-sm ${lesson.labTab === 'ear' ? 'btn-primary' : ''}" id="drawer-open-ear-btn">🎯 Ear &amp; Tone Trainer</button>
          <button class="btn btn-sm ${lesson.labTab === 'characters' ? 'btn-primary' : ''}" id="drawer-open-chars-btn">字 Character Explorer</button>
          <button class="btn btn-sm" id="drawer-open-grammar-btn">📘 Grammar Handbook</button>
          <button class="btn btn-sm ${lesson.labTab === 'typing' ? 'btn-primary' : ''}" id="drawer-open-typing-btn">⌨️ Typing &amp; Voice</button>
          <button class="btn btn-sm ${lesson.labTab === 'flashcards' ? 'btn-primary' : ''}" id="drawer-open-fc-btn">🗂️ Flashcards</button>
        </div>

        ${
          linkedMaterials.length > 0
            ? `<div class="drawer-materials-grid">
                ${linkedMaterials
                  .map(
                    (m) => `
                  <div class="drawer-mat-chip">
                    <div style="min-width:0;flex:1;">
                      <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(m.title)}">${escapeHtml(m.title)}</div>
                      <div style="font-size:11.5px;color:var(--ink-muted);">${escapeHtml(m.type)}</div>
                    </div>
                    <div style="display:flex;gap:4px;flex-shrink:0;align-items:center;">
                      <button class="btn btn-xs btn-primary drawer-preview-mat-btn" data-mat-id="${m.id}">Read</button>
                      <button class="icon-btn drawer-unlink-mat-btn" data-mat-id="${m.id}" title="Unlink" style="padding:3px 5px;">✕</button>
                    </div>
                  </div>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        ${
          availableToLink.length > 0
            ? `<div style="display:flex;gap:6px;margin-top:8px;align-items:center;">
                <select class="select" id="drawer-link-material-select" style="padding:5px 9px;flex:1;font-size:12.5px;">
                  <option value="">+ Attach handbook, note, or uploaded file from Vault...</option>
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
              <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--ink-muted);margin-bottom:6px;">
                Lesson Guide (Click Checkboxes to Track)
              </div>
              <div class="md-prose card" id="drawer-lesson-guide" style="padding:16px 18px;">${renderMarkdown(lesson.guide, { interactiveChecks: true })}</div>
            </div>`
          : ''
      }

      ${
        lesson.showToneQuickBar
          ? `<div>
              <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--ink-muted);margin-bottom:8px;">
                Built-In Audio Practice: The 4 Tones + Neutral Tone (Click to Hear)
              </div>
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
                <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--ink-muted);">
                  Lesson Vocabulary Audio Cards (${lessonVocab.length} words)
                </div>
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
                        <button class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="0" style="padding:2px 6px;">🔊</button>
                        <button class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="1" style="padding:2px 6px;">🐢</button>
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
          <span style="font-size:11.5px;color:var(--ink-muted);" id="notes-save-indicator">${cloudUser ? 'Auto-saved to Supabase ✓' : 'Auto-saved locally'}</span>
        </div>
        <textarea class="textarea" id="drawer-notes-input" rows="5" placeholder="Practice typing nihao, qingwen, xiexie, or write your own Chinese sentences...">${escapeHtml(lesson.userNotes || '')}</textarea>
      </div>
    </div>
  `;

  overlay.classList.remove('hidden');
  overlay.setAttribute('aria-hidden', 'false');

  document.getElementById('close-drawer-btn')?.addEventListener('click', closeLessonDrawer);

  document.getElementById('drawer-open-story-btn')?.addEventListener('click', () => {
    selectedStoryId = linkedStory.id;
    storiesSubtab = 'stories';
    closeLessonDrawer();
    navigate('stories');
  });
  document.getElementById('drawer-open-pinyin-btn')?.addEventListener('click', () => { practiceSubtab = 'pinyin'; closeLessonDrawer(); navigate('vocab'); });
  document.getElementById('drawer-open-ear-btn')?.addEventListener('click', () => { practiceSubtab = 'ear'; closeLessonDrawer(); navigate('vocab'); });
  document.getElementById('drawer-open-chars-btn')?.addEventListener('click', () => { practiceSubtab = 'characters'; closeLessonDrawer(); navigate('vocab'); });
  document.getElementById('drawer-open-grammar-btn')?.addEventListener('click', () => { storiesSubtab = 'grammar'; grammarPhaseFilter = lesson.phaseId; closeLessonDrawer(); navigate('stories'); });
  document.getElementById('drawer-open-typing-btn')?.addEventListener('click', () => { practiceSubtab = 'typing'; closeLessonDrawer(); navigate('vocab'); });
  document.getElementById('drawer-open-fc-btn')?.addEventListener('click', () => { practiceSubtab = 'flashcards'; closeLessonDrawer(); navigate('vocab'); });

  panel.querySelectorAll('#drawer-lesson-guide .md-check-input').forEach((cb) => {
    cb.addEventListener('change', async () => {
      lesson.guide = toggleMarkdownCheckbox(lesson.guide || '', Number(cb.dataset.checkIndex));
      await persist();
      openLessonDrawer(lesson.id);
    });
  });

  bindSpeakButtons(panel);

  document.getElementById('drawer-status-select')?.addEventListener('change', async (e) => {
    lesson.status = e.target.value;
    lesson.completedAt = lesson.status === 'completed' ? new Date().toISOString() : null;
    await persist();
    showToast(`Lesson marked ${lesson.status.replace('_', ' ')}.`);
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
      if (ind) ind.textContent = cloudUser ? 'Synced to Supabase ✓' : 'Saved ✓';
    }, 450);
  });

  document.getElementById('drawer-edit-lesson-btn')?.addEventListener('click', () => openLessonFormModal(lesson));
  document.getElementById('drawer-delete-lesson-btn')?.addEventListener('click', async () => {
    if (!confirm(`Delete lesson "${lesson.title}"?`)) return;
    state.lessons = state.lessons.filter((l) => l.id !== lesson.id);
    await persist();
    closeLessonDrawer();
    showToast('Lesson deleted.');
    renderCurrentView();
  });

  document.getElementById('drawer-link-material-btn')?.addEventListener('click', async () => {
    const matId = document.getElementById('drawer-link-material-select')?.value;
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

// ---------- View 3: Stories & Grammar (100% Built-In) ----------

function renderStoriesAndGrammarView(root) {
  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Built-In Graded Stories &amp; Grammar</h1>
        <p class="page-subtitle">Original Simplified Mandarin readers, travel dialogues, workplace chats, AI essays, and A1–C2 grammar — all with native audio.</p>
      </div>
    </div>

    <div class="subtabs">
      <button class="subtab ${storiesSubtab === 'stories' ? 'active' : ''}" data-subtab="stories">Graded Stories &amp; Dialogues (${GRADED_STORIES.length})</button>
      <button class="subtab ${storiesSubtab === 'grammar' ? 'active' : ''}" data-subtab="grammar">Grammar Handbook (${GRAMMAR_LIBRARY.length} Units)</button>
    </div>

    <div id="stories-subview"></div>
  `;

  root.querySelectorAll('.subtab').forEach((btn) => {
    btn.addEventListener('click', () => {
      storiesSubtab = btn.dataset.subtab;
      renderStoriesAndGrammarView(root);
    });
  });

  const sub = document.getElementById('stories-subview');
  if (storiesSubtab === 'stories') renderStoriesReader(sub);
  else renderGrammarHandbook(sub);
}

function renderStoriesReader(container) {
  const story = GRADED_STORIES.find((s) => s.id === selectedStoryId) || GRADED_STORIES[0];

  container.innerHTML = `
    <div class="story-layout">
      <div class="story-list">
        ${GRADED_STORIES.map(
          (s) => `
          <button class="story-list-item ${s.id === story.id ? 'active' : ''}" data-story-id="${s.id}">
            <div style="display:flex;gap:5px;align-items:center;margin-bottom:4px;">
              <span class="badge badge-vermilion">${escapeHtml(s.level)}</span>
              <span class="badge ${tagBadgeClass(s.tag)}">${escapeHtml(s.tag)}</span>
            </div>
            <div style="font-family:var(--font-hanzi);font-weight:700;font-size:15.5px;">${escapeHtml(s.title)}</div>
            <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">${escapeHtml(s.titleEn)}</div>
          </button>`
        ).join('')}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;padding-bottom:14px;border-bottom:1px solid var(--border);margin-bottom:16px;">
          <div>
            <div style="display:flex;gap:6px;margin-bottom:6px;">
              <span class="badge badge-vermilion">${escapeHtml(story.level)}</span>
              <span class="badge ${tagBadgeClass(story.tag)}">${escapeHtml(story.tag)}</span>
            </div>
            <h2 style="margin:0;font-family:var(--font-hanzi);font-size:24px;">${escapeHtml(story.title)}</h2>
            <div style="font-size:14px;color:var(--ink-secondary);margin-top:2px;">${escapeHtml(story.titleEn)}</div>
            <p class="card-desc" style="margin-top:6px;">${escapeHtml(story.summary)}</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm btn-primary" id="story-play-all-btn">🔊 Play Full Story</button>
            <button class="btn btn-sm ${storyShowPinyin ? 'btn-jade' : ''}" id="story-toggle-py-btn">Pinyin: ${storyShowPinyin ? 'ON' : 'OFF'}</button>
            <button class="btn btn-sm ${storyShowEnglish ? 'btn-jade' : ''}" id="story-toggle-en-btn">English: ${storyShowEnglish ? 'ON' : 'OFF'}</button>
          </div>
        </div>

        <div>
          ${story.lines
            .map(
              (line, idx) => `
            <div class="story-line" id="story-line-${idx}">
              <div style="min-width:0;flex:1;">
                <div class="story-speaker">${escapeHtml(line.speaker)}</div>
                <div class="story-zh">${escapeHtml(line.zh)}</div>
                ${storyShowPinyin ? `<div class="story-py">${escapeHtml(line.py)}</div>` : ''}
                ${storyShowEnglish ? `<div class="story-en">${escapeHtml(line.en)}</div>` : ''}
              </div>
              <div class="speak-group" style="flex-shrink:0;">
                <button class="btn btn-xs speak-btn" data-text="${escapeHtml(line.zh)}" data-slow="0" title="Normal speed">🔊</button>
                <button class="btn btn-xs speak-btn" data-text="${escapeHtml(line.zh)}" data-slow="1" title="Slow speed">🐢</button>
              </div>
            </div>`
            )
            .join('')}
        </div>

        <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:var(--ink-muted);margin-bottom:8px;">Key Story Vocabulary (Tap + to Add to Your Vocab Bank)</div>
          <div class="drawer-vocab-grid">
            ${story.vocab
              .map((v, i) => {
                const alreadySaved = state.vocab.some((existing) => existing.hanzi === v.hanzi);
                return `
                  <div class="drawer-vocab-item">
                    <div class="drawer-vocab-head">
                      <span class="drawer-vocab-zh">${escapeHtml(v.hanzi)}</span>
                      <div class="speak-group">
                        <button class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="0" style="padding:2px 6px;">🔊</button>
                        <button class="btn btn-xs ${alreadySaved ? 'btn-jade' : 'btn-primary'} save-story-vocab-btn" data-vidx="${i}" ${alreadySaved ? 'disabled' : ''} style="padding:2px 7px;">${alreadySaved ? 'Saved ✓' : '+ Save'}</button>
                      </div>
                    </div>
                    <div class="drawer-vocab-py">${escapeHtml(v.pinyin)}</div>
                    <div class="drawer-vocab-en">${escapeHtml(v.meaning)}</div>
                  </div>`;
              })
              .join('')}
          </div>
        </div>

        <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:var(--ink-muted);margin-bottom:10px;">Comprehension Check</div>
          ${story.quiz
            .map((qItem, qIdx) => {
              const key = `${story.id}-${qIdx}`;
              const chosen = storyQuizAnswers[key];
              return `
                <div style="background:var(--bg-subtle);padding:12px 14px;border-radius:var(--radius-sm);margin-bottom:10px;">
                  <div style="font-weight:650;font-size:13.5px;margin-bottom:8px;">${qIdx + 1}. ${escapeHtml(qItem.q)}</div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    ${qItem.options
                      .map((opt, optIdx) => {
                        let cls = '';
                        if (chosen !== undefined) {
                          if (optIdx === qItem.answer) cls = 'correct';
                          else if (optIdx === chosen) cls = 'wrong';
                        }
                        return `<button class="quiz-choice-btn story-quiz-btn ${cls}" data-qidx="${qIdx}" data-opt="${optIdx}" style="padding:7px 12px;font-size:13px;">${escapeHtml(opt)}</button>`;
                      })
                      .join('')}
                  </div>
                </div>`;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('.story-list-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedStoryId = btn.dataset.storyId;
      renderStoriesReader(container);
    });
  });

  document.getElementById('story-toggle-py-btn')?.addEventListener('click', () => { storyShowPinyin = !storyShowPinyin; renderStoriesReader(container); });
  document.getElementById('story-toggle-en-btn')?.addEventListener('click', () => { storyShowEnglish = !storyShowEnglish; renderStoriesReader(container); });

  document.getElementById('story-play-all-btn')?.addEventListener('click', () => {
    const fullText = story.lines.map((l) => l.zh).join('。 ');
    speakMandarin(fullText, { slow: false });
  });

  container.querySelectorAll('.save-story-vocab-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = story.vocab[Number(btn.dataset.vidx)];
      if (!item || state.vocab.some((v) => v.hanzi === item.hanzi)) return;
      state.vocab.unshift({
        id: uid('v'),
        hanzi: item.hanzi,
        pinyin: item.pinyin,
        tones: item.tones || '',
        meaning: item.meaning,
        category: item.category || story.tag || 'Everyday',
        phaseId: story.phaseId,
        example: story.lines.find((l) => l.zh.includes(item.hanzi))?.zh || '',
        exampleEn: story.lines.find((l) => l.zh.includes(item.hanzi))?.en || '',
        mastery: 0,
        nextReview: null,
      });
      await persist();
      showToast(`Saved "${item.hanzi}" to your Vocab Bank!`, 'success');
      renderStoriesReader(container);
    });
  });

  container.querySelectorAll('.story-quiz-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qIdx = Number(btn.dataset.qidx);
      const opt = Number(btn.dataset.opt);
      storyQuizAnswers[`${story.id}-${qIdx}`] = opt;
      renderStoriesReader(container);
    });
  });

  bindSpeakButtons(container);
}

function renderGrammarHandbook(container) {
  const filtered = GRAMMAR_LIBRARY.filter((g) => {
    if (grammarPhaseFilter !== 'all' && g.phaseId !== grammarPhaseFilter) return false;
    if (!grammarSearch.trim()) return true;
    const q = grammarSearch.toLowerCase();
    return (
      g.title.toLowerCase().includes(q) ||
      g.formula.toLowerCase().includes(q) ||
      g.explanation.toLowerCase().includes(q)
    );
  });

  container.innerHTML = `
    <div class="filter-bar">
      <input type="search" class="input search-input" id="grammar-search" placeholder="Search grammar (e.g., 把, 了, 就, 书面语)..." value="${escapeHtml(grammarSearch)}" />
      <select class="select" id="grammar-phase-filter">
        <option value="all" ${grammarPhaseFilter === 'all' ? 'selected' : ''}>All Phases (A1–C2)</option>
        ${state.phases.map((p) => `<option value="${p.id}" ${grammarPhaseFilter === p.id ? 'selected' : ''}>${escapeHtml(p.code)} (${escapeHtml(p.hsk)})</option>`).join('')}
      </select>
    </div>

    ${filtered
      .map(
        (g) => `
      <article class="grammar-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <h3 style="margin:0;font-size:17px;">${escapeHtml(g.title)}</h3>
          <span class="badge badge-vermilion">${escapeHtml(g.level)}</span>
        </div>
        <div class="grammar-formula">${escapeHtml(g.formula)}</div>
        <p style="margin:6px 0 8px;color:var(--ink-secondary);font-size:13.5px;">${escapeHtml(g.explanation)}</p>
        <div class="callout" style="margin-bottom:12px;"><strong>Watch Out:</strong> ${escapeHtml(g.mistake)}</div>
        <div style="display:flex;flex-direction:column;gap:7px;">
          ${g.examples
            .map(
              (ex) => `
            <div class="log-row">
              <div>
                <div style="font-family:var(--font-hanzi);font-size:16px;font-weight:600;">${escapeHtml(ex.zh)}</div>
                <div style="font-size:12.5px;color:var(--accent);">${escapeHtml(ex.py)}</div>
                <div style="font-size:12.5px;color:var(--ink-secondary);">${escapeHtml(ex.en)}</div>
              </div>
              <div class="speak-group">
                <button class="btn btn-xs speak-btn" data-text="${escapeHtml(ex.zh)}" data-slow="0">🔊</button>
                <button class="btn btn-xs speak-btn" data-text="${escapeHtml(ex.zh)}" data-slow="1">🐢</button>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </article>`
      )
      .join('')}
  `;

  document.getElementById('grammar-search')?.addEventListener('input', (e) => { grammarSearch = e.target.value; renderGrammarHandbook(container); });
  document.getElementById('grammar-phase-filter')?.addEventListener('change', (e) => { grammarPhaseFilter = e.target.value; renderGrammarHandbook(container); });
  bindSpeakButtons(container);
}

// ---------- View 4: Practice Studio (Pinyin Chart, Ear Trainer, Characters, Vocab, Flashcards, Typing & Voice) ----------

function renderPracticeStudioView(root) {
  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Built-In Practice Studio</h1>
        <p class="page-subtitle">Everything you need inside one studio: Pinyin Chart, Blind Ear Trainer, Character Anatomy, Vocab SRS, Typing Drills &amp; Voice Shadowing.</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" id="add-vocab-btn">+ Add Word</button>
        <button class="btn" id="export-anki-btn">Export CSV</button>
      </div>
    </div>

    <div class="subtabs" style="flex-wrap:wrap;">
      <button class="subtab ${practiceSubtab === 'pinyin' ? 'active' : ''}" data-subtab="pinyin">🔊 Pinyin Chart</button>
      <button class="subtab ${practiceSubtab === 'ear' ? 'active' : ''}" data-subtab="ear">🎯 Ear &amp; Tone Trainer</button>
      <button class="subtab ${practiceSubtab === 'characters' ? 'active' : ''}" data-subtab="characters">字 Characters &amp; Radicals</button>
      <button class="subtab ${practiceSubtab === 'vocab' ? 'active' : ''}" data-subtab="vocab">Vocab Bank (${state.vocab.length})</button>
      <button class="subtab ${practiceSubtab === 'flashcards' ? 'active' : ''}" data-subtab="flashcards">🗂️ Flashcards</button>
      <button class="subtab ${practiceSubtab === 'typing' ? 'active' : ''}" data-subtab="typing">⌨️ Typing &amp; Voice</button>
    </div>

    <div id="practice-subview"></div>
  `;

  root.querySelectorAll('.subtab').forEach((btn) => {
    btn.addEventListener('click', () => {
      practiceSubtab = btn.dataset.subtab;
      renderPracticeStudioView(root);
    });
  });

  document.getElementById('add-vocab-btn')?.addEventListener('click', () => openVocabFormModal());
  document.getElementById('export-anki-btn')?.addEventListener('click', exportVocabToAnkiCsv);

  const sub = document.getElementById('practice-subview');
  if (practiceSubtab === 'pinyin') renderPinyinChartStudio(sub);
  else if (practiceSubtab === 'ear') renderEarTrainerStudio(sub);
  else if (practiceSubtab === 'characters') renderCharacterExplorer(sub);
  else if (practiceSubtab === 'vocab') renderVocabBank(sub);
  else if (practiceSubtab === 'flashcards') renderFlashcardStudio(sub);
  else renderTypingAndVoiceStudio(sub);
}

function renderPinyinChartStudio(container) {
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
      <p class="card-desc" style="font-size:13.5px;">Click any tone button below to hear exact Mainland Mandarin (zh-CN) pronunciation. Start with Sound Traps 1–3!</p>
      <button class="btn btn-sm ${pinyinSlowMode ? 'btn-primary' : ''}" id="pinyin-slow-toggle">🐢 Slow Speed (0.6x): ${pinyinSlowMode ? 'ON' : 'OFF'}</button>
    </div>

    ${PINYIN_GROUPS.map(
      (grp) => `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <h2 class="card-title">${escapeHtml(grp.title)}</h2>
          <span class="badge badge-vermilion">${escapeHtml(grp.badge)}</span>
        </div>
        <p class="card-desc" style="margin-top:4px;">${escapeHtml(grp.tip)}</p>
        <div class="pinyin-grid">
          ${grp.items
            .map(
              (item) => `
            <div class="pinyin-card">
              <div class="pinyin-base">${escapeHtml(item.base)}</div>
              <div class="pinyin-tone-row">
                ${item.tones
                  .map(
                    (t) => `
                  <button class="pinyin-tone-btn speak-btn" data-text="${escapeHtml(t.zh)}" data-slow="${pinyinSlowMode ? '1' : '0'}" title="${escapeHtml(t.py)} (${escapeHtml(t.zh)})">
                    <span class="pinyin-tone-py">${escapeHtml(t.py)}</span>
                    <span class="pinyin-tone-zh">${escapeHtml(t.zh)}</span>
                  </button>`
                  )
                  .join('')}
              </div>
            </div>`
            )
            .join('')}
        </div>
      </div>`
    ).join('')}
  `;

  document.getElementById('pinyin-slow-toggle')?.addEventListener('click', () => {
    pinyinSlowMode = !pinyinSlowMode;
    renderPinyinChartStudio(container);
  });
  bindSpeakButtons(container);
}

function pickNextEarItem() {
  earAnswered = null;
  if (earMode === 'single_tones') {
    const pool = EAR_TRAINER_MODES.single_tones;
    earCurrentItem = pool[Math.floor(Math.random() * pool.length)];
  } else if (earMode === 'pinyin_traps') {
    const pool = EAR_TRAINER_MODES.pinyin_traps;
    earCurrentItem = pool[Math.floor(Math.random() * pool.length)];
  } else {
    const flat = TONE_PAIR_MATRIX.flat();
    const pick = flat[Math.floor(Math.random() * flat.length)];
    const distractors = [];
    while (distractors.length < 3) {
      const cand = flat[Math.floor(Math.random() * flat.length)];
      if (cand.pair !== pick.pair && !distractors.includes(cand.pair)) distractors.push(cand.pair);
    }
    const choices = [pick.pair, ...distractors].sort(() => Math.random() - 0.5);
    earCurrentItem = { zh: pick.hanzi, py: pick.pinyin, answer: pick.pair, choices, meaning: pick.meaning };
  }
}

function renderEarTrainerStudio(container) {
  if (!earCurrentItem) pickNextEarItem();
  const acc = earStats.total > 0 ? Math.round((earStats.correct / earStats.total) * 100) : 0;

  const choices =
    earMode === 'single_tones'
      ? [
          { val: '1', text: '1st Tone (55 · Flat)' },
          { val: '2', text: '2nd Tone (35 · Rising)' },
          { val: '3', text: '3rd Tone (21 · Low)' },
          { val: '4', text: '4th Tone (51 · Falling)' },
        ]
      : (earCurrentItem.choices || []).map((c) => ({ val: c, text: c }));

  container.innerHTML = `
    <div class="quiz-box" style="margin-bottom:20px;">
      <div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn btn-sm ${earMode === 'single_tones' ? 'btn-primary' : ''}" data-ear-mode="single_tones">Single 4 Tones</button>
        <button class="btn btn-sm ${earMode === 'tone_pairs' ? 'btn-primary' : ''}" data-ear-mode="tone_pairs">20 Tone Pairs</button>
        <button class="btn btn-sm ${earMode === 'pinyin_traps' ? 'btn-primary' : ''}" data-ear-mode="pinyin_traps">Pinyin Traps (j/zh/z · ü)</button>
      </div>

      <div style="display:flex;justify-content:center;gap:14px;font-size:12.5px;color:var(--ink-secondary);margin-bottom:16px;">
        <span>Accuracy: <strong>${acc}%</strong> (${earStats.correct}/${earStats.total})</span>
        <span>Streak: <strong>${earStats.streak}</strong></span>
      </div>

      <div style="display:flex;justify-content:center;gap:10px;margin:14px 0;">
        <button class="btn btn-primary" id="ear-play-btn" style="padding:12px 22px;font-size:15px;">🔊 Play Blind Audio</button>
        <button class="btn" id="ear-play-slow-btn">🐢 Slow</button>
      </div>

      ${
        earAnswered
          ? `<div style="margin:12px 0;padding:10px 14px;border-radius:var(--radius-sm);background:var(--bg-subtle);">
              <span style="font-family:var(--font-hanzi);font-size:24px;font-weight:700;margin-right:8px;">${escapeHtml(earCurrentItem.zh)}</span>
              <strong style="color:var(--accent);">${escapeHtml(earCurrentItem.py)}</strong> — ${escapeHtml(earCurrentItem.meaning)}
            </div>`
          : `<div style="font-size:13px;color:var(--ink-muted);margin:10px 0;">Listen first, then choose the tone or sound you heard!</div>`
      }

      <div class="quiz-choices">
        ${choices
          .map((c) => {
            let cls = '';
            if (earAnswered !== null) {
              if (c.val === earCurrentItem.answer) cls = 'correct';
              else if (c.val === earAnswered) cls = 'wrong';
            }
            return `<button class="quiz-choice-btn ear-choice-btn ${cls}" data-val="${escapeHtml(c.val)}" ${earAnswered !== null ? 'disabled' : ''}>${escapeHtml(c.text)}</button>`;
          })
          .join('')}
      </div>

      ${
        earAnswered !== null
          ? `<div style="margin-top:16px;"><button class="btn btn-primary" id="ear-next-btn">Next Question →</button></div>`
          : ''
      }
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
        <div>
          <h2 class="card-title">Interactive 20 Tone-Pair Matrix</h2>
          <p class="card-desc">Click any cell to drill 2-syllable rhythm (${isSpeechSupported() ? 'zh-CN Web Speech ready' : 'speech unavailable'}).</p>
        </div>
        <button class="btn btn-sm ${toneSlowMode ? 'btn-primary' : ''}" id="tone-slow-toggle">🐢 Slow (0.6x): ${toneSlowMode ? 'ON' : 'OFF'}</button>
      </div>
      <div class="tone-matrix-wrap">
        <table class="tone-matrix">
          <thead>
            <tr><th>1st ↓ / 2nd →</th><th>+ Tone 1</th><th>+ Tone 2</th><th>+ Tone 3</th><th>+ Tone 4</th><th>+ Neutral</th></tr>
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

  container.querySelectorAll('[data-ear-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      earMode = btn.dataset.earMode;
      pickNextEarItem();
      renderEarTrainerStudio(container);
      speakMandarin(earCurrentItem.zh);
    });
  });

  document.getElementById('ear-play-btn')?.addEventListener('click', () => speakMandarin(earCurrentItem.zh, { slow: false }));
  document.getElementById('ear-play-slow-btn')?.addEventListener('click', () => speakMandarin(earCurrentItem.zh, { slow: true }));

  container.querySelectorAll('.ear-choice-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      earAnswered = btn.dataset.val;
      earStats.total += 1;
      if (earAnswered === earCurrentItem.answer) {
        earStats.correct += 1;
        earStats.streak += 1;
      } else {
        earStats.streak = 0;
      }
      renderEarTrainerStudio(container);
    });
  });

  document.getElementById('ear-next-btn')?.addEventListener('click', () => {
    pickNextEarItem();
    renderEarTrainerStudio(container);
    speakMandarin(earCurrentItem.zh);
  });

  document.getElementById('tone-slow-toggle')?.addEventListener('click', () => {
    toneSlowMode = !toneSlowMode;
    renderEarTrainerStudio(container);
  });
  bindSpeakButtons(container);
}

function renderCharacterExplorer(container) {
  const q = charSearch.trim().toLowerCase();
  const filteredAnatomy = CHARACTER_ANATOMY.filter(
    (c) => !q || c.char.includes(charSearch.trim()) || c.py.toLowerCase().includes(q) || c.meaning.toLowerCase().includes(q) || c.logic.toLowerCase().includes(q)
  );
  const filteredRadicals = CHARACTER_RADICALS.filter(
    (r) => !q || r.char.includes(charSearch.trim()) || r.name.toLowerCase().includes(q) || r.meaning.toLowerCase().includes(q)
  );

  container.innerHTML = `
    <div class="filter-bar">
      <input type="search" class="input search-input" id="char-search-input" placeholder="Search character, radical, pinyin, or meaning..." value="${escapeHtml(charSearch)}" />
      <button class="btn btn-sm ${charViewMode === 'anatomy' ? 'btn-primary' : ''}" id="char-mode-anatomy">Character Breakdown (${CHARACTER_ANATOMY.length})</button>
      <button class="btn btn-sm ${charViewMode === 'radicals' ? 'btn-primary' : ''}" id="char-mode-radicals">18 Core Semantic Radicals</button>
    </div>

    ${
      charViewMode === 'radicals'
        ? `<div class="radical-grid">
            ${filteredRadicals
              .map(
                (r) => `
              <div class="radical-card">
                <div class="radical-char">${escapeHtml(r.char)}</div>
                <div style="font-weight:700;font-size:13.5px;margin-top:4px;">${escapeHtml(r.name)}</div>
                <div style="font-size:12.5px;color:var(--ink-secondary);margin-top:2px;">${escapeHtml(r.meaning)}</div>
                <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:8px;">
                  ${r.examples.map((ex) => `<button class="btn btn-xs speak-btn" data-text="${escapeHtml(ex[0])}" data-slow="0">${escapeHtml(ex)}</button>`).join('')}
                </div>
              </div>`
              )
              .join('')}
          </div>`
        : `<div class="anatomy-grid">
            ${filteredAnatomy
              .map(
                (c) => `
              <div class="vocab-card">
                <div class="vocab-top">
                  <div style="display:flex;align-items:baseline;gap:10px;">
                    <span class="vocab-hanzi" style="font-size:38px;">${escapeHtml(c.char)}</span>
                    <div>
                      <div class="vocab-pinyin">${escapeHtml(c.py)}</div>
                      <div style="font-size:13px;font-weight:650;">${escapeHtml(c.meaning)}</div>
                    </div>
                  </div>
                  <button class="btn btn-xs speak-btn" data-text="${escapeHtml(c.char)}" data-slow="0">🔊</button>
                </div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  <span class="badge badge-vermilion">${escapeHtml(c.type)}</span>
                  <span class="badge">${c.strokes} strokes</span>
                </div>
                <div style="font-size:12.5px;color:var(--ink-secondary);">
                  <div><strong>Meaning part:</strong> ${escapeHtml(c.meaningPart)}</div>
                  <div><strong>Sound hint:</strong> ${escapeHtml(c.soundPart)}</div>
                  <div style="margin-top:4px;">${escapeHtml(c.logic)}</div>
                </div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:auto;padding-top:6px;">
                  ${c.words.map((w) => `<button class="btn btn-xs speak-btn" data-text="${escapeHtml(w)}" data-slow="0">🔊 ${escapeHtml(w)}</button>`).join('')}
                </div>
              </div>`
              )
              .join('')}
          </div>`
    }
  `;

  document.getElementById('char-search-input')?.addEventListener('input', (e) => { charSearch = e.target.value; renderCharacterExplorer(container); });
  document.getElementById('char-mode-anatomy')?.addEventListener('click', () => { charViewMode = 'anatomy'; renderCharacterExplorer(container); });
  document.getElementById('char-mode-radicals')?.addEventListener('click', () => { charViewMode = 'radicals'; renderCharacterExplorer(container); });
  bindSpeakButtons(container);
}

function renderVocabBank(container) {
  const filtered = state.vocab.filter((v) => {
    if (vocabCategoryFilter !== 'all' && v.category !== vocabCategoryFilter) return false;
    if (!vocabSearch.trim()) return true;
    const q = vocabSearch.toLowerCase();
    return v.hanzi.includes(vocabSearch.trim()) || (v.pinyin || '').toLowerCase().includes(q) || (v.meaning || '').toLowerCase().includes(q);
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
        ? `<div class="empty-state">No vocabulary words match.</div>`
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
                        <button class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="0">🔊</button>
                        <button class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="1">🐢</button>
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
                              <button class="icon-btn speak-btn" data-text="${escapeHtml(v.example)}" data-slow="0">🔊</button>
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

  document.getElementById('vocab-search')?.addEventListener('input', (e) => { vocabSearch = e.target.value; renderVocabBank(container); });
  document.getElementById('vocab-cat-filter')?.addEventListener('change', (e) => { vocabCategoryFilter = e.target.value; renderVocabBank(container); });
  document.getElementById('toggle-pinyin-btn')?.addEventListener('click', () => { vocabShowPinyin = !vocabShowPinyin; renderVocabBank(container); });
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
      <button class="btn btn-sm ${fcShowFrontPinyin ? 'btn-primary' : ''}" id="fc-pinyin-toggle">Front Pinyin: ${fcShowFrontPinyin ? 'ON' : 'OFF'}</button>
    </div>

    ${
      !card
        ? `<div class="empty-state">All cards in this deck are mastered!</div>`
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
                  ? `<div class="flashcard-meaning">${escapeHtml(card.meaning)}</div>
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
                  ? `<button class="btn btn-danger fc-rate-btn" data-mastery="0">1 · Again</button>
                     <button class="btn fc-rate-btn" data-mastery="1">2 · Learning</button>
                     <button class="btn btn-jade fc-rate-btn" data-mastery="2">3 · Mastered ✓</button>`
                  : `<button class="btn btn-primary" id="fc-flip-btn">Reveal Answer (Space)</button>`
              }
            </div>
          </div>`
    }
  `;

  document.getElementById('fc-deck-select')?.addEventListener('change', (e) => { fcDeckFilter = e.target.value; fcIndex = 0; fcFlipped = false; renderFlashcardStudio(container); });
  document.getElementById('fc-pinyin-toggle')?.addEventListener('click', () => { fcShowFrontPinyin = !fcShowFrontPinyin; renderFlashcardStudio(container); });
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
  const sub = document.getElementById('practice-subview');
  if (sub && currentView === 'vocab' && practiceSubtab === 'flashcards') renderFlashcardStudio(sub);
}

function renderTypingAndVoiceStudio(container) {
  const drill = TYPING_DRILLS[typingIndex % TYPING_DRILLS.length];
  const shadow = SHADOW_PROMPTS[shadowSentenceIdx % SHADOW_PROMPTS.length];

  container.innerHTML = `
    <div class="typing-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span class="badge badge-vermilion">Pinyin Keyboard Typing Drill (${typingIndex + 1}/${TYPING_DRILLS.length})</span>
        <button class="btn btn-xs speak-btn" data-text="${escapeHtml(drill.expected)}" data-slow="0">🔊 Hear Word</button>
      </div>
      <div style="font-size:22px;font-weight:750;margin-top:8px;">${escapeHtml(drill.prompt)}</div>
      <div style="font-size:13px;color:var(--ink-secondary);margin-top:4px;">
        Type in Simplified Chinese using your OS Pinyin keyboard (hint: <code>${escapeHtml(drill.hint)}</code> → ${escapeHtml(drill.pinyin)})
      </div>

      <form id="typing-drill-form">
        <input type="text" class="input typing-input" id="typing-answer-input" placeholder="Type Hanzi here..." autocomplete="off" />
        <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
          <button type="submit" class="btn btn-primary">Check Answer</button>
          <button type="button" class="btn" id="typing-reveal-btn">Reveal</button>
          <button type="button" class="btn" id="typing-next-btn">Next Word →</button>
        </div>
      </form>

      ${
        typingResult
          ? `<div style="margin-top:14px;padding:10px 14px;border-radius:var(--radius-sm);background:${typingResult.ok ? 'var(--jade-soft)' : 'var(--danger-soft)'};color:${typingResult.ok ? 'var(--jade)' : 'var(--danger)'};font-weight:650;">
              ${escapeHtml(typingResult.msg)}
            </div>`
          : ''
      }
    </div>

    <div class="card" style="max-width:600px;margin:0 auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <div>
          <h2 class="card-title">Voice Shadowing Studio (Self-Check Your Tones)</h2>
          <p class="card-desc">Listen to the native sentence, record yourself repeating it, then play back to compare pitch contours.</p>
        </div>
        <button class="btn btn-xs" id="shadow-next-btn">Next Sentence →</button>
      </div>

      <div style="background:var(--bg-subtle);border-radius:var(--radius-md);padding:16px;margin:14px 0;">
        <div style="font-family:var(--font-hanzi);font-size:21px;font-weight:700;">${escapeHtml(shadow.zh)}</div>
        <div style="font-size:13.5px;color:var(--accent);margin-top:4px;">${escapeHtml(shadow.py)}</div>
        <div style="font-size:13px;color:var(--ink-secondary);margin-top:3px;">${escapeHtml(shadow.en)}</div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button class="btn btn-sm speak-btn" data-text="${escapeHtml(shadow.zh)}" data-slow="0">🔊 Listen Normal</button>
        <button class="btn btn-sm speak-btn" data-text="${escapeHtml(shadow.zh)}" data-slow="1">🐢 Listen Slow</button>
        <button class="btn btn-sm ${isRecordingVoice ? 'btn-danger' : 'btn-primary'}" id="voice-record-btn">
          ${isRecordingVoice ? '■ Stop Recording' : '🎙️ Record My Voice'}
        </button>
      </div>

      ${
        lastRecordingUrl
          ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
              <div style="font-size:12px;font-weight:700;color:var(--ink-muted);margin-bottom:6px;">YOUR RECORDING (Play &amp; Compare Against Native Audio)</div>
              <audio controls src="${lastRecordingUrl}" style="width:100%;"></audio>
            </div>`
          : ''
      }
    </div>
  `;

  document.getElementById('typing-drill-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (document.getElementById('typing-answer-input')?.value || '').trim();
    if (val === drill.expected) {
      typingResult = { ok: true, msg: `Correct! ${drill.expected} (${drill.pinyin}) ✓` };
      speakMandarin(drill.expected);
    } else {
      typingResult = { ok: false, msg: `Expected "${drill.expected}" (${drill.pinyin}). You typed "${val || '(empty)'}". Try switching to your Simplified Pinyin keyboard!` };
    }
    renderTypingAndVoiceStudio(container);
  });

  document.getElementById('typing-reveal-btn')?.addEventListener('click', () => {
    typingResult = { ok: true, msg: `Answer: ${drill.expected} (${drill.pinyin})` };
    speakMandarin(drill.expected);
    renderTypingAndVoiceStudio(container);
  });

  document.getElementById('typing-next-btn')?.addEventListener('click', () => {
    typingIndex = (typingIndex + 1) % TYPING_DRILLS.length;
    typingResult = null;
    renderTypingAndVoiceStudio(container);
  });

  document.getElementById('shadow-next-btn')?.addEventListener('click', () => {
    shadowSentenceIdx = (shadowSentenceIdx + 1) % SHADOW_PROMPTS.length;
    renderTypingAndVoiceStudio(container);
  });

  document.getElementById('voice-record-btn')?.addEventListener('click', async () => {
    if (isRecordingVoice && mediaRecorder) {
      mediaRecorder.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Microphone recording is not supported in this browser.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordingChunks.push(ev.data);
      };
      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (lastRecordingUrl) URL.revokeObjectURL(lastRecordingUrl);
        lastRecordingUrl = URL.createObjectURL(new Blob(recordingChunks, { type: 'audio/webm' }));
        isRecordingVoice = false;
        renderTypingAndVoiceStudio(container);
      };
      mediaRecorder.start();
      isRecordingVoice = true;
      renderTypingAndVoiceStudio(container);
    } catch (err) {
      showToast(`Mic access denied: ${err.message}`, 'error');
    }
  });

  bindSpeakButtons(container);
}

function bindSpeakButtons(scope) {
  scope.querySelectorAll('.speak-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const ok = speakMandarin(btn.dataset.text, { slow: btn.dataset.slow === '1' });
      if (!ok) showToast('Speech synthesis unavailable in this browser.', 'error');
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
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `hanzipath-vocab-${todayIso()}.csv`);
  showToast(`Exported ${state.vocab.length} words to CSV!`, 'success');
}

// ---------- View 5: Materials Vault (100% Built-In Handbooks + Private Cloud File Storage) ----------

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
        <h1 class="page-title">Internal Materials Vault</h1>
        <p class="page-subtitle">Built-in Study Handbooks + your personal Markdown notes &amp; uploaded PDFs/audio/images — synced privately via Supabase Storage.</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" id="vault-upload-btn">+ Upload File</button>
        <button class="btn" id="vault-add-note-btn">+ New Study Note</button>
      </div>
    </div>

    <div class="dropzone" id="vault-dropzone">
      <input type="file" id="vault-file-input" class="hidden" multiple />
      <div class="dropzone-title">Drop files here to store in your Materials Vault (or click to browse)</div>
      <div class="dropzone-sub">
        PDFs, MP3/M4A audio, images, Markdown/TXT, CSVs · Saved locally + ${cloudUser ? 'uploaded automatically to your private Supabase Storage bucket (≤ 25 MB)' : 'sign in to Supabase Cloud to sync files across devices'}
      </div>
    </div>

    <div class="filter-bar">
      <input type="search" class="input search-input" id="vault-search" placeholder="Search handbooks, personal notes, or uploaded files..." value="${escapeHtml(vaultSearch)}" />
      <select class="select" id="vault-phase-filter">
        <option value="all" ${vaultPhaseFilter === 'all' ? 'selected' : ''}>All Phases</option>
        ${state.phases.map((p) => `<option value="${p.id}" ${vaultPhaseFilter === p.id ? 'selected' : ''}>${escapeHtml(p.code)} (${escapeHtml(p.hsk)})</option>`).join('')}
      </select>
      <select class="select" id="vault-type-filter">
        <option value="all" ${vaultTypeFilter === 'all' ? 'selected' : ''}>All Types</option>
        <option value="Study Guide" ${vaultTypeFilter === 'Study Guide' ? 'selected' : ''}>Study Guide</option>
        <option value="Note / Markdown" ${vaultTypeFilter === 'Note / Markdown' ? 'selected' : ''}>Note / Markdown</option>
        <option value="Uploaded File" ${vaultTypeFilter === 'Uploaded File' ? 'selected' : ''}>Uploaded File</option>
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
        ? `<div class="empty-state">No materials found. Upload a file or create a personal Markdown study note!</div>`
        : `<div class="vault-grid">
            ${filtered
              .map((m) => {
                const ph = getPhaseById(m.phaseId);
                const isFile = m.type === 'Uploaded File';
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
                        ${isFile && m.storagePath ? `<span class="badge badge-jade">Cloud ✓</span>` : ''}
                        ${(m.tags || []).slice(0, 2).map((t) => `<span class="badge ${tagBadgeClass(t)}">${escapeHtml(t)}</span>`).join('')}
                      </div>
                      <p class="material-notes">${escapeHtml(m.notes || (isFile ? m.fileName : '') || 'Click Read to open.')}</p>
                    </div>
                    <div class="material-foot">
                      <div style="display:flex;gap:6px;">
                        <button class="btn btn-xs btn-primary preview-mat-btn" data-mat-id="${m.id}">${isFile ? 'Preview' : 'Read / Edit'}</button>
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

  dropzone?.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('drag-over'); });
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
  document.getElementById('vault-search')?.addEventListener('input', (e) => { vaultSearch = e.target.value; renderVaultView(root); });
  document.getElementById('vault-phase-filter')?.addEventListener('change', (e) => { vaultPhaseFilter = e.target.value; renderVaultView(root); });
  document.getElementById('vault-type-filter')?.addEventListener('change', (e) => { vaultTypeFilter = e.target.value; renderVaultView(root); });
  document.getElementById('vault-tag-filter')?.addEventListener('change', (e) => { vaultTagFilter = e.target.value; renderVaultView(root); });
  document.getElementById('vault-fav-btn')?.addEventListener('click', () => { vaultFavoritesOnly = !vaultFavoritesOnly; renderVaultView(root); });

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
      if (m.fileId) await deleteFileRecord(m.fileId);
      if (m.storagePath && cloudUser) {
        try { await deleteFileFromSupabaseStorage(m.storagePath); } catch { /* ignore */ }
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
  let cloudUploaded = 0;
  for (const file of Array.from(fileList)) {
    const fileId = uid('file');
    await saveFileRecord({
      id: fileId,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      blob: file,
    });

    let storagePath = null;
    if (cloudUser && file.size <= 25 * 1024 * 1024) {
      try {
        storagePath = await uploadFileToSupabaseStorage(cloudUser.id, {
          id: fileId,
          name: file.name,
          blob: file,
          mimeType: file.type,
        });
        cloudUploaded++;
      } catch (err) {
        showToast(`Local save OK, cloud file upload failed: ${err.message}`, 'error');
      }
    }

    state.materials.unshift({
      id: uid('mat'),
      title: file.name.replace(/\.[^.]+$/, ''),
      phaseId: state.profile.activePhaseId,
      type: 'Uploaded File',
      tags: ['Everyday'],
      favorite: false,
      notes: `Uploaded file: ${file.name} (${formatBytes(file.size)})`,
      content: '',
      fileId,
      storagePath,
      fileName: file.name,
      fileSize: file.size,
      fileMime: file.type || 'application/octet-stream',
      createdAt: new Date().toISOString(),
    });
    count++;
  }
  await persist();
  showToast(
    cloudUploaded > 0
      ? `Saved ${count} file(s) locally & synced to private Supabase Storage!`
      : `Saved ${count} file(s) to your local Vault!`,
    'success'
  );
}

// ---------- View 6: 30-Min Schedule ----------

function renderScheduleView(root) {
  const stage = WEEKLY_SCHEDULES[scheduleStageId] || WEEKLY_SCHEDULES['stage-a'];
  const todayName = DAY_NAMES[new Date().getDay()];

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Your 30-Minute/Day Weekly Playbook</h1>
        <p class="page-subtitle">100% built inside HanziPath · Simplified Chinese · Everyday &amp; Travel → Business, Tech &amp; Work.</p>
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

function openCloudModal() {
  if (cloudUser) {
    openModal(`
      <div class="modal-head">
        <h3>Supabase Realtime Cloud Sync</h3>
        <button class="icon-btn" id="close-modal-btn">✕</button>
      </div>
      <div class="callout" style="margin-bottom:14px;">
        <strong>Connected as:</strong> ${escapeHtml(cloudUser.email)}<br/>
        <strong>Project:</strong> <code>${escapeHtml(SUPABASE_URL)}</code><br/>
        <strong>Security:</strong> Strict Postgres Row Level Security (RLS) isolates your lessons, notes, streak, vocab, and uploaded files privately to your account. Changes sync in real time across devices.
      </div>
      <div class="modal-footer" style="justify-content:space-between;">
        <button class="btn btn-danger btn-sm" id="cloud-signout-btn">Sign Out</button>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-sm" id="cloud-pull-btn">Refresh from Cloud ↓</button>
          <button class="btn btn-sm btn-primary" id="cloud-push-btn">Sync Now ↑</button>
        </div>
      </div>
    `);

    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    document.getElementById('cloud-signout-btn')?.addEventListener('click', async () => {
      await signOutCloud();
      await connectCloudSession(null);
      closeModal();
      showToast('Signed out. Local copy remains in browser storage.');
      renderCurrentView();
    });
    document.getElementById('cloud-push-btn')?.addEventListener('click', async () => {
      try {
        cloudSyncStatus = 'syncing';
        updateCloudIndicators();
        await pushWorkspaceToSupabase(cloudUser.id, state);
        cloudSyncStatus = 'synced';
        updateCloudIndicators();
        showToast('Synced workspace to Supabase!', 'success');
      } catch (err) {
        cloudSyncStatus = 'error';
        updateCloudIndicators();
        showToast(`Sync failed: ${err.message}`, 'error');
      }
    });
    document.getElementById('cloud-pull-btn')?.addEventListener('click', async () => {
      await connectCloudSession(cloudUser, { showWelcome: false });
      closeModal();
      showToast('Pulled latest cloud data!', 'success');
    });
    return;
  }

  let authMode = 'signin'; // 'signin' | 'signup'
  const renderAuthDialog = () => {
    openModal(`
      <div class="modal-head">
        <h3>Supabase Realtime Cloud Sync</h3>
        <button class="icon-btn" id="close-modal-btn">✕</button>
      </div>
      <div class="callout" style="margin-bottom:14px;">
        <strong>Real-time Postgres database + Private File Storage (25 MB/file).</strong><br/>
        Create a personal account or sign in to sync your lessons, study streak, vocabulary SRS, notes, and uploaded files live across your laptop and phone. Protected by Postgres Row Level Security.
      </div>
      <div class="subtabs" style="margin-bottom:14px;">
        <button class="subtab ${authMode === 'signin' ? 'active' : ''}" id="auth-tab-signin">Sign In</button>
        <button class="subtab ${authMode === 'signup' ? 'active' : ''}" id="auth-tab-signup">Create Account</button>
      </div>
      <form class="form-grid" id="supabase-auth-form">
        <div class="field">
          <label>Email</label>
          <input type="email" class="input" name="email" placeholder="you@example.com" required />
        </div>
        <div class="field">
          <label>Password (min 6 characters)</label>
          <input type="password" class="input" name="password" minlength="6" placeholder="••••••••" required />
        </div>
        <div id="auth-feedback" style="font-size:12.5px;color:var(--ink-secondary);"></div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-modal-btn">Continue Local Only</button>
          <button type="submit" class="btn btn-primary" id="auth-submit-btn">${authMode === 'signin' ? 'Sign In & Sync' : 'Create Account'}</button>
        </div>
      </form>
    `);

    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    document.getElementById('cancel-modal-btn')?.addEventListener('click', closeModal);
    document.getElementById('auth-tab-signin')?.addEventListener('click', () => { authMode = 'signin'; renderAuthDialog(); });
    document.getElementById('auth-tab-signup')?.addEventListener('click', () => { authMode = 'signup'; renderAuthDialog(); });

    document.getElementById('supabase-auth-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const email = String(fd.get('email')).trim();
      const password = String(fd.get('password'));
      const fb = document.getElementById('auth-feedback');
      const btn = document.getElementById('auth-submit-btn');
      if (btn) btn.disabled = true;
      if (fb) fb.textContent = authMode === 'signin' ? 'Signing in...' : 'Creating your private Supabase account...';

      try {
        if (authMode === 'signup') {
          const data = await signUpEmail(email, password);
          if (data?.session?.user) {
            await connectCloudSession(data.session.user, { showWelcome: true });
            closeModal();
          } else {
            if (fb) fb.textContent = 'Account created! Check your email to confirm your address, then return here and Sign In.';
            showToast('Check your email to confirm your account!', 'success');
          }
        } else {
          const data = await signInEmail(email, password);
          if (data?.user) {
            await connectCloudSession(data.user, { showWelcome: true });
            closeModal();
          }
        }
      } catch (err) {
        if (fb) fb.textContent = err.message;
        showToast(err.message, 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  };
  renderAuthDialog();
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
        <div class="field"><label>Date</label><input type="date" class="input" name="date" value="${todayIso()}" required /></div>
        <div class="field"><label>Minutes Studied</label><input type="number" class="input" name="minutes" min="1" max="600" value="${mins}" required /></div>
      </div>
      <div class="field">
        <label>Phase</label>
        <select class="select" name="phaseId">
          ${state.phases.map((p) => `<option value="${p.id}" ${p.id === state.profile.activePhaseId ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>What did you practice?</label><input type="text" class="input" name="note" placeholder="e.g., Pinyin Chart + Ear Trainer + 第一杯咖啡" /></div>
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
      <div class="field"><label>Lesson Title</label><input type="text" class="input" name="title" value="${escapeHtml(existing?.title || '')}" required /></div>
      <div class="form-row-2">
        <div class="field">
          <label>Phase</label>
          <select class="select" name="phaseId">
            ${state.phases.map((p) => `<option value="${p.id}" ${(existing?.phaseId || (selectedPhaseFilter !== 'all' ? selectedPhaseFilter : state.profile.activePhaseId)) === p.id ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Duration (minutes)</label><input type="number" class="input" name="durationMin" min="5" max="240" value="${existing?.durationMin || 30}" /></div>
      </div>
      <div class="field"><label>Tags (comma separated)</label><input type="text" class="input" name="tags" value="${escapeHtml((existing?.tags || ['Everyday']).join(', '))}" /></div>
      <div class="field"><label>Short Summary</label><input type="text" class="input" name="summary" value="${escapeHtml(existing?.summary || '')}" /></div>
      <div class="field"><label>Lesson Guide (Markdown)</label><textarea class="textarea" name="guide" rows="5">${escapeHtml(existing?.guide || '')}</textarea></div>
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
    const tags = String(fd.get('tags') || '').split(',').map((s) => s.trim()).filter(Boolean);
    const phaseId = fd.get('phaseId');
    if (isEdit) {
      existing.title = String(fd.get('title')).trim();
      existing.phaseId = phaseId;
      existing.durationMin = Number(fd.get('durationMin')) || 30;
      existing.tags = tags;
      existing.summary = String(fd.get('summary') || '').trim();
      existing.guide = String(fd.get('guide') || '');
    } else {
      state.lessons.push({
        id: uid('les'),
        phaseId,
        order: state.lessons.filter((l) => l.phaseId === phaseId).length + 1,
        title: String(fd.get('title')).trim(),
        durationMin: Number(fd.get('durationMin')) || 30,
        tags,
        status: 'not_started',
        completedAt: null,
        summary: String(fd.get('summary') || '').trim(),
        guide: String(fd.get('guide') || ''),
        userNotes: '',
        materialIds: [],
        vocabIds: [],
      });
    }
    await persist();
    closeModal();
    showToast(isEdit ? 'Lesson updated.' : 'Custom lesson created!', 'success');
    if (activeDrawerLessonId && isEdit) openLessonDrawer(existing.id);
    renderCurrentView();
  });
}

function openMaterialFormModal(existing = null, defaultType = 'Note / Markdown') {
  const isEdit = Boolean(existing);
  const matType = existing?.type || defaultType;
  openModal(
    `
    <div class="modal-head">
      <h3>${isEdit ? 'Edit Material' : 'New Study Note / Handbook'}</h3>
      <button class="icon-btn" id="close-modal-btn">✕</button>
    </div>
    <form class="form-grid" id="material-form">
      <div class="field"><label>Title</label><input type="text" class="input" name="title" value="${escapeHtml(existing?.title || '')}" placeholder="e.g., My Work Meeting Vocabulary Sheet" required /></div>
      <div class="form-row-2">
        <div class="field">
          <label>Type</label>
          <select class="select" name="type" ${matType === 'Uploaded File' ? 'disabled' : ''}>
            ${['Note / Markdown', 'Study Guide', ...(matType === 'Uploaded File' ? ['Uploaded File'] : [])]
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
      <div class="field"><label>Tags (comma separated)</label><input type="text" class="input" name="tags" value="${escapeHtml((existing?.tags || ['Everyday']).join(', '))}" /></div>
      <div class="field"><label>Short Summary</label><input type="text" class="input" name="notes" value="${escapeHtml(existing?.notes || '')}" /></div>
      ${
        matType !== 'Uploaded File'
          ? `<div class="field"><label>Markdown Content</label><textarea class="textarea" name="content" rows="10" placeholder="# Study Note&#10;- ...">${escapeHtml(existing?.content || '')}</textarea></div>`
          : ''
      }
      <div class="modal-footer">
        <button type="button" class="btn" id="cancel-modal-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Save to Vault'}</button>
      </div>
    </form>
  `,
    { wide: true }
  );

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('cancel-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('material-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const chosenType = matType === 'Uploaded File' ? 'Uploaded File' : String(fd.get('type'));
    const tags = String(fd.get('tags') || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (isEdit) {
      existing.title = String(fd.get('title')).trim();
      existing.type = chosenType;
      existing.phaseId = fd.get('phaseId');
      existing.tags = tags;
      existing.notes = String(fd.get('notes') || '').trim();
      if (matType !== 'Uploaded File') existing.content = String(fd.get('content') || '');
    } else {
      state.materials.unshift({
        id: uid('mat'),
        title: String(fd.get('title')).trim(),
        type: chosenType,
        phaseId: fd.get('phaseId'),
        tags,
        favorite: false,
        notes: String(fd.get('notes') || '').trim(),
        content: String(fd.get('content') || ''),
        fileId: null,
        storagePath: null,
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

  if (m.type !== 'Uploaded File') {
    openModal(
      `
      <div class="modal-head">
        <div>
          <h3>${escapeHtml(m.title)}</h3>
          <div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(m.notes || m.type)}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-sm" id="preview-edit-note-btn">Edit</button>
          <button class="icon-btn" id="close-modal-btn">✕</button>
        </div>
      </div>
      <div class="md-prose" style="padding:4px 2px;">${renderMarkdown(m.content || '_Empty note._')}</div>
    `,
      { wide: true }
    );
    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    document.getElementById('preview-edit-note-btn')?.addEventListener('click', () => { closeModal(); openMaterialFormModal(m); });
    return;
  }

  let record = m.fileId ? await getFileRecord(m.fileId) : null;
  if ((!record || !record.blob) && m.storagePath && cloudUser) {
    try {
      showToast('Downloading file from private Supabase Storage...');
      const blob = await downloadFileFromSupabaseStorage(m.storagePath);
      record = await saveFileRecord({
        id: m.fileId || uid('file'),
        name: m.fileName || m.title,
        mimeType: m.fileMime || blob.type,
        size: blob.size,
        blob,
      });
    } catch (err) {
      showToast(`Could not download from Supabase Storage: ${err.message}`, 'error');
      return;
    }
  }

  if (!record || !record.blob) {
    showToast('File binary not found locally. Sign in to Supabase Cloud if it was uploaded on another device.', 'error');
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
    bodyHtml = `<div class="empty-state">Preview unavailable for <strong>${escapeHtml(record.name)}</strong> (${formatBytes(record.size)}). Use Download above.</div>`;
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

function openVocabFormModal(existing = null) {
  const isEdit = Boolean(existing);
  openModal(`
    <div class="modal-head">
      <h3>${isEdit ? 'Edit Word' : 'Add Vocabulary Word'}</h3>
      <button class="icon-btn" id="close-modal-btn">✕</button>
    </div>
    <form class="form-grid" id="vocab-form">
      <div class="form-row-2">
        <div class="field"><label>Simplified Hanzi</label><input type="text" class="input" name="hanzi" value="${escapeHtml(existing?.hanzi || '')}" required /></div>
        <div class="field"><label>Pinyin</label><input type="text" class="input" name="pinyin" value="${escapeHtml(existing?.pinyin || '')}" required /></div>
      </div>
      <div class="form-row-2">
        <div class="field"><label>English Meaning</label><input type="text" class="input" name="meaning" value="${escapeHtml(existing?.meaning || '')}" required /></div>
        <div class="field"><label>Tone Pattern</label><input type="text" class="input" name="tones" value="${escapeHtml(existing?.tones || '')}" placeholder="e.g., 1+4" /></div>
      </div>
      <div class="form-row-2">
        <div class="field">
          <label>Category</label>
          <select class="select" name="category">
            ${['Everyday', 'Travel', 'Work', 'Business/Tech'].map((c) => `<option value="${c}" ${(existing?.category || 'Everyday') === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Phase</label>
          <select class="select" name="phaseId">
            ${state.phases.map((p) => `<option value="${p.id}" ${(existing?.phaseId || state.profile.activePhaseId) === p.id ? 'selected' : ''}>${escapeHtml(p.code)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field"><label>Example Sentence (Hanzi)</label><input type="text" class="input" name="example" value="${escapeHtml(existing?.example || '')}" /></div>
      <div class="field"><label>Example Translation (English)</label><input type="text" class="input" name="exampleEn" value="${escapeHtml(existing?.exampleEn || '')}" /></div>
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

function openSettingsModal() {
  openModal(`
    <div class="modal-head">
      <h3>Settings &amp; Offline Backup</h3>
      <button class="icon-btn" id="close-modal-btn">✕</button>
    </div>
    <form class="form-grid" id="settings-form">
      <div class="form-row-2">
        <div class="field"><label>Daily Study Goal (minutes)</label><input type="number" class="input" name="dailyGoalMin" min="5" max="240" value="${state.profile.dailyGoalMin || 30}" /></div>
        <div class="field">
          <label>Active Learning Phase</label>
          <select class="select" name="activePhaseId">
            ${state.phases.map((p) => `<option value="${p.id}" ${p.id === state.profile.activePhaseId ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div><button type="submit" class="btn btn-primary">Save Preferences</button></div>
    </form>

    <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:10px;">
      <div style="font-size:12.5px;font-weight:700;text-transform:uppercase;color:var(--ink-muted);">Offline JSON Snapshot</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-sm" id="export-json-btn">Export JSON ↓</button>
        <button class="btn btn-sm" id="import-json-btn">Import JSON ↑</button>
        <input type="file" id="import-json-input" accept="application/json" class="hidden" />
        <button class="btn btn-sm btn-danger" id="reset-all-btn" style="margin-left:auto;">Reset Starter Curriculum</button>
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
    const payload = JSON.stringify({ schemaVersion: 3, exportedAt: new Date().toISOString(), state }, null, 2);
    downloadBlob(new Blob([payload], { type: 'application/json' }), `hanzipath-backup-${todayIso()}.json`);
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
      migrateStateIfNeeded(state);
      await persist();
      applyTheme(state.profile?.theme || 'light');
      closeModal();
      showToast('Backup restored!', 'success');
      renderCurrentView();
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error');
    }
  });

  document.getElementById('reset-all-btn')?.addEventListener('click', async () => {
    if (!confirm('Reset local progress back to the fresh self-contained curriculum?')) return;
    await clearAllStorage();
    state = createInitialState();
    await persist({ syncCloud: Boolean(cloudUser) });
    applyTheme(state.profile.theme);
    resetTimerToSegment(-1);
    closeModal();
    showToast('Reset to self-contained starter curriculum.');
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

// ---------- Non-Destructive Curriculum v3 Migration (Removes External Links, Preserves User Progress) ----------

function migrateStateIfNeeded(saved) {
  if (!saved || (saved.curriculumVersion || 1) >= CURRICULUM_VERSION) {
    return false;
  }

  // Upgrade phase descriptions & checklists cleanly while keeping checked status if IDs match
  const oldCheckMap = new Map();
  for (const ph of saved.phases || []) {
    for (const c of ph.exitChecklist || []) oldCheckMap.set(c.id, Boolean(c.done));
  }
  saved.phases = structuredClone(PHASES).map((ph) => ({
    ...ph,
    exitChecklist: ph.exitChecklist.map((c) => ({ ...c, done: oldCheckMap.get(c.id) || false })),
  }));

  // Preserve user notes/status on default lessons while upgrading guides & built-in launchers; keep custom lessons
  const oldLessonMap = new Map((saved.lessons || []).map((l) => [l.id, l]));
  const seedIds = new Set(INITIAL_LESSONS.map((l) => l.id));
  const migratedSeedLessons = structuredClone(INITIAL_LESSONS).map((fresh) => {
    const prev = oldLessonMap.get(fresh.id);
    if (!prev) return fresh;
    return {
      ...fresh,
      status: prev.status || fresh.status,
      completedAt: prev.completedAt || null,
      userNotes: prev.userNotes || '',
    };
  });
  const customLessons = (saved.lessons || []).filter((l) => !seedIds.has(l.id) && !l.id.startsWith('les-p'));
  saved.lessons = [...migratedSeedLessons, ...customLessons];

  // Replace legacy external-link starter materials with 100% built-in Study Handbooks, preserving user custom notes & uploaded files
  const userCustomMaterials = (saved.materials || []).filter(
    (m) => m.type === 'Uploaded File' || (!m.id.startsWith('mat-') && !m.url)
  );
  saved.materials = [...structuredClone(INITIAL_MATERIALS), ...userCustomMaterials];

  // Append newly added Phase 4-6 starter vocab words without overwriting user mastery
  const existingVocabIds = new Set((saved.vocab || []).map((v) => v.id));
  for (const v of INITIAL_VOCAB) {
    if (!existingVocabIds.has(v.id)) saved.vocab.push(structuredClone(v));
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
  updateCloudIndicators();

  // Sidebar navigation
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.view));
  });

  document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('open');
    document.getElementById('sidebar-backdrop')?.classList.toggle('open');
  });
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  document.getElementById('sidebar-sync-card')?.addEventListener('click', openCloudModal);
  document.getElementById('mobile-sync-btn')?.addEventListener('click', openCloudModal);
  document.getElementById('open-settings-btn')?.addEventListener('click', openSettingsModal);

  document.getElementById('theme-toggle-btn')?.addEventListener('click', async () => {
    state.profile.theme = state.profile.theme === 'dark' ? 'light' : 'dark';
    applyTheme(state.profile.theme);
    await persist();
  });

  document.getElementById('drawer-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'drawer-overlay') closeLessonDrawer();
  });
  document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-overlay') closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!document.getElementById('modal-overlay').classList.contains('hidden')) closeModal();
      else if (!document.getElementById('drawer-overlay').classList.contains('hidden')) closeLessonDrawer();
    }
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (currentView === 'vocab' && practiceSubtab === 'flashcards') {
      if (e.code === 'Space') {
        e.preventDefault();
        const card = getFlashcardDeck()[fcIndex];
        fcFlipped = !fcFlipped;
        if (fcFlipped && card) speakMandarin(card.hanzi);
        const sub = document.getElementById('practice-subview');
        if (sub) renderFlashcardStudio(sub);
      } else if (fcFlipped && ['1', '2', '3'].includes(e.key)) {
        rateCurrentFlashcard(Number(e.key) - 1);
      }
    }
  });

  renderCurrentView();

  // Check if user already has an active Supabase session (non-blocking for instant offline startup)
  getSessionUser().then((user) => {
    if (user) connectCloudSession(user, { showWelcome: false });
  });
  onAuthChange((user) => {
    if (!user && cloudUser) connectCloudSession(null);
  });
}

init().catch((err) => {
  console.error('Failed to initialize HanziPath:', err);
  const main = document.getElementById('main-content');
  if (main) main.innerHTML = `<div class="empty-state">Failed to start HanziPath: ${escapeHtml(err.message)}</div>`;
});
