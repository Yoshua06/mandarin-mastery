import {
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
import {
  speakMandarin,
  speakMandarinSequence,
  stopMandarinSpeech,
  isSpeechSupported,
} from './speech.js';
import {
  escapeHtml,
  renderMarkdown,
  toggleMarkdownCheckbox,
  countMarkdownCheckboxes,
} from './markdown.js';
import {
  uid,
  todayIso,
  formatClock,
  stageIdForPhase,
  calculateStreak,
  getMinutesForDate,
  getTotalStudyMinutes,
  tagBadgeClass,
  computeNextReviewIso,
  buildVocabAnkiCsv,
  hydrateSeedMetadata,
  migrateStateIfNeeded,
} from './state-utils.js';
import { ICONS } from './icons.js';

const BASE_DOCUMENT_TITLE = 'HanziPath · 汉语之路 — Self-Contained Mandarin Learning Platform';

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
let storySlowMode = false;
let isPlayingFullStory = false;
let activeStoryLineIdx = -1;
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
let vocabPhaseFilter = 'all';
let vocabShowPinyin = true;
let fcDeckFilter = 'all';
let fcIndex = 0;
let fcFlipped = false;
let fcShowFrontPinyin = false;
let fcShuffledOrder = null; // null | string[] of vocab IDs

// Typing & Voice Shadowing state
let typingPhaseFilter = 'all';
let typingIndex = 0;
let typingShowHint = true;
let typingResult = null;
let shadowSentenceIdx = 0;
let mediaRecorder = null;
let activeMediaStream = null;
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

// Study Timer state (wall-clock anchored to avoid background tab throttling drift)
let timerState = {
  segmentIndex: -1,
  totalSeconds: 30 * 60,
  remainingSeconds: 30 * 60,
  running: false,
  endTimeMs: null,
  lastTickMs: null,
  intervalId: null,
  elapsedSecondsThisRun: 0,
};

// Cloud, Drawer & Modal state
let cloudUser = null;
let cloudSyncStatus = 'local'; // 'local' | 'synced' | 'syncing' | 'error'
let cloudSyncTimer = null;
let pendingRealtimeRefresh = false;
let activeDrawerLessonId = null;
let activeNotesTimer = null;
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
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1250);
  } catch {
    // ignore
  }
}

function showToast(message, type = 'default') {
  const container = document.getElementById('toast-container');
  if (!container) return;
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

function isModalOpen() {
  const el = document.getElementById('modal-overlay');
  return Boolean(el && !el.classList.contains('hidden'));
}

function isDrawerOpen() {
  const el = document.getElementById('drawer-overlay');
  return Boolean(el && !el.classList.contains('hidden'));
}

function syncOverlayBodyLock() {
  const sidebarOpen = document.getElementById('sidebar')?.classList.contains('open');
  document.body.classList.toggle('overlay-open', isModalOpen() || isDrawerOpen() || Boolean(sidebarOpen));
}

function stopActiveMediaAndAudio() {
  if (isPlayingFullStory) {
    isPlayingFullStory = false;
    activeStoryLineIdx = -1;
  }
  stopMandarinSpeech();

  if (isRecordingVoice) {
    isRecordingVoice = false;
    try {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.onstop = null;
        mediaRecorder.stop();
      }
    } catch {
      // ignore
    }
    if (activeMediaStream) {
      activeMediaStream.getTracks().forEach((t) => t.stop());
      activeMediaStream = null;
    }
    mediaRecorder = null;
  }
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
    cloudSyncTimer = null;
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

async function applyRealtimePull() {
  if (!cloudUser) return;
  // Never clobber an active push or an actively focused form input/textarea
  const activeTag = document.activeElement?.tagName;
  if (cloudSyncTimer || isModalOpen() || activeTag === 'TEXTAREA' || activeTag === 'INPUT') {
    pendingRealtimeRefresh = true;
    return;
  }
  pendingRealtimeRefresh = false;

  try {
    const fresh = await pullWorkspaceFromSupabase(cloudUser.id);
    if (fresh && fresh.lessons) {
      state = fresh;
      migrateStateIfNeeded(state);
      hydrateSeedMetadata(state);
      await saveAppState(state);
      updateSidebarCounters();
      renderCurrentView();
      if (activeDrawerLessonId) openLessonDrawer(activeDrawerLessonId, { preserveScroll: true });
    }
  } catch (err) {
    console.warn('Realtime refresh skipped:', err);
  }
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
      hydrateSeedMetadata(state);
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

    await subscribeRealtimeWorkspace(user.id, applyRealtimePull);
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

function flushPendingNotes() {
  if (!activeNotesTimer) return;
  clearTimeout(activeNotesTimer);
  activeNotesTimer = null;
  persist();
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
    else if (cloudSyncStatus === 'error') dot.classList.add('error');
    else if (cloudUser && cloudSyncStatus === 'synced') dot.classList.add('connected');
  });

  const titleEl = document.getElementById('sidebar-sync-title');
  const subEl = document.getElementById('sidebar-sync-sub');
  if (!titleEl || !subEl) return;

  if (cloudSyncStatus === 'syncing') {
    titleEl.textContent = 'Supabase Syncing...';
    subEl.textContent = cloudUser?.email || 'Updating cloud DB';
  } else if (cloudSyncStatus === 'error' && cloudUser) {
    titleEl.textContent = 'Sync Issue · Retry';
    subEl.textContent = cloudUser.email;
  } else if (cloudUser) {
    titleEl.textContent = 'Supabase Realtime';
    subEl.textContent = cloudUser.email;
  } else {
    titleEl.textContent = 'Supabase Cloud';
    subEl.textContent = 'Local mode · Sign in to sync';
  }
}

// ---------- Timer Engine (Wall-Clock Accurate + Persistent Chrome Indicator) ----------

function resetTimerToSegment(segIdx) {
  stopTimerInterval();
  const phase = getActivePhase();
  timerState.segmentIndex = segIdx;
  const mins = segIdx === -1 ? state.profile.dailyGoalMin || 30 : phase.timerSplits[segIdx]?.minutes || 10;
  timerState.totalSeconds = mins * 60;
  timerState.remainingSeconds = mins * 60;
  timerState.elapsedSecondsThisRun = 0;
  timerState.endTimeMs = null;
  timerState.lastTickMs = null;
  updateAllTimerDisplays();
}

function stopTimerInterval() {
  timerState.running = false;
  timerState.endTimeMs = null;
  timerState.lastTickMs = null;
  if (timerState.intervalId) {
    clearInterval(timerState.intervalId);
    timerState.intervalId = null;
  }
}

function tickTimer() {
  if (!timerState.running || !timerState.endTimeMs) return;
  const now = Date.now();
  const deltaSec = Math.max(0, Math.round((now - (timerState.lastTickMs || now)) / 1000));
  timerState.lastTickMs = now;
  timerState.elapsedSecondsThisRun += deltaSec;

  const remaining = Math.max(0, Math.ceil((timerState.endTimeMs - now) / 1000));
  timerState.remainingSeconds = remaining;

  if (remaining <= 0) {
    timerState.remainingSeconds = 0;
    stopTimerInterval();
    playGentleChime();
    showToast('Study block complete! Great work — log your minutes.', 'success');
  }
  updateAllTimerDisplays();
}

function toggleTimer() {
  if (timerState.running) {
    tickTimer();
    stopTimerInterval();
  } else {
    if (timerState.remainingSeconds <= 0) {
      timerState.remainingSeconds = timerState.totalSeconds;
      timerState.elapsedSecondsThisRun = 0;
    }
    timerState.running = true;
    const now = Date.now();
    timerState.lastTickMs = now;
    timerState.endTimeMs = now + timerState.remainingSeconds * 1000;
    timerState.intervalId = setInterval(tickTimer, 500);
  }
  updateAllTimerDisplays();
}

function updateAllTimerDisplays() {
  const clockStr = formatClock(timerState.remainingSeconds);
  const showMini = timerState.running || (timerState.elapsedSecondsThisRun > 0 && timerState.remainingSeconds > 0);

  // Document title reflects active timer so backgrounded tabs show progress
  document.title = timerState.running ? `${clockStr} · HanziPath` : BASE_DOCUMENT_TITLE;

  // Persistent sidebar & mobile mini-timer widgets
  const sideWidget = document.getElementById('sidebar-timer-widget');
  const sideClock = document.getElementById('sidebar-timer-clock');
  const sideStatus = document.getElementById('sidebar-timer-status');
  const sideToggle = document.getElementById('sidebar-timer-toggle');
  const sideDot = document.getElementById('sidebar-timer-dot');

  if (sideWidget) {
    sideWidget.classList.toggle('hidden', !showMini);
    if (sideClock) sideClock.textContent = clockStr;
    if (sideStatus) sideStatus.textContent = timerState.running ? 'Focusing' : 'Paused';
    if (sideToggle) sideToggle.textContent = timerState.running ? 'Pause' : 'Resume';
    if (sideDot) sideDot.className = `mini-timer-dot ${timerState.running ? 'running' : 'paused'}`;
  }

  const mobChip = document.getElementById('mobile-timer-chip');
  const mobClock = document.getElementById('mobile-timer-clock');
  if (mobChip) {
    mobChip.classList.toggle('hidden', !showMini);
    if (mobClock) mobClock.textContent = clockStr;
  }

  if (currentView === 'dashboard') updateTimerDom();
}

function updateTimerDom() {
  const clockEl = document.getElementById('timer-clock');
  if (!clockEl) return;
  clockEl.textContent = formatClock(timerState.remainingSeconds);

  const toggleEl = document.getElementById('timer-toggle-btn');
  if (toggleEl) {
    toggleEl.innerHTML = timerState.running
      ? `${ICONS.pause(14)} Pause`
      : timerState.elapsedSecondsThisRun > 0
      ? `${ICONS.play(14)} Resume`
      : `${ICONS.play(14)} Start Timer`;
  }
  const statusEl = document.getElementById('timer-status-badge');
  if (statusEl) {
    statusEl.textContent = timerState.running ? 'Focusing' : timerState.elapsedSecondsThisRun > 0 ? 'Paused' : 'Ready';
    statusEl.className = `badge ${timerState.running ? 'badge-vermilion' : timerState.elapsedSecondsThisRun > 0 ? 'badge-gold' : ''}`;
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
  stopActiveMediaAndAudio();
  currentView = view;
  document.querySelectorAll('.nav-item').forEach((btn) => {
    const isActive = btn.dataset.view === view;
    btn.classList.toggle('active', isActive);
    if (isActive) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  closeMobileSidebar();
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.remove('open');
  document.getElementById('mobile-menu-btn')?.setAttribute('aria-expanded', 'false');
  syncOverlayBodyLock();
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
  const todayMins = getMinutesForDate(state.studyLogs, todayStr);
  const goalMins = state.profile.dailyGoalMin || 30;
  const totalMins = getTotalStudyMinutes(state.studyLogs);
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
      const mins = getMinutesForDate(state.studyLogs, iso);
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
      <div class="page-header-copy">
        <h1 class="page-title">Today's Mandarin Studio</h1>
        <p class="page-subtitle">
          Active Focus: <strong>${escapeHtml(activePhase.code)} — ${escapeHtml(activePhase.title)}</strong> (${escapeHtml(activePhase.hsk)} · ${escapeHtml(activePhase.cefr)})
        </p>
      </div>
      <div class="header-actions">
        <button type="button" class="btn btn-primary" id="dash-log-btn">${ICONS.plus(14)} Log Session</button>
        <button type="button" class="btn" id="dash-cloud-btn">${ICONS.cloud(14)} ${cloudUser ? 'Cloud Synced' : 'Cloud Sync'}</button>
      </div>
    </div>

    <section class="stats-grid" aria-label="Study overview">
      <div class="stat-card">
        <div class="stat-label">Study Streak</div>
        <div class="stat-value">${streak} <span class="stat-unit">${streak === 1 ? 'day' : 'days'}</span></div>
        <div class="stat-sub">Today: <strong>${todayMins} / ${goalMins} min</strong></div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total Logged Time</div>
        <div class="stat-value">${(totalMins / 60).toFixed(1)} <span class="stat-unit">hrs</span></div>
        <div class="stat-sub">${totalMins} min across ${state.studyLogs.length} ${state.studyLogs.length === 1 ? 'session' : 'sessions'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Lessons Completed</div>
        <div class="stat-value">${completedLessons} <span class="stat-unit">/ ${state.lessons.length}</span></div>
        <div class="stat-sub">${escapeHtml(activePhase.code)} · ${escapeHtml(activePhase.timeline30m)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Vocabulary Bank</div>
        <div class="stat-value">${state.vocab.length} <span class="stat-unit">words</span></div>
        <div class="stat-sub">${masteredVocab} mastered · ${GRADED_STORIES.length} graded stories</div>
      </div>
    </section>

    <section class="dashboard-grid">
      <div class="card timer-card">
        <div class="card-header-row">
          <div class="card-header-copy">
            <h2 class="card-title">${goalMins}-Minute Focus Timer</h2>
            <p class="card-desc">Run the full daily session or step through ${escapeHtml(activePhase.code)}'s recommended split. Stays live in the sidebar while you study.</p>
          </div>
          <span class="badge card-header-action" id="timer-status-badge">Ready</span>
        </div>

        <div class="timer-segment-pills">
          <button type="button" class="segment-pill ${timerState.segmentIndex === -1 ? 'active' : ''}" data-seg="-1">Full ${goalMins}m Session</button>
          ${activePhase.timerSplits
            .map(
              (seg, i) =>
                `<button type="button" class="segment-pill ${timerState.segmentIndex === i ? 'active' : ''}" data-seg="${i}" title="${escapeHtml(seg.label)}">${seg.minutes}m · ${escapeHtml(seg.label)}</button>`
            )
            .join('')}
        </div>

        <div class="timer-display-wrap">
          <div class="timer-display-top">
            <div>
              <div class="timer-clock" id="timer-clock">${formatClock(timerState.remainingSeconds)}</div>
              <div class="timer-phase-label" id="timer-phase-label"></div>
            </div>
          </div>
          <div class="timer-controls">
            <button type="button" class="btn btn-primary" id="timer-toggle-btn">${ICONS.play(14)} Start Timer</button>
            <button type="button" class="btn" id="timer-reset-btn">${ICONS.reset(14)} Reset</button>
            <button type="button" class="btn btn-jade" id="timer-log-now-btn">${ICONS.check(14)} Log Minutes</button>
          </div>
        </div>

        <div class="progress-track">
          <div class="progress-fill" id="timer-progress-bar" style="width:0%"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header-row">
          <div class="card-header-copy">
            <h2 class="card-title">${escapeHtml(weekdayName)}'s 30-Min Plan</h2>
            <p class="card-desc">${escapeHtml(stage.label)}</p>
          </div>
          <button type="button" class="btn btn-sm btn-ghost card-header-action" id="dash-view-schedule-btn">Full Week ${ICONS.arrowRight(13)}</button>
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

        <div class="quick-launch-grid">
          <button type="button" class="btn btn-xs" id="dash-quick-pinyin">${ICONS.volume(13)} Pinyin Chart</button>
          <button type="button" class="btn btn-xs" id="dash-quick-ear">${ICONS.target(13)} Ear Trainer</button>
          <button type="button" class="btn btn-xs" id="dash-quick-stories">${ICONS.book(13)} Graded Stories</button>
          <button type="button" class="btn btn-xs" id="dash-quick-typing">${ICONS.keyboard(13)} Typing &amp; Voice</button>
        </div>

        ${
          nextLesson
            ? `<div class="next-lesson-box">
                <div class="next-lesson-copy">
                  <div class="section-kicker accent">Next Up Lesson</div>
                  <div style="font-weight:700;font-size:14px;margin-top:3px;">${escapeHtml(nextLesson.title)}</div>
                </div>
                <button type="button" class="btn btn-sm btn-primary" id="dash-open-next-lesson" data-lesson-id="${nextLesson.id}">Open Lesson ${ICONS.arrowRight(13)}</button>
              </div>`
            : ''
        }
      </div>
    </section>

    <section class="dashboard-grid">
      <div class="card">
        <div class="card-header-row">
          <div class="card-header-copy">
            <h2 class="card-title">12-Week Consistency Heatmap</h2>
            <p class="card-desc">Daily study intensity across the past 84 days.</p>
          </div>
          <span class="badge badge-jade card-header-action">${todayMins >= goalMins ? 'Goal Hit Today' : `${Math.max(0, goalMins - todayMins)}m left today`}</span>
        </div>
        <div class="heatmap-grid">${heatmapCols.join('')}</div>
        <div class="heatmap-legend">
          <span>12 weeks ago</span>
          <span class="heatmap-scale" aria-label="Study intensity scale">
            <span>Less</span>
            <span class="heatmap-swatch"></span>
            <span class="heatmap-swatch lvl-1"></span>
            <span class="heatmap-swatch lvl-2"></span>
            <span class="heatmap-swatch lvl-3"></span>
            <span>≥ ${goalMins}m</span>
          </span>
        </div>
      </div>

      <div class="card">
        <div class="card-header-row">
          <div class="card-header-copy">
            <h2 class="card-title">Recent Study Logs</h2>
            <p class="card-desc">Track every completed session toward fluency.</p>
          </div>
          <button type="button" class="btn btn-sm card-header-action" id="dash-quick-30-btn">+ Quick ${goalMins}m</button>
        </div>
        ${
          recentLogs.length === 0
            ? `<div class="empty-state" style="margin-top:14px;padding:24px;">No sessions logged yet. Start the timer above or click <strong>+ Quick ${goalMins}m</strong> after completing Day 1.</div>`
            : `<div class="log-list">
                ${recentLogs
                  .map((log) => {
                    const ph = getPhaseById(log.phaseId);
                    return `
                    <div class="log-row">
                      <div style="min-width:0;">
                        <div style="font-weight:650;">${escapeHtml(log.note || 'Mandarin study session')}</div>
                        <div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(log.date)} · ${escapeHtml(ph?.code || 'General')}</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                        <span class="badge badge-jade">${log.minutes}m</span>
                        <button type="button" class="icon-btn danger-hover delete-log-btn" data-log-id="${log.id}" title="Delete study log" aria-label="Delete study log">${ICONS.close(14)}</button>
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
    const mins = state.profile.dailyGoalMin || 30;
    state.studyLogs.push({
      id: uid('log'),
      date: todayIso(),
      minutes: mins,
      phaseId: state.profile.activePhaseId,
      note: `${getActivePhase().code} daily ${mins}-min session`,
      createdAt: new Date().toISOString(),
    });
    await persist();
    showToast(`Logged ${mins} minutes!`, 'success');
    renderDashboard(root);
  });

  root.querySelectorAll('.delete-log-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.studyLogs = state.studyLogs.filter((l) => l.id !== btn.dataset.logId);
      await persist();
      showToast('Study log removed.');
      renderDashboard(root);
    });
  });
}

// ---------- View 2: Lessons & Roadmap (Partial Results Rendering Preserves Search Focus) ----------

function renderLessonsView(root) {
  const phaseObj = selectedPhaseFilter === 'all' ? null : getPhaseById(selectedPhaseFilter);

  root.innerHTML = `
    <div class="page-header">
      <div class="page-header-copy">
        <h1 class="page-title">Lessons &amp; Zero-to-Expert Roadmap</h1>
        <p class="page-subtitle">HSK 3.0 (Levels 1–9) · Every lesson connects directly to HanziPath’s built-in Pinyin, Ear Trainer, Stories, Grammar, and Vocab studios.</p>
      </div>
      <div class="header-actions">
        <button type="button" class="btn btn-primary" id="add-lesson-btn">${ICONS.plus(14)} Add Custom Lesson</button>
      </div>
    </div>

    <div class="phase-tabs" role="tablist" aria-label="Curriculum phases">
      <button type="button" role="tab" aria-selected="${selectedPhaseFilter === 'all'}" class="phase-tab ${selectedPhaseFilter === 'all' ? 'active' : ''}" data-phase="all">
        <span class="phase-tab-code">All Phases</span>
        <span class="phase-tab-meta">${state.lessons.filter((l) => l.status === 'completed').length}/${state.lessons.length} completed</span>
      </button>
      ${state.phases
        .map((p) => {
          const pLessons = state.lessons.filter((l) => l.phaseId === p.id);
          const pDone = pLessons.filter((l) => l.status === 'completed').length;
          return `
            <button type="button" role="tab" aria-selected="${selectedPhaseFilter === p.id}" class="phase-tab ${selectedPhaseFilter === p.id ? 'active' : ''}" data-phase="${p.id}">
              <span class="phase-tab-code">${escapeHtml(p.code)} ${state.profile.activePhaseId === p.id ? '<span style="color:var(--accent);" title="Active phase">●</span>' : ''}</span>
              <span class="phase-tab-meta">${escapeHtml(p.hsk)} · ${pDone}/${pLessons.length} done</span>
            </button>`;
        })
        .join('')}
    </div>

    ${
      phaseObj
        ? `<section class="phase-banner">
            <div>
              <div class="phase-banner-hanzi" lang="zh-CN">${escapeHtml(phaseObj.code)} · ${escapeHtml(phaseObj.hanzi)}</div>
              <h2>${escapeHtml(phaseObj.title)}</h2>
              <p class="card-desc" style="font-size:13.5px;">${escapeHtml(phaseObj.description)}</p>
              <div class="phase-specs">
                <span class="badge badge-vermilion">${escapeHtml(phaseObj.hsk)} · ${escapeHtml(phaseObj.cefr)}</span>
                <span class="badge badge-jade">${phaseObj.targetWords.toLocaleString()} words · ${phaseObj.targetChars.toLocaleString()} chars</span>
                <span class="badge">${escapeHtml(phaseObj.timeline30m)} at 30m/day</span>
                ${
                  state.profile.activePhaseId !== phaseObj.id
                    ? `<button type="button" class="btn btn-xs btn-primary" id="set-active-phase-btn">Set as Active Phase</button>`
                    : `<span class="badge badge-gold">Active Phase</span>`
                }
              </div>
            </div>
            <div class="checklist-box">
              <div class="section-kicker" id="phase-checklist-counter">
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
      <input type="search" class="input search-input" id="lesson-search" placeholder="Search lessons, summaries, or personal notes..." value="${escapeHtml(lessonSearch)}" aria-label="Search lessons" />
      <select class="select" id="lesson-status-filter" aria-label="Filter by status">
        <option value="all" ${lessonStatusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
        <option value="not_started" ${lessonStatusFilter === 'not_started' ? 'selected' : ''}>Not Started</option>
        <option value="in_progress" ${lessonStatusFilter === 'in_progress' ? 'selected' : ''}>In Progress</option>
        <option value="completed" ${lessonStatusFilter === 'completed' ? 'selected' : ''}>Completed</option>
      </select>
      <select class="select" id="lesson-tag-filter" aria-label="Filter by focus tag">
        <option value="all" ${lessonTagFilter === 'all' ? 'selected' : ''}>All Focuses</option>
        <option value="Phonetics" ${lessonTagFilter === 'Phonetics' ? 'selected' : ''}>Phonetics</option>
        <option value="Everyday" ${lessonTagFilter === 'Everyday' ? 'selected' : ''}>Everyday</option>
        <option value="Travel" ${lessonTagFilter === 'Travel' ? 'selected' : ''}>Travel</option>
        <option value="Work" ${lessonTagFilter === 'Work' ? 'selected' : ''}>Work</option>
        <option value="Business/Tech" ${lessonTagFilter === 'Business/Tech' ? 'selected' : ''}>Business/Tech</option>
      </select>
    </div>

    <div id="lessons-results"></div>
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
        cb.closest('.checklist-item')?.classList.toggle('done', item.done);
        const counter = document.getElementById('phase-checklist-counter');
        if (counter && ph) {
          counter.textContent = `${ph.code} Exit Milestones (${ph.exitChecklist.filter((c) => c.done).length}/${ph.exitChecklist.length})`;
        }
        await persist();
      }
    });
  });

  const renderResults = () => renderLessonsResults(root);
  document.getElementById('lesson-search')?.addEventListener('input', (e) => { lessonSearch = e.target.value; renderResults(); });
  document.getElementById('lesson-status-filter')?.addEventListener('change', (e) => { lessonStatusFilter = e.target.value; renderResults(); });
  document.getElementById('lesson-tag-filter')?.addEventListener('change', (e) => { lessonTagFilter = e.target.value; renderResults(); });
  document.getElementById('add-lesson-btn')?.addEventListener('click', () => openLessonFormModal());

  renderResults();
}

function renderLessonsResults(root) {
  const container = document.getElementById('lessons-results');
  if (!container) return;

  const baseList = state.lessons.filter((l) => (selectedPhaseFilter === 'all' ? true : l.phaseId === selectedPhaseFilter));
  const filteredLessons = baseList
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

  const hasFilter = Boolean(lessonSearch.trim() || lessonStatusFilter !== 'all' || lessonTagFilter !== 'all');

  container.innerHTML = `
    <div class="results-meta-bar">
      <span>Showing ${filteredLessons.length} of ${baseList.length} ${baseList.length === 1 ? 'lesson' : 'lessons'}</span>
      ${hasFilter ? `<button type="button" class="btn btn-xs btn-ghost" id="clear-lesson-filters">Clear filters</button>` : ''}
    </div>
    ${
      filteredLessons.length === 0
        ? `<div class="empty-state">No lessons match your current filter.</div>`
        : `<div class="lesson-list">
            ${filteredLessons
              .map((l) => {
                const ph = getPhaseById(l.phaseId);
                const { done: checkDone, total: checkTotal } = countMarkdownCheckboxes(l.guide);
                const statusBadge =
                  l.status === 'completed'
                    ? '<span class="badge badge-jade">Completed</span>'
                    : l.status === 'in_progress'
                    ? '<span class="badge badge-vermilion">In Progress</span>'
                    : '<span class="badge">Not Started</span>';
                return `
                  <article class="lesson-card ${l.status}" data-lesson-id="${l.id}" tabindex="0">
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
                        ${checkTotal > 0 ? `<span class="badge">${checkDone}/${checkTotal} steps</span>` : ''}
                        ${l.storyId ? `<span class="badge badge-jade">Built-In Story</span>` : ''}
                        ${l.userNotes?.trim() ? `<span class="badge">Has Notes</span>` : ''}
                      </div>
                    </div>
                    <div class="lesson-actions">
                      <button type="button" class="btn btn-sm toggle-complete-btn" data-lesson-id="${l.id}">
                        ${l.status === 'completed' ? 'Reopen' : 'Mark Done'}
                      </button>
                    </div>
                  </article>`;
              })
              .join('')}
          </div>`
    }
  `;

  document.getElementById('clear-lesson-filters')?.addEventListener('click', () => {
    lessonSearch = '';
    lessonStatusFilter = 'all';
    lessonTagFilter = 'all';
    renderLessonsView(root);
  });

  container.querySelectorAll('.lesson-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.toggle-complete-btn')) return;
      openLessonDrawer(card.dataset.lessonId);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target === card) openLessonDrawer(card.dataset.lessonId);
    });
  });

  container.querySelectorAll('.toggle-complete-btn').forEach((btn) => {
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

// ---------- Lesson Workspace Drawer ----------

function getLessonNotesPlaceholder(phaseId) {
  if (phaseId === 'phase-0') return 'Practice typing nihao, qingwen, xiexie, or jot down tricky tone pairs...';
  if (phaseId === 'phase-1' || phaseId === 'phase-2') return 'Write 3–4 original Mandarin sentences or travel/daily phrases from this lesson...';
  return 'Draft workplace replies, technical terms, or formal/spoken rewrites for this lesson...';
}

function openLessonDrawer(lessonId, { preserveScroll = false } = {}) {
  const lesson = state.lessons.find((l) => l.id === lessonId);
  if (!lesson) return;

  const prevScroll = preserveScroll ? document.querySelector('#drawer-panel .drawer-body')?.scrollTop || 0 : 0;
  flushPendingNotes();
  activeDrawerLessonId = lessonId;

  const overlay = document.getElementById('drawer-overlay');
  const panel = document.getElementById('drawer-panel');
  const ph = getPhaseById(lesson.phaseId);
  const linkedMaterials = (lesson.materialIds || []).map((id) => state.materials.find((m) => m.id === id)).filter(Boolean);
  const availableToLink = state.materials.filter((m) => !(lesson.materialIds || []).includes(m.id));
  const linkedStory = lesson.storyId ? GRADED_STORIES.find((s) => s.id === lesson.storyId) : null;
  const { done: checkDone, total: checkTotal } = countMarkdownCheckboxes(lesson.guide);

  const lessonVocab =
    lesson.vocabIds && lesson.vocabIds.length
      ? lesson.vocabIds.map((vid) => state.vocab.find((v) => v.id === vid)).filter(Boolean)
      : state.vocab.filter((v) => v.phaseId === lesson.phaseId).slice(0, 8);

  const allStudioTools = [
    { key: 'pinyin', id: 'drawer-open-pinyin-btn', icon: ICONS.volume(14), label: 'Pinyin Chart' },
    { key: 'ear', id: 'drawer-open-ear-btn', icon: ICONS.target(14), label: 'Ear & Tone Trainer' },
    { key: 'characters', id: 'drawer-open-chars-btn', icon: '<span lang="zh-CN" style="font-weight:700;">字</span>', label: 'Character Explorer' },
    { key: 'grammar', id: 'drawer-open-grammar-btn', icon: ICONS.bookmark(14), label: 'Grammar Handbook' },
    { key: 'typing', id: 'drawer-open-typing-btn', icon: ICONS.keyboard(14), label: 'Typing & Voice' },
    { key: 'flashcards', id: 'drawer-open-fc-btn', icon: ICONS.cards(14), label: 'Flashcards' },
  ];

  const primaryTool = allStudioTools.find((t) => t.key === lesson.labTab);
  const secondaryTools = allStudioTools.filter((t) => t.key !== lesson.labTab);

  panel.innerHTML = `
    <div class="drawer-header">
      <div style="min-width:0;flex:1;">
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <span class="badge badge-vermilion">${escapeHtml(ph?.code || '')} · ${escapeHtml(ph?.hsk || '')}</span>
          <span class="badge">${lesson.durationMin || 30} min</span>
          ${(lesson.tags || []).map((t) => `<span class="badge ${tagBadgeClass(t)}">${escapeHtml(t)}</span>`).join('')}
        </div>
        <h2 style="margin:8px 0 4px;font-size:19px;line-height:1.3;">${escapeHtml(lesson.title)}</h2>
        <p class="card-desc">${escapeHtml(lesson.summary || '')}</p>
      </div>
      <button type="button" class="icon-btn" id="close-drawer-btn" aria-label="Close lesson workspace">${ICONS.close(18)}</button>
    </div>

    <div class="drawer-body">
      <div class="drawer-status-bar">
        <div style="display:flex;align-items:center;gap:8px;">
          <label for="drawer-status-select" style="font-size:12.5px;font-weight:650;color:var(--ink-secondary);">Status</label>
          <select class="select" id="drawer-status-select" style="padding:5px 10px;">
            <option value="not_started" ${lesson.status === 'not_started' ? 'selected' : ''}>Not Started</option>
            <option value="in_progress" ${lesson.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
            <option value="completed" ${lesson.status === 'completed' ? 'selected' : ''}>Completed</option>
          </select>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-jade" id="drawer-log-time-btn">+ Log ${lesson.durationMin || 30}m</button>
          <button type="button" class="btn btn-sm" id="drawer-edit-lesson-btn">Edit</button>
          <button type="button" class="btn btn-sm btn-danger" id="drawer-delete-lesson-btn">Delete</button>
        </div>
      </div>

      <!-- Built-In Study Resources & Recommended Launchers -->
      <div>
        <div class="section-kicker accent" style="margin-bottom:8px;">Recommended Tools &amp; Handbooks</div>

        <div class="drawer-tools-primary">
          ${linkedStory ? `<button type="button" class="btn btn-sm btn-primary" id="drawer-open-story-btn">${ICONS.book(14)} Open Story: <span lang="zh-CN">${escapeHtml(linkedStory.title)}</span></button>` : ''}
          ${primaryTool ? `<button type="button" class="btn btn-sm btn-primary" id="${primaryTool.id}">${primaryTool.icon} Open ${primaryTool.label}</button>` : ''}
        </div>

        <div class="drawer-tools-secondary">
          ${secondaryTools.map((t) => `<button type="button" class="btn btn-xs" id="${t.id}">${t.icon} ${t.label}</button>`).join('')}
        </div>

        ${
          linkedMaterials.length > 0
            ? `<div class="drawer-materials-grid">
                ${linkedMaterials
                  .map(
                    (m) => `
                  <div class="drawer-mat-chip">
                    <div style="min-width:0;flex:1;">
                      <div style="font-weight:650;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(m.title)}">${escapeHtml(m.title)}</div>
                      <div style="font-size:11.5px;color:var(--ink-muted);">${escapeHtml(m.type)}</div>
                    </div>
                    <div style="display:flex;gap:4px;flex-shrink:0;align-items:center;">
                      <button type="button" class="btn btn-xs btn-primary drawer-preview-mat-btn" data-mat-id="${m.id}">Read</button>
                      <button type="button" class="icon-btn danger-hover drawer-unlink-mat-btn" data-mat-id="${m.id}" title="Unlink material" aria-label="Unlink ${escapeHtml(m.title)}" style="padding:3px 5px;">${ICONS.close(13)}</button>
                    </div>
                  </div>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        ${
          availableToLink.length > 0
            ? `<div class="drawer-attach-row">
                <select class="select" id="drawer-link-material-select" aria-label="Attach material from Vault">
                  <option value="">+ Attach handbook, note, or file from Vault...</option>
                  ${availableToLink.map((m) => `<option value="${m.id}">${escapeHtml(m.title)} (${escapeHtml(m.type)})</option>`).join('')}
                </select>
                <button type="button" class="btn btn-sm" id="drawer-link-material-btn" style="flex-shrink:0;">Attach</button>
              </div>`
            : ''
        }
      </div>

      ${
        lesson.guide
          ? `<div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                <span class="section-kicker">Lesson Guide (Check Off Steps)</span>
                ${checkTotal > 0 ? `<span class="badge ${checkDone === checkTotal ? 'badge-jade' : ''}" id="drawer-guide-progress">${checkDone}/${checkTotal} done</span>` : ''}
              </div>
              <div class="md-prose card" id="drawer-lesson-guide" style="padding:16px 18px;">${renderMarkdown(lesson.guide, { interactiveChecks: true })}</div>
            </div>`
          : ''
      }

      ${
        lesson.showToneQuickBar
          ? `<div>
              <div class="section-kicker" style="margin-bottom:8px;">
                Built-In Audio Practice: 4 Tones + Neutral (Click to Hear)
              </div>
              <div class="drawer-tone-bar">
                ${[
                  { t: '1st (55)', zh: '妈', py: 'mā', desc: 'High flat' },
                  { t: '2nd (35)', zh: '麻', py: 'má', desc: 'Rising' },
                  { t: '3rd (21)', zh: '马', py: 'mǎ', desc: 'Low flat' },
                  { t: '4th (51)', zh: '骂', py: 'mà', desc: 'Sharp fall' },
                  { t: 'Neutral', zh: '吗', py: 'ma', desc: 'Light tap' },
                ]
                  .map(
                    (item) => `
                  <button type="button" class="tone-cell-btn speak-btn" data-text="${item.zh}" data-slow="0" aria-label="Play ${item.t}: ${item.py} (${item.zh})">
                    <div class="tone-cell-pair">${item.t}</div>
                    <div class="tone-cell-hanzi" lang="zh-CN">${item.zh}</div>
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
                <span class="section-kicker">Lesson Vocabulary Audio Cards (${lessonVocab.length})</span>
                <span style="font-size:11.5px;color:var(--ink-muted);">Normal · 0.6x Slow</span>
              </div>
              <div class="drawer-vocab-grid">
                ${lessonVocab
                  .map(
                    (v) => `
                  <div class="drawer-vocab-item">
                    <div class="drawer-vocab-head">
                      <span class="drawer-vocab-zh" lang="zh-CN">${escapeHtml(v.hanzi)}</span>
                      <div class="speak-group">
                        <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="0" title="Listen normal speed" aria-label="Speak ${escapeHtml(v.hanzi)}">${ICONS.volume(12)}</button>
                        <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="1" title="Listen slowly (0.6x)" aria-label="Speak ${escapeHtml(v.hanzi)} slowly">0.6x</button>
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
          <label for="drawer-notes-input" class="section-kicker">Your Lesson Notes (Markdown)</label>
          <span style="font-size:11.5px;color:var(--ink-muted);" id="notes-save-indicator">${cloudUser ? 'Auto-saved to Supabase' : 'Auto-saved locally'}</span>
        </div>
        <textarea class="textarea" id="drawer-notes-input" rows="5" placeholder="${escapeHtml(getLessonNotesPlaceholder(lesson.phaseId))}">${escapeHtml(lesson.userNotes || '')}</textarea>
      </div>
    </div>
  `;

  overlay.classList.remove('hidden');
  overlay.setAttribute('aria-hidden', 'false');
  syncOverlayBodyLock();

  if (preserveScroll) {
    const bodyEl = panel.querySelector('.drawer-body');
    if (bodyEl) bodyEl.scrollTop = prevScroll;
  }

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

  // Bind guide checkboxes in-place (preserves scroll position & notes focus!)
  const bindGuideCheckboxes = () => {
    panel.querySelectorAll('#drawer-lesson-guide .md-check-input').forEach((cb) => {
      cb.addEventListener('change', async () => {
        lesson.guide = toggleMarkdownCheckbox(lesson.guide || '', Number(cb.dataset.checkIndex));
        const li = cb.closest('.md-check');
        if (li) li.classList.toggle('is-done', cb.checked);
        const progEl = document.getElementById('drawer-guide-progress');
        if (progEl) {
          const counts = countMarkdownCheckboxes(lesson.guide);
          progEl.textContent = `${counts.done}/${counts.total} done`;
          progEl.className = `badge ${counts.done === counts.total ? 'badge-jade' : ''}`;
        }
        await persist();
      });
    });
  };
  bindGuideCheckboxes();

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

  document.getElementById('drawer-notes-input')?.addEventListener('input', (e) => {
    lesson.userNotes = e.target.value;
    const ind = document.getElementById('notes-save-indicator');
    if (ind) ind.textContent = 'Saving...';
    if (activeNotesTimer) clearTimeout(activeNotesTimer);
    activeNotesTimer = setTimeout(async () => {
      activeNotesTimer = null;
      await persist();
      const curInd = document.getElementById('notes-save-indicator');
      if (curInd) curInd.textContent = cloudUser ? 'Synced to Supabase' : 'Saved locally';
    }, 450);
  });

  document.getElementById('drawer-edit-lesson-btn')?.addEventListener('click', () => openLessonFormModal(lesson));
  document.getElementById('drawer-delete-lesson-btn')?.addEventListener('click', () => {
    openConfirmModal({
      title: 'Delete Lesson?',
      message: `Remove "${lesson.title}" and its notes from your curriculum?`,
      confirmLabel: 'Delete Lesson',
      danger: true,
      onConfirm: async () => {
        state.lessons = state.lessons.filter((l) => l.id !== lesson.id);
        await persist();
        closeLessonDrawer();
        showToast('Lesson deleted.');
        renderCurrentView();
      },
    });
  });

  document.getElementById('drawer-link-material-btn')?.addEventListener('click', async () => {
    const matId = document.getElementById('drawer-link-material-select')?.value;
    if (!matId) return;
    lesson.materialIds = [...(lesson.materialIds || []), matId];
    await persist();
    openLessonDrawer(lesson.id, { preserveScroll: true });
  });

  panel.querySelectorAll('.drawer-unlink-mat-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      lesson.materialIds = (lesson.materialIds || []).filter((id) => id !== btn.dataset.matId);
      await persist();
      openLessonDrawer(lesson.id, { preserveScroll: true });
    });
  });

  panel.querySelectorAll('.drawer-preview-mat-btn').forEach((btn) => {
    btn.addEventListener('click', () => openMaterialPreviewModal(btn.dataset.matId));
  });
}

function closeLessonDrawer() {
  flushPendingNotes();
  activeDrawerLessonId = null;
  const overlay = document.getElementById('drawer-overlay');
  overlay.classList.add('hidden');
  overlay.setAttribute('aria-hidden', 'true');
  syncOverlayBodyLock();
  renderCurrentView();
  if (pendingRealtimeRefresh) applyRealtimePull();
}

// ---------- View 3: Stories & Grammar ----------

function renderStoriesAndGrammarView(root) {
  root.innerHTML = `
    <div class="page-header">
      <div class="page-header-copy">
        <h1 class="page-title">Built-In Graded Stories &amp; Grammar</h1>
        <p class="page-subtitle">Original Simplified Mandarin readers, travel dialogues, workplace chats, AI essays, and A1–C2 grammar — all with native audio.</p>
      </div>
    </div>

    <div class="subtabs" role="tablist">
      <button type="button" role="tab" aria-selected="${storiesSubtab === 'stories'}" class="subtab ${storiesSubtab === 'stories' ? 'active' : ''}" data-subtab="stories">
        ${ICONS.book(14)} Graded Stories &amp; Dialogues (${GRADED_STORIES.length})
      </button>
      <button type="button" role="tab" aria-selected="${storiesSubtab === 'grammar'}" class="subtab ${storiesSubtab === 'grammar' ? 'active' : ''}" data-subtab="grammar">
        ${ICONS.bookmark(14)} Grammar Handbook (${GRAMMAR_LIBRARY.length} Units)
      </button>
    </div>

    <div id="stories-subview"></div>
  `;

  root.querySelectorAll('.subtab').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopActiveMediaAndAudio();
      storiesSubtab = btn.dataset.subtab;
      renderStoriesAndGrammarView(root);
    });
  });

  const sub = document.getElementById('stories-subview');
  if (storiesSubtab === 'stories') renderStoriesReader(sub);
  else renderGrammarHandbook(sub);
}

function updateStoryPlaybackHighlight() {
  document.querySelectorAll('.story-line').forEach((el, idx) => {
    const active = isPlayingFullStory && idx === activeStoryLineIdx;
    el.classList.toggle('speaking', active);
    if (active) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  const playBtn = document.getElementById('story-play-all-btn');
  if (playBtn) {
    playBtn.innerHTML = isPlayingFullStory ? `${ICONS.stop(13)} Stop Audio` : `${ICONS.volume(14)} Play Full Story`;
    playBtn.classList.toggle('btn-danger', isPlayingFullStory);
    playBtn.classList.toggle('btn-primary', !isPlayingFullStory);
  }
}

function renderStoriesReader(container) {
  const story = GRADED_STORIES.find((s) => s.id === selectedStoryId) || GRADED_STORIES[0];
  const quizAnsweredCount = story.quiz.filter((_, idx) => storyQuizAnswers[`${story.id}-${idx}`] !== undefined).length;
  const quizCorrectCount = story.quiz.filter((q, idx) => storyQuizAnswers[`${story.id}-${idx}`] === q.answer).length;

  container.innerHTML = `
    <div class="mobile-story-picker">
      <label for="mobile-story-select" class="section-kicker" style="display:block;margin-bottom:6px;">Select Graded Story (${GRADED_STORIES.length})</label>
      <select class="select" id="mobile-story-select" style="width:100%;">
        ${GRADED_STORIES.map(
          (s) => `<option value="${s.id}" ${s.id === story.id ? 'selected' : ''}>${escapeHtml(s.level)} · ${escapeHtml(s.title)} — ${escapeHtml(s.titleEn)}</option>`
        ).join('')}
      </select>
    </div>

    <div class="story-layout">
      <div class="story-list" aria-label="Graded stories list">
        ${GRADED_STORIES.map(
          (s) => `
          <button type="button" class="story-list-item ${s.id === story.id ? 'active' : ''}" data-story-id="${s.id}">
            <div style="display:flex;gap:5px;align-items:center;margin-bottom:4px;">
              <span class="badge badge-vermilion">${escapeHtml(s.level)}</span>
              <span class="badge ${tagBadgeClass(s.tag)}">${escapeHtml(s.tag)}</span>
            </div>
            <div style="font-family:var(--font-hanzi);font-weight:700;font-size:15.5px;" lang="zh-CN">${escapeHtml(s.title)}</div>
            <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">${escapeHtml(s.titleEn)}</div>
          </button>`
        ).join('')}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;padding-bottom:14px;border-bottom:1px solid var(--border);margin-bottom:16px;">
          <div style="flex:1 1 280px;min-width:0;">
            <div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap;">
              <span class="badge badge-vermilion">${escapeHtml(story.level)}</span>
              <span class="badge ${tagBadgeClass(story.tag)}">${escapeHtml(story.tag)}</span>
            </div>
            <h2 style="margin:0;font-family:var(--font-hanzi);font-size:24px;" lang="zh-CN">${escapeHtml(story.title)}</h2>
            <div style="font-size:14px;color:var(--ink-secondary);margin-top:2px;font-weight:600;">${escapeHtml(story.titleEn)}</div>
            <p class="card-desc" style="margin-top:6px;">${escapeHtml(story.summary)}</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;max-width:100%;">
            <button type="button" class="btn btn-sm ${isPlayingFullStory ? 'btn-danger' : 'btn-primary'}" id="story-play-all-btn">
              ${isPlayingFullStory ? `${ICONS.stop(13)} Stop Audio` : `${ICONS.volume(14)} Play Full Story`}
            </button>
            <button type="button" class="btn btn-sm ${storySlowMode ? 'btn-primary' : ''}" id="story-toggle-slow-btn" title="Slow playback for full story">
              ${ICONS.slow(13)} ${storySlowMode ? '0.6x' : '1.0x'}
            </button>
            <button type="button" class="btn btn-sm ${storyShowPinyin ? 'btn-jade' : ''}" id="story-toggle-py-btn">Pinyin: ${storyShowPinyin ? 'ON' : 'OFF'}</button>
            <button type="button" class="btn btn-sm ${storyShowEnglish ? 'btn-jade' : ''}" id="story-toggle-en-btn">English: ${storyShowEnglish ? 'ON' : 'OFF'}</button>
          </div>
        </div>

        <div>
          ${story.lines
            .map(
              (line, idx) => `
            <div class="story-line ${isPlayingFullStory && activeStoryLineIdx === idx ? 'speaking' : ''}" id="story-line-${idx}">
              <div style="min-width:0;flex:1;">
                <div class="story-speaker">${escapeHtml(line.speaker)}</div>
                <div class="story-zh" lang="zh-CN">${escapeHtml(line.zh)}</div>
                ${storyShowPinyin ? `<div class="story-py">${escapeHtml(line.py)}</div>` : ''}
                ${storyShowEnglish ? `<div class="story-en">${escapeHtml(line.en)}</div>` : ''}
              </div>
              <div class="speak-group" style="flex-shrink:0;">
                <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(line.zh)}" data-slow="0" title="Listen normal speed" aria-label="Speak line ${idx + 1}">${ICONS.volume(13)}</button>
                <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(line.zh)}" data-slow="1" title="Listen slowly (0.6x)" aria-label="Speak line ${idx + 1} slowly">0.6x</button>
              </div>
            </div>`
            )
            .join('')}
        </div>

        <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);">
          <div class="section-kicker" style="margin-bottom:8px;">Key Story Vocabulary (Save to Vocab Bank)</div>
          <div class="drawer-vocab-grid">
            ${story.vocab
              .map((v, i) => {
                const alreadySaved = state.vocab.some((existing) => existing.hanzi === v.hanzi);
                return `
                  <div class="drawer-vocab-item">
                    <div class="drawer-vocab-head">
                      <span class="drawer-vocab-zh" lang="zh-CN">${escapeHtml(v.hanzi)}</span>
                      <div class="speak-group">
                        <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="0" aria-label="Speak ${escapeHtml(v.hanzi)}">${ICONS.volume(12)}</button>
                        <button type="button" class="btn btn-xs ${alreadySaved ? 'btn-jade' : 'btn-primary'} save-story-vocab-btn" data-vidx="${i}" ${alreadySaved ? 'disabled' : ''}>${alreadySaved ? 'Saved' : '+ Save'}</button>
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
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
            <span class="section-kicker">Comprehension Check</span>
            ${
              quizAnsweredCount > 0
                ? `<div style="display:flex;align-items:center;gap:8px;">
                    <span class="badge ${quizCorrectCount === story.quiz.length ? 'badge-jade' : 'badge-gold'}">${quizCorrectCount}/${story.quiz.length} Correct</span>
                    <button type="button" class="btn btn-xs btn-ghost" id="story-reset-quiz-btn">Reset</button>
                  </div>`
                : ''
            }
          </div>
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
                        return `<button type="button" class="quiz-choice-btn story-quiz-btn ${cls}" data-qidx="${qIdx}" data-opt="${optIdx}" style="padding:7px 12px;font-size:13px;">${escapeHtml(opt)}</button>`;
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

  document.getElementById('mobile-story-select')?.addEventListener('change', (e) => {
    stopActiveMediaAndAudio();
    selectedStoryId = e.target.value;
    renderStoriesReader(container);
  });

  container.querySelectorAll('.story-list-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopActiveMediaAndAudio();
      selectedStoryId = btn.dataset.storyId;
      renderStoriesReader(container);
    });
  });

  document.getElementById('story-toggle-py-btn')?.addEventListener('click', () => { storyShowPinyin = !storyShowPinyin; renderStoriesReader(container); });
  document.getElementById('story-toggle-en-btn')?.addEventListener('click', () => { storyShowEnglish = !storyShowEnglish; renderStoriesReader(container); });
  document.getElementById('story-toggle-slow-btn')?.addEventListener('click', () => { storySlowMode = !storySlowMode; renderStoriesReader(container); });

  document.getElementById('story-play-all-btn')?.addEventListener('click', () => {
    if (isPlayingFullStory) {
      stopActiveMediaAndAudio();
      updateStoryPlaybackHighlight();
      return;
    }
    isPlayingFullStory = true;
    activeStoryLineIdx = 0;
    const ok = speakMandarinSequence(
      story.lines.map((l) => l.zh),
      {
        slow: storySlowMode,
        onLineStart: (idx) => {
          activeStoryLineIdx = idx;
          updateStoryPlaybackHighlight();
        },
        onComplete: () => {
          isPlayingFullStory = false;
          activeStoryLineIdx = -1;
          updateStoryPlaybackHighlight();
        },
      }
    );
    if (!ok) {
      isPlayingFullStory = false;
      activeStoryLineIdx = -1;
      showToast('Speech synthesis unavailable in this browser.', 'error');
    }
    updateStoryPlaybackHighlight();
  });

  document.getElementById('story-reset-quiz-btn')?.addEventListener('click', () => {
    story.quiz.forEach((_, idx) => { delete storyQuizAnswers[`${story.id}-${idx}`]; });
    renderStoriesReader(container);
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
  container.innerHTML = `
    <div class="filter-bar">
      <input type="search" class="input search-input" id="grammar-search" placeholder="Search grammar (e.g., 把, 了, 就, 书面语)..." value="${escapeHtml(grammarSearch)}" aria-label="Search grammar units" />
      <select class="select" id="grammar-phase-filter" aria-label="Filter grammar by phase">
        <option value="all" ${grammarPhaseFilter === 'all' ? 'selected' : ''}>All Phases (A1–C2)</option>
        ${state.phases.map((p) => `<option value="${p.id}" ${grammarPhaseFilter === p.id ? 'selected' : ''}>${escapeHtml(p.code)} (${escapeHtml(p.hsk)})</option>`).join('')}
      </select>
    </div>
    <div id="grammar-results"></div>
  `;

  document.getElementById('grammar-search')?.addEventListener('input', (e) => { grammarSearch = e.target.value; renderGrammarResults(container); });
  document.getElementById('grammar-phase-filter')?.addEventListener('change', (e) => { grammarPhaseFilter = e.target.value; renderGrammarResults(container); });
  renderGrammarResults(container);
}

function renderGrammarResults(parentContainer) {
  const resultsEl = document.getElementById('grammar-results');
  if (!resultsEl) return;

  const filtered = GRAMMAR_LIBRARY.filter((g) => {
    if (grammarPhaseFilter !== 'all' && g.phaseId !== grammarPhaseFilter) return false;
    if (!grammarSearch.trim()) return true;
    const q = grammarSearch.toLowerCase();
    return (
      g.title.toLowerCase().includes(q) ||
      g.formula.toLowerCase().includes(q) ||
      g.explanation.toLowerCase().includes(q) ||
      g.examples.some((ex) => ex.zh.includes(grammarSearch.trim()) || ex.en.toLowerCase().includes(q))
    );
  });

  const hasFilter = Boolean(grammarSearch.trim() || grammarPhaseFilter !== 'all');

  resultsEl.innerHTML = `
    <div class="results-meta-bar">
      <span>Showing ${filtered.length} of ${GRAMMAR_LIBRARY.length} grammar units</span>
      ${hasFilter ? `<button type="button" class="btn btn-xs btn-ghost" id="clear-grammar-filters">Clear filters</button>` : ''}
    </div>
    ${
      filtered.length === 0
        ? `<div class="empty-state">No grammar units match "${escapeHtml(grammarSearch)}". Try searching for 把, 了, 就, or switch to All Phases.</div>`
        : filtered
            .map(
              (g) => `
          <article class="grammar-card">
            <div class="card-header-row" style="align-items:center;">
              <h3 style="margin:0;font-size:17px;">${escapeHtml(g.title)}</h3>
              <span class="badge badge-vermilion card-header-action">${escapeHtml(g.level)}</span>
            </div>
            <div class="grammar-formula">${escapeHtml(g.formula)}</div>
            <p style="margin:6px 0 10px;color:var(--ink-secondary);font-size:13.5px;">${escapeHtml(g.explanation)}</p>
            <div class="callout" style="margin-bottom:12px;"><strong>Watch Out:</strong> ${escapeHtml(g.mistake)}</div>
            <div style="display:flex;flex-direction:column;gap:7px;">
              ${g.examples
                .map(
                  (ex) => `
                <div class="log-row">
                  <div style="min-width:0;">
                    <div style="font-family:var(--font-hanzi);font-size:16px;font-weight:600;" lang="zh-CN">${escapeHtml(ex.zh)}</div>
                    <div style="font-size:12.5px;color:var(--accent);">${escapeHtml(ex.py)}</div>
                    <div style="font-size:12.5px;color:var(--ink-secondary);">${escapeHtml(ex.en)}</div>
                  </div>
                  <div class="speak-group" style="flex-shrink:0;">
                    <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(ex.zh)}" data-slow="0" aria-label="Speak example">${ICONS.volume(12)}</button>
                    <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(ex.zh)}" data-slow="1" aria-label="Speak example slowly">0.6x</button>
                  </div>
                </div>`
                )
                .join('')}
            </div>
          </article>`
            )
            .join('')
    }
  `;

  document.getElementById('clear-grammar-filters')?.addEventListener('click', () => {
    grammarSearch = '';
    grammarPhaseFilter = 'all';
    renderGrammarHandbook(parentContainer);
  });
  bindSpeakButtons(resultsEl);
}

// ---------- View 4: Practice Studio ----------

function renderPracticeStudioView(root) {
  root.innerHTML = `
    <div class="page-header">
      <div class="page-header-copy">
        <h1 class="page-title">Built-In Practice Studio</h1>
        <p class="page-subtitle">Pinyin Chart, Blind Ear Trainer, Character Anatomy, Vocab Bank, Flashcards SRS, Typing Drills &amp; Voice Shadowing.</p>
      </div>
      <div class="header-actions">
        <button type="button" class="btn btn-primary" id="add-vocab-btn">${ICONS.plus(14)} Add Word</button>
        <button type="button" class="btn" id="export-anki-btn">Export CSV</button>
      </div>
    </div>

    <div class="subtabs" role="tablist">
      <button type="button" role="tab" aria-selected="${practiceSubtab === 'pinyin'}" class="subtab ${practiceSubtab === 'pinyin' ? 'active' : ''}" data-subtab="pinyin">${ICONS.volume(14)} Pinyin Chart</button>
      <button type="button" role="tab" aria-selected="${practiceSubtab === 'ear'}" class="subtab ${practiceSubtab === 'ear' ? 'active' : ''}" data-subtab="ear">${ICONS.target(14)} Ear &amp; Tone Trainer</button>
      <button type="button" role="tab" aria-selected="${practiceSubtab === 'characters'}" class="subtab ${practiceSubtab === 'characters' ? 'active' : ''}" data-subtab="characters"><span lang="zh-CN" style="font-weight:700;">字</span> Characters &amp; Radicals</button>
      <button type="button" role="tab" aria-selected="${practiceSubtab === 'vocab'}" class="subtab ${practiceSubtab === 'vocab' ? 'active' : ''}" data-subtab="vocab">Vocab Bank (${state.vocab.length})</button>
      <button type="button" role="tab" aria-selected="${practiceSubtab === 'flashcards'}" class="subtab ${practiceSubtab === 'flashcards' ? 'active' : ''}" data-subtab="flashcards">${ICONS.cards(14)} Flashcards</button>
      <button type="button" role="tab" aria-selected="${practiceSubtab === 'typing'}" class="subtab ${practiceSubtab === 'typing' ? 'active' : ''}" data-subtab="typing">${ICONS.keyboard(14)} Typing &amp; Voice</button>
    </div>

    <div id="practice-subview"></div>
  `;

  root.querySelectorAll('.subtab').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopActiveMediaAndAudio();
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
      <p class="card-desc" style="font-size:13.5px;">Click any tone button to hear exact Mainland Mandarin (zh-CN) pronunciation. Dashed cells (—) mark natural tone gaps in Mandarin.</p>
      <button type="button" class="btn btn-sm ${pinyinSlowMode ? 'btn-primary' : ''}" id="pinyin-slow-toggle">${ICONS.slow(14)} Slow Speed (0.6x): ${pinyinSlowMode ? 'ON' : 'OFF'}</button>
    </div>

    ${PINYIN_GROUPS.map(
      (grp) => `
      <div class="card" style="margin-bottom:16px;">
        <div class="card-header-row" style="align-items:center;">
          <h2 class="card-title">${escapeHtml(grp.title)}</h2>
          <span class="badge badge-vermilion card-header-action">${escapeHtml(grp.badge)}</span>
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
                  .map((t) =>
                    t.gap
                      ? `<button type="button" class="pinyin-tone-btn is-gap" disabled title="No common Mandarin syllable for this tone" aria-label="No common syllable">
                           <span class="pinyin-tone-py">—</span>
                           <span class="pinyin-tone-zh">&nbsp;</span>
                         </button>`
                      : `<button type="button" class="pinyin-tone-btn speak-btn" data-text="${escapeHtml(t.zh)}" data-slow="${pinyinSlowMode ? '1' : '0'}" title="Play ${escapeHtml(t.py)} (${escapeHtml(t.zh)})">
                           <span class="pinyin-tone-py">${escapeHtml(t.py)}</span>
                           <span class="pinyin-tone-zh" lang="zh-CN">${escapeHtml(t.zh)}</span>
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
  const prevZh = earCurrentItem?.zh;
  earAnswered = null;
  if (earMode === 'single_tones') {
    const pool = EAR_TRAINER_MODES.single_tones.filter((item) => item.zh !== prevZh);
    earCurrentItem = pool[Math.floor(Math.random() * pool.length)];
  } else if (earMode === 'pinyin_traps') {
    const pool = EAR_TRAINER_MODES.pinyin_traps.filter((item) => item.zh !== prevZh);
    earCurrentItem = pool[Math.floor(Math.random() * pool.length)];
  } else {
    const flat = TONE_PAIR_MATRIX.flat();
    const candidates = flat.filter((item) => item.hanzi !== prevZh);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    const distractors = [];
    while (distractors.length < 3) {
      const cand = flat[Math.floor(Math.random() * flat.length)];
      if (cand.pair !== pick.pair && !distractors.includes(cand.pair)) distractors.push(cand.pair);
    }
    const choices = [pick.pair, ...distractors].sort(() => Math.random() - 0.5);
    earCurrentItem = { zh: pick.hanzi, py: pick.pinyin, answer: pick.pair, choices, meaning: pick.meaning };
  }
}

function getEarChoices() {
  if (earMode === 'single_tones') {
    return [
      { val: '1', text: '1st Tone (55 · Flat)' },
      { val: '2', text: '2nd Tone (35 · Rising)' },
      { val: '3', text: '3rd Tone (21 · Low)' },
      { val: '4', text: '4th Tone (51 · Falling)' },
    ];
  }
  return (earCurrentItem?.choices || []).map((c) => ({ val: c, text: c }));
}

function answerEarQuestion(val) {
  if (earAnswered !== null || !earCurrentItem) return;
  earAnswered = val;
  earStats.total += 1;
  if (earAnswered === earCurrentItem.answer) {
    earStats.correct += 1;
    earStats.streak += 1;
  } else {
    earStats.streak = 0;
  }
  const sub = document.getElementById('practice-subview');
  if (sub && currentView === 'vocab' && practiceSubtab === 'ear') renderEarTrainerStudio(sub);
}

function renderEarTrainerStudio(container) {
  if (!earCurrentItem) pickNextEarItem();
  const acc = earStats.total > 0 ? Math.round((earStats.correct / earStats.total) * 100) : 0;
  const choices = getEarChoices();

  container.innerHTML = `
    <div class="quiz-box" style="margin-bottom:20px;">
      <div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
        <button type="button" class="btn btn-sm ${earMode === 'single_tones' ? 'btn-primary' : ''}" data-ear-mode="single_tones">Single 4 Tones</button>
        <button type="button" class="btn btn-sm ${earMode === 'tone_pairs' ? 'btn-primary' : ''}" data-ear-mode="tone_pairs">20 Tone Pairs</button>
        <button type="button" class="btn btn-sm ${earMode === 'pinyin_traps' ? 'btn-primary' : ''}" data-ear-mode="pinyin_traps">Pinyin Traps (j/zh/z · ü)</button>
      </div>

      <div style="display:flex;justify-content:center;align-items:center;gap:14px;flex-wrap:wrap;font-size:12.5px;color:var(--ink-secondary);margin-bottom:14px;">
        <span>Accuracy: <strong>${acc}%</strong> (${earStats.correct}/${earStats.total})</span>
        <span>Streak: <strong>${earStats.streak}</strong></span>
        ${earStats.total > 0 ? `<button type="button" class="btn btn-xs btn-ghost" id="ear-reset-stats-btn">Reset</button>` : ''}
      </div>

      <div style="display:flex;justify-content:center;gap:10px;margin:14px 0;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" id="ear-play-btn" style="padding:11px 22px;font-size:15px;">${ICONS.volume(16)} Play Blind Audio</button>
        <button type="button" class="btn" id="ear-play-slow-btn">${ICONS.slow(15)} Slow (0.6x)</button>
      </div>

      ${
        earAnswered
          ? `<div style="margin:12px 0;padding:11px 14px;border-radius:var(--radius-sm);background:var(--bg-subtle);">
              <span style="font-family:var(--font-hanzi);font-size:24px;font-weight:700;margin-right:8px;" lang="zh-CN">${escapeHtml(earCurrentItem.zh)}</span>
              <strong style="color:var(--accent);">${escapeHtml(earCurrentItem.py)}</strong> — ${escapeHtml(earCurrentItem.meaning)}
            </div>`
          : `<div style="font-size:12.5px;color:var(--ink-muted);margin:10px 0;">Listen first, then choose what you heard · Shortcuts: <code>R</code> replay · <code>1–${choices.length}</code> answer</div>`
      }

      <div class="quiz-choices">
        ${choices
          .map((c, idx) => {
            let cls = '';
            if (earAnswered !== null) {
              if (c.val === earCurrentItem.answer) cls = 'correct';
              else if (c.val === earAnswered) cls = 'wrong';
            }
            return `<button type="button" class="quiz-choice-btn ear-choice-btn ${cls}" data-val="${escapeHtml(c.val)}" ${earAnswered !== null ? 'disabled' : ''}>${idx + 1}. ${escapeHtml(c.text)}</button>`;
          })
          .join('')}
      </div>

      ${
        earAnswered !== null
          ? `<div style="margin-top:16px;"><button type="button" class="btn btn-primary" id="ear-next-btn">Next Question (Enter) ${ICONS.arrowRight(14)}</button></div>`
          : ''
      }
    </div>

    <div class="card">
      <div class="card-header-row" style="margin-bottom:12px;align-items:center;">
        <div class="card-header-copy">
          <h2 class="card-title">Interactive 20 Tone-Pair Matrix</h2>
          <p class="card-desc">Click any cell to drill 2-syllable rhythm (${isSpeechSupported() ? 'zh-CN Web Speech ready' : 'speech unavailable'}).</p>
        </div>
        <button type="button" class="btn btn-sm card-header-action ${toneSlowMode ? 'btn-primary' : ''}" id="tone-slow-toggle">${ICONS.slow(14)} Slow: ${toneSlowMode ? 'ON' : 'OFF'}</button>
      </div>
      <div class="tone-matrix-scroll-hint">Swipe horizontally to see all 5 tone columns →</div>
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
                    <button type="button" class="tone-cell-btn speak-btn" data-text="${escapeHtml(cell.hanzi)}" data-slow="${toneSlowMode ? '1' : '0'}">
                      <div class="tone-cell-pair">${escapeHtml(cell.pair)}</div>
                      <div class="tone-cell-hanzi" lang="zh-CN">${escapeHtml(cell.hanzi)}</div>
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

  document.getElementById('ear-reset-stats-btn')?.addEventListener('click', () => {
    earStats = { correct: 0, total: 0, streak: 0 };
    renderEarTrainerStudio(container);
  });

  document.getElementById('ear-play-btn')?.addEventListener('click', () => speakMandarin(earCurrentItem.zh, { slow: false }));
  document.getElementById('ear-play-slow-btn')?.addEventListener('click', () => speakMandarin(earCurrentItem.zh, { slow: true }));

  container.querySelectorAll('.ear-choice-btn').forEach((btn) => {
    btn.addEventListener('click', () => answerEarQuestion(btn.dataset.val));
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
  container.innerHTML = `
    <div class="filter-bar">
      <input type="search" class="input search-input" id="char-search-input" placeholder="Search character, radical, pinyin, or meaning..." value="${escapeHtml(charSearch)}" aria-label="Search characters and radicals" />
      <button type="button" class="btn btn-sm ${charViewMode === 'anatomy' ? 'btn-primary' : ''}" id="char-mode-anatomy">Character Breakdown (${CHARACTER_ANATOMY.length})</button>
      <button type="button" class="btn btn-sm ${charViewMode === 'radicals' ? 'btn-primary' : ''}" id="char-mode-radicals">18 Core Semantic Radicals</button>
    </div>
    <div id="char-results"></div>
  `;

  document.getElementById('char-search-input')?.addEventListener('input', (e) => { charSearch = e.target.value; renderCharacterResults(container); });
  document.getElementById('char-mode-anatomy')?.addEventListener('click', () => { charViewMode = 'anatomy'; renderCharacterExplorer(container); });
  document.getElementById('char-mode-radicals')?.addEventListener('click', () => { charViewMode = 'radicals'; renderCharacterExplorer(container); });
  renderCharacterResults(container);
}

function renderCharacterResults(parentContainer) {
  const resultsEl = document.getElementById('char-results');
  if (!resultsEl) return;

  const q = charSearch.trim().toLowerCase();
  const filteredAnatomy = CHARACTER_ANATOMY.filter(
    (c) => !q || c.char.includes(charSearch.trim()) || c.py.toLowerCase().includes(q) || c.meaning.toLowerCase().includes(q) || c.logic.toLowerCase().includes(q)
  );
  const filteredRadicals = CHARACTER_RADICALS.filter(
    (r) => !q || r.char.includes(charSearch.trim()) || r.name.toLowerCase().includes(q) || r.meaning.toLowerCase().includes(q) || r.examples.some((ex) => ex.toLowerCase().includes(q))
  );

  const count = charViewMode === 'radicals' ? filteredRadicals.length : filteredAnatomy.length;
  const total = charViewMode === 'radicals' ? CHARACTER_RADICALS.length : CHARACTER_ANATOMY.length;

  resultsEl.innerHTML = `
    <div class="results-meta-bar">
      <span>Showing ${count} of ${total} ${charViewMode === 'radicals' ? 'radicals' : 'characters'}</span>
      ${q ? `<button type="button" class="btn btn-xs btn-ghost" id="clear-char-search">Clear search</button>` : ''}
    </div>
    ${
      count === 0
        ? `<div class="empty-state">No ${charViewMode === 'radicals' ? 'radicals' : 'characters'} match "${escapeHtml(charSearch)}".</div>`
        : charViewMode === 'radicals'
        ? `<div class="radical-grid">
            ${filteredRadicals
              .map(
                (r) => `
              <div class="radical-card">
                <div class="radical-char" lang="zh-CN">${escapeHtml(r.char)}</div>
                <div style="font-weight:700;font-size:13.5px;margin-top:4px;">${escapeHtml(r.name)}</div>
                <div style="font-size:12.5px;color:var(--ink-secondary);margin-top:2px;">${escapeHtml(r.meaning)}</div>
                <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:8px;">
                  ${r.examples.map((ex) => `<button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(ex[0])}" data-slow="0">${escapeHtml(ex)}</button>`).join('')}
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
                    <span class="vocab-hanzi" style="font-size:38px;" lang="zh-CN">${escapeHtml(c.char)}</span>
                    <div>
                      <div class="vocab-pinyin">${escapeHtml(c.py)}</div>
                      <div style="font-size:13px;font-weight:650;">${escapeHtml(c.meaning)}</div>
                    </div>
                  </div>
                  <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(c.char)}" data-slow="0" aria-label="Speak ${escapeHtml(c.char)}">${ICONS.volume(13)}</button>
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
                  ${c.words.map((w) => `<button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(w)}" data-slow="0">${ICONS.volume(11)} <span lang="zh-CN">${escapeHtml(w)}</span></button>`).join('')}
                </div>
              </div>`
              )
              .join('')}
          </div>`
    }
  `;

  document.getElementById('clear-char-search')?.addEventListener('click', () => {
    charSearch = '';
    renderCharacterExplorer(parentContainer);
  });
  bindSpeakButtons(resultsEl);
}

function renderVocabBank(container) {
  container.innerHTML = `
    <div class="filter-bar">
      <input type="search" class="input search-input" id="vocab-search" placeholder="Search Hanzi, Pinyin, or English..." value="${escapeHtml(vocabSearch)}" aria-label="Search vocabulary" />
      <select class="select" id="vocab-cat-filter" aria-label="Filter by category">
        <option value="all" ${vocabCategoryFilter === 'all' ? 'selected' : ''}>All Categories</option>
        <option value="Everyday" ${vocabCategoryFilter === 'Everyday' ? 'selected' : ''}>Everyday</option>
        <option value="Travel" ${vocabCategoryFilter === 'Travel' ? 'selected' : ''}>Travel</option>
        <option value="Work" ${vocabCategoryFilter === 'Work' ? 'selected' : ''}>Work</option>
        <option value="Business/Tech" ${vocabCategoryFilter === 'Business/Tech' ? 'selected' : ''}>Business/Tech</option>
      </select>
      <select class="select" id="vocab-phase-filter" aria-label="Filter by phase">
        <option value="all" ${vocabPhaseFilter === 'all' ? 'selected' : ''}>All Phases</option>
        ${state.phases.map((p) => `<option value="${p.id}" ${vocabPhaseFilter === p.id ? 'selected' : ''}>${escapeHtml(p.code)}</option>`).join('')}
      </select>
      <button type="button" class="btn btn-sm ${vocabShowPinyin ? '' : 'btn-primary'}" id="toggle-pinyin-btn">
        ${vocabShowPinyin ? 'Hide Pinyin (Test Recall)' : 'Show Pinyin'}
      </button>
    </div>
    <div id="vocab-results"></div>
  `;

  document.getElementById('vocab-search')?.addEventListener('input', (e) => { vocabSearch = e.target.value; renderVocabResults(container); });
  document.getElementById('vocab-cat-filter')?.addEventListener('change', (e) => { vocabCategoryFilter = e.target.value; renderVocabResults(container); });
  document.getElementById('vocab-phase-filter')?.addEventListener('change', (e) => { vocabPhaseFilter = e.target.value; renderVocabResults(container); });
  document.getElementById('toggle-pinyin-btn')?.addEventListener('click', () => { vocabShowPinyin = !vocabShowPinyin; renderVocabBank(container); });
  renderVocabResults(container);
}

function renderVocabResults(parentContainer) {
  const resultsEl = document.getElementById('vocab-results');
  if (!resultsEl) return;

  const filtered = state.vocab.filter((v) => {
    if (vocabCategoryFilter !== 'all' && v.category !== vocabCategoryFilter) return false;
    if (vocabPhaseFilter !== 'all' && v.phaseId !== vocabPhaseFilter) return false;
    if (!vocabSearch.trim()) return true;
    const q = vocabSearch.toLowerCase();
    return v.hanzi.includes(vocabSearch.trim()) || (v.pinyin || '').toLowerCase().includes(q) || (v.meaning || '').toLowerCase().includes(q);
  });

  const hasFilter = Boolean(vocabSearch.trim() || vocabCategoryFilter !== 'all' || vocabPhaseFilter !== 'all');

  resultsEl.innerHTML = `
    <div class="results-meta-bar">
      <span>Showing ${filtered.length} of ${state.vocab.length} words</span>
      ${hasFilter ? `<button type="button" class="btn btn-xs btn-ghost" id="clear-vocab-filters">Clear filters</button>` : ''}
    </div>
    ${
      filtered.length === 0
        ? `<div class="empty-state">No vocabulary words match your filters.</div>`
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
                        <div class="vocab-hanzi" lang="zh-CN">${escapeHtml(v.hanzi)}</div>
                        ${vocabShowPinyin ? `<div class="vocab-pinyin">${escapeHtml(v.pinyin)}</div>` : `<div class="vocab-pinyin" style="color:var(--ink-muted);font-weight:500;">(Pinyin hidden)</div>`}
                      </div>
                      <div class="speak-group">
                        <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="0" aria-label="Speak ${escapeHtml(v.hanzi)}">${ICONS.volume(12)}</button>
                        <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(v.hanzi)}" data-slow="1" aria-label="Speak ${escapeHtml(v.hanzi)} slowly">0.6x</button>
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
                              <div class="vocab-example-zh" lang="zh-CN">${escapeHtml(v.example)}</div>
                              <button type="button" class="icon-btn speak-btn" data-text="${escapeHtml(v.example)}" data-slow="0" aria-label="Speak example sentence">${ICONS.volume(13)}</button>
                            </div>
                            ${v.exampleEn ? `<div class="vocab-example-en">${escapeHtml(v.exampleEn)}</div>` : ''}
                          </div>`
                        : ''
                    }
                    <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:auto;padding-top:4px;">
                      <button type="button" class="btn btn-xs edit-vocab-btn" data-vocab-id="${v.id}">Edit</button>
                      <button type="button" class="btn btn-xs btn-ghost del-vocab-btn" data-vocab-id="${v.id}">Delete</button>
                    </div>
                  </div>`;
              })
              .join('')}
          </div>`
    }
  `;

  document.getElementById('clear-vocab-filters')?.addEventListener('click', () => {
    vocabSearch = '';
    vocabCategoryFilter = 'all';
    vocabPhaseFilter = 'all';
    renderVocabBank(parentContainer);
  });

  bindSpeakButtons(resultsEl);

  resultsEl.querySelectorAll('.edit-vocab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = state.vocab.find((item) => item.id === btn.dataset.vocabId);
      if (v) openVocabFormModal(v);
    });
  });

  resultsEl.querySelectorAll('.del-vocab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = state.vocab.find((item) => item.id === btn.dataset.vocabId);
      if (!v) return;
      openConfirmModal({
        title: 'Delete Vocabulary Word?',
        message: `Remove "${v.hanzi} (${v.pinyin})" from your Vocabulary Bank?`,
        confirmLabel: 'Delete Word',
        danger: true,
        onConfirm: async () => {
          state.vocab = state.vocab.filter((item) => item.id !== v.id);
          await persist();
          showToast(`Removed "${v.hanzi}" from Vocab Bank.`);
          renderVocabResults(parentContainer);
          const tab = document.querySelector('.subtab[data-subtab="vocab"]');
          if (tab) tab.textContent = `Vocab Bank (${state.vocab.length})`;
        },
      });
    });
  });
}

function getFlashcardDeck() {
  const nowIso = new Date().toISOString();
  const base = state.vocab.filter((v) => {
    if (fcDeckFilter === 'all') return true;
    if (fcDeckFilter === 'needs_practice') return (v.mastery || 0) < 2 || (v.nextReview && v.nextReview <= nowIso);
    return v.category === fcDeckFilter;
  });

  if (!fcShuffledOrder) return base;
  const orderIndex = new Map(fcShuffledOrder.map((id, i) => [id, i]));
  return [...base].sort((a, b) => (orderIndex.get(a.id) ?? 99999) - (orderIndex.get(b.id) ?? 99999));
}

function renderFlashcardStudio(container) {
  const deck = getFlashcardDeck();
  if (fcIndex >= deck.length) fcIndex = 0;
  if (fcIndex < 0) fcIndex = Math.max(0, deck.length - 1);
  const card = deck[fcIndex];
  const needsPracticeCount = state.vocab.filter((v) => (v.mastery || 0) < 2).length;

  container.innerHTML = `
    <div class="filter-bar" style="justify-content:center;">
      <select class="select" id="fc-deck-select" aria-label="Select flashcard deck">
        <option value="all" ${fcDeckFilter === 'all' ? 'selected' : ''}>All Words (${state.vocab.length})</option>
        <option value="needs_practice" ${fcDeckFilter === 'needs_practice' ? 'selected' : ''}>Needs Practice (${needsPracticeCount})</option>
        <option value="Everyday" ${fcDeckFilter === 'Everyday' ? 'selected' : ''}>Everyday</option>
        <option value="Travel" ${fcDeckFilter === 'Travel' ? 'selected' : ''}>Travel</option>
        <option value="Work" ${fcDeckFilter === 'Work' ? 'selected' : ''}>Work</option>
        <option value="Business/Tech" ${fcDeckFilter === 'Business/Tech' ? 'selected' : ''}>Business/Tech</option>
      </select>
      <button type="button" class="btn btn-sm ${fcShowFrontPinyin ? 'btn-primary' : ''}" id="fc-pinyin-toggle">Front Pinyin: ${fcShowFrontPinyin ? 'ON' : 'OFF'}</button>
      <button type="button" class="btn btn-sm ${fcShuffledOrder ? 'btn-primary' : ''}" id="fc-shuffle-btn">${ICONS.shuffle(13)} ${fcShuffledOrder ? 'Shuffled' : 'Shuffle'}</button>
    </div>

    ${
      !card
        ? `<div class="empty-state">All cards in this deck are mastered! Switch to <strong>All Words</strong> to review everything.</div>`
        : `<div class="flashcard-wrap">
            <div class="flashcard-meta">
              <span style="display:inline-flex;align-items:center;gap:8px;">
                <span>Card ${fcIndex + 1} of ${deck.length} · ${escapeHtml(card.category)}</span>
                <span class="mastery-dots" title="Mastery level ${card.mastery || 0}/2">
                  <span class="mastery-dot ${(card.mastery || 0) >= 1 ? 'filled' : ''}"></span>
                  <span class="mastery-dot ${(card.mastery || 0) >= 2 ? 'filled' : ''}"></span>
                </span>
              </span>
              <span>Shortcuts: Space = flip · 1 / 2 / 3 = rate</span>
            </div>

            <div class="flashcard" id="flashcard-surface" role="button" tabindex="0" aria-label="Flip flashcard">
              <div class="flashcard-hanzi" lang="zh-CN">${escapeHtml(card.hanzi)}</div>
              ${fcShowFrontPinyin || fcFlipped ? `<div class="flashcard-pinyin">${escapeHtml(card.pinyin)} ${card.tones ? `· ${escapeHtml(card.tones)}` : ''}</div>` : ''}
              ${
                fcFlipped
                  ? `<div class="flashcard-meaning">${escapeHtml(card.meaning)}</div>
                     ${
                       card.example
                         ? `<div class="vocab-example" style="margin-top:16px;max-width:440px;width:100%;">
                              <div class="vocab-example-zh" lang="zh-CN">${escapeHtml(card.example)}</div>
                              <div class="vocab-example-en">${escapeHtml(card.exampleEn || '')}</div>
                            </div>`
                         : ''
                     }
                     <div class="speak-group" style="margin-top:14px;">
                       <button type="button" class="btn btn-sm speak-btn" data-text="${escapeHtml(card.hanzi)}" data-slow="0">${ICONS.volume(13)} Word</button>
                       <button type="button" class="btn btn-sm speak-btn" data-text="${escapeHtml(card.hanzi)}" data-slow="1">${ICONS.slow(13)} Slow</button>
                       ${card.example ? `<button type="button" class="btn btn-sm speak-btn" data-text="${escapeHtml(card.example)}" data-slow="0">${ICONS.volume(13)} Sentence</button>` : ''}
                     </div>`
                  : `<div style="margin-top:18px;font-size:13px;color:var(--ink-muted);">Click card or press Space to reveal Pinyin &amp; meaning</div>`
              }
            </div>

            <div class="flashcard-actions">
              <button type="button" class="btn btn-sm btn-ghost" id="fc-prev-btn" aria-label="Previous card">${ICONS.arrowLeft(14)}</button>
              ${
                fcFlipped
                  ? `<button type="button" class="btn btn-danger fc-rate-btn" data-mastery="0">1 · Again</button>
                     <button type="button" class="btn fc-rate-btn" data-mastery="1">2 · Learning (+1d)</button>
                     <button type="button" class="btn btn-jade fc-rate-btn" data-mastery="2">3 · Mastered (+4d)</button>`
                  : `<button type="button" class="btn btn-primary" id="fc-flip-btn">Reveal Answer (Space)</button>`
              }
              <button type="button" class="btn btn-sm btn-ghost" id="fc-next-btn" aria-label="Next card">${ICONS.arrowRight(14)}</button>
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
  document.getElementById('fc-shuffle-btn')?.addEventListener('click', () => {
    if (fcShuffledOrder) {
      fcShuffledOrder = null;
    } else {
      fcShuffledOrder = state.vocab.map((v) => v.id).sort(() => Math.random() - 0.5);
    }
    fcIndex = 0;
    fcFlipped = false;
    renderFlashcardStudio(container);
  });

  const flipCard = () => {
    fcFlipped = !fcFlipped;
    if (fcFlipped && card) speakMandarin(card.hanzi);
    renderFlashcardStudio(container);
  };

  document.getElementById('flashcard-surface')?.addEventListener('click', (e) => {
    if (e.target.closest('.speak-btn')) return;
    flipCard();
  });
  document.getElementById('flashcard-surface')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') flipCard();
  });
  document.getElementById('fc-flip-btn')?.addEventListener('click', () => {
    fcFlipped = true;
    if (card) speakMandarin(card.hanzi);
    renderFlashcardStudio(container);
  });
  document.getElementById('fc-prev-btn')?.addEventListener('click', () => {
    fcFlipped = false;
    fcIndex = (fcIndex - 1 + deck.length) % Math.max(1, deck.length);
    renderFlashcardStudio(container);
  });
  document.getElementById('fc-next-btn')?.addEventListener('click', () => {
    fcFlipped = false;
    fcIndex = (fcIndex + 1) % Math.max(1, deck.length);
    renderFlashcardStudio(container);
  });

  container.querySelectorAll('.fc-rate-btn').forEach((btn) => {
    btn.addEventListener('click', () => rateCurrentFlashcard(Number(btn.dataset.mastery)));
  });
  bindSpeakButtons(container);
}

async function rateCurrentFlashcard(newMastery) {
  const deckBefore = getFlashcardDeck();
  const card = deckBefore[fcIndex];
  if (!card) return;

  card.mastery = newMastery;
  card.nextReview = computeNextReviewIso(newMastery);
  await persist();

  const deckAfter = getFlashcardDeck();
  const cardRemainsInDeck = deckAfter.some((c) => c.id === card.id);
  fcFlipped = false;

  if (deckAfter.length === 0) {
    fcIndex = 0;
  } else if (cardRemainsInDeck) {
    fcIndex = (fcIndex + 1) % deckAfter.length;
  } else {
    // Card graduated out of filtered deck (e.g., Needs Practice -> Mastered): keep same index so next card isn't skipped!
    fcIndex = fcIndex % deckAfter.length;
  }

  const sub = document.getElementById('practice-subview');
  if (sub && currentView === 'vocab' && practiceSubtab === 'flashcards') renderFlashcardStudio(sub);
}

function getFilteredTypingDrills() {
  if (typingPhaseFilter === 'all') return TYPING_DRILLS;
  const list = TYPING_DRILLS.filter((d) => d.phaseId === typingPhaseFilter);
  return list.length ? list : TYPING_DRILLS;
}

function renderTypingAndVoiceStudio(container, { focusInput = false } = {}) {
  const drills = getFilteredTypingDrills();
  if (typingIndex >= drills.length) typingIndex = 0;
  const drill = drills[typingIndex];
  const shadow = SHADOW_PROMPTS[shadowSentenceIdx % SHADOW_PROMPTS.length];

  container.innerHTML = `
    <div class="typing-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="badge badge-vermilion">Typing Drill (${typingIndex + 1}/${drills.length})</span>
          <select class="select" id="typing-phase-select" style="padding:3px 8px;font-size:12px;" aria-label="Filter typing drills by phase">
            <option value="all" ${typingPhaseFilter === 'all' ? 'selected' : ''}>All Levels</option>
            <option value="phase-0" ${typingPhaseFilter === 'phase-0' ? 'selected' : ''}>Phase 0</option>
            <option value="phase-1" ${typingPhaseFilter === 'phase-1' ? 'selected' : ''}>Phase 1</option>
            <option value="phase-2" ${typingPhaseFilter === 'phase-2' ? 'selected' : ''}>Phase 2</option>
            <option value="phase-3" ${typingPhaseFilter === 'phase-3' ? 'selected' : ''}>Phase 3</option>
          </select>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-xs ${typingShowHint ? '' : 'btn-primary'}" id="typing-hint-toggle">${typingShowHint ? 'Hide Hint' : 'Show Hint'}</button>
          <button type="button" class="btn btn-xs speak-btn" data-text="${escapeHtml(drill.expected)}" data-slow="0">${ICONS.volume(12)} Hear Word</button>
        </div>
      </div>

      <div style="font-size:22px;font-weight:750;margin-top:8px;">${escapeHtml(drill.prompt)}</div>
      <div style="font-size:13px;color:var(--ink-secondary);margin-top:4px;">
        ${
          typingShowHint
            ? `Type in Simplified Chinese with your OS Pinyin keyboard (hint: <code>${escapeHtml(drill.hint)}</code> → ${escapeHtml(drill.pinyin)})`
            : `Recall mode: type the Simplified Chinese characters from memory`
        }
      </div>

      <form id="typing-drill-form">
        <input type="text" class="input typing-input" id="typing-answer-input" placeholder="Type Hanzi here..." lang="zh-CN" autocomplete="off" />
        <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
          <button type="submit" class="btn btn-primary">${typingResult?.ok ? 'Next Word →' : 'Check Answer'}</button>
          <button type="button" class="btn" id="typing-reveal-btn">Reveal</button>
          <button type="button" class="btn" id="typing-next-btn">Skip ${ICONS.arrowRight(13)}</button>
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
      <div class="card-header-row" style="align-items:center;">
        <div class="card-header-copy">
          <h2 class="card-title">Voice Shadowing Studio</h2>
          <p class="card-desc">Listen to the native sentence, record yourself repeating it, then play back to compare tones.</p>
        </div>
        <button type="button" class="btn btn-xs card-header-action" id="shadow-next-btn">Next Sentence ${ICONS.arrowRight(12)}</button>
      </div>

      <div style="background:var(--bg-subtle);border-radius:var(--radius-md);padding:16px;margin:14px 0;">
        <div style="font-family:var(--font-hanzi);font-size:21px;font-weight:700;" lang="zh-CN">${escapeHtml(shadow.zh)}</div>
        <div style="font-size:13.5px;color:var(--accent);margin-top:4px;">${escapeHtml(shadow.py)}</div>
        <div style="font-size:13px;color:var(--ink-secondary);margin-top:3px;">${escapeHtml(shadow.en)}</div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="btn btn-sm speak-btn" data-text="${escapeHtml(shadow.zh)}" data-slow="0">${ICONS.volume(14)} Listen Normal</button>
        <button type="button" class="btn btn-sm speak-btn" data-text="${escapeHtml(shadow.zh)}" data-slow="1">${ICONS.slow(14)} Listen Slow</button>
        <button type="button" class="btn btn-sm ${isRecordingVoice ? 'btn-danger' : 'btn-primary'}" id="voice-record-btn">
          ${isRecordingVoice ? `${ICONS.stop(13)} Stop Recording` : `${ICONS.mic(14)} Record My Voice`}
        </button>
      </div>

      ${
        lastRecordingUrl
          ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
              <div class="section-kicker" style="margin-bottom:6px;">Your Recording (Compare Against Native Audio)</div>
              <audio controls src="${lastRecordingUrl}" style="width:100%;"></audio>
            </div>`
          : ''
      }
    </div>
  `;

  if (focusInput) {
    document.getElementById('typing-answer-input')?.focus();
  }

  document.getElementById('typing-phase-select')?.addEventListener('change', (e) => {
    typingPhaseFilter = e.target.value;
    typingIndex = 0;
    typingResult = null;
    renderTypingAndVoiceStudio(container, { focusInput: true });
  });

  document.getElementById('typing-hint-toggle')?.addEventListener('click', () => {
    typingShowHint = !typingShowHint;
    renderTypingAndVoiceStudio(container, { focusInput: true });
  });

  document.getElementById('typing-drill-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (typingResult?.ok) {
      typingIndex = (typingIndex + 1) % drills.length;
      typingResult = null;
      renderTypingAndVoiceStudio(container, { focusInput: true });
      return;
    }
    const val = (document.getElementById('typing-answer-input')?.value || '').trim();
    if (val === drill.expected) {
      typingResult = { ok: true, msg: `Correct! ${drill.expected} (${drill.pinyin}) — press Enter for next word.` };
      speakMandarin(drill.expected);
    } else {
      typingResult = { ok: false, msg: `Expected "${drill.expected}" (${drill.pinyin}). You typed "${val || '(empty)'}". Switch to a Simplified Pinyin keyboard.` };
    }
    renderTypingAndVoiceStudio(container, { focusInput: true });
  });

  document.getElementById('typing-reveal-btn')?.addEventListener('click', () => {
    typingResult = { ok: true, msg: `Answer: ${drill.expected} (${drill.pinyin})` };
    speakMandarin(drill.expected);
    renderTypingAndVoiceStudio(container);
  });

  document.getElementById('typing-next-btn')?.addEventListener('click', () => {
    typingIndex = (typingIndex + 1) % drills.length;
    typingResult = null;
    renderTypingAndVoiceStudio(container, { focusInput: true });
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
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Microphone recording is not supported in this browser.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      activeMediaStream = stream;
      recordingChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      const mimeType = mediaRecorder.mimeType || 'audio/webm';
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordingChunks.push(ev.data);
      };
      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        activeMediaStream = null;
        if (lastRecordingUrl) URL.revokeObjectURL(lastRecordingUrl);
        lastRecordingUrl = URL.createObjectURL(new Blob(recordingChunks, { type: mimeType }));
        isRecordingVoice = false;
        mediaRecorder = null;
        if (currentView === 'vocab' && practiceSubtab === 'typing') {
          renderTypingAndVoiceStudio(container);
        }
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
      if (isPlayingFullStory) {
        isPlayingFullStory = false;
        activeStoryLineIdx = -1;
        updateStoryPlaybackHighlight();
      }
      const ok = speakMandarin(btn.dataset.text, { slow: btn.dataset.slow === '1' });
      if (!ok) showToast('Speech synthesis unavailable in this browser.', 'error');
    });
  });
}

function exportVocabToAnkiCsv() {
  const csv = buildVocabAnkiCsv(state.vocab);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `hanzipath-vocab-${todayIso()}.csv`);
  showToast(`Exported ${state.vocab.length} words to CSV!`, 'success');
}

// ---------- View 5: Materials Vault (Partial Results Rendering Preserves Search Focus) ----------

function renderVaultView(root) {
  root.innerHTML = `
    <div class="page-header">
      <div class="page-header-copy">
        <h1 class="page-title">Internal Materials Vault</h1>
        <p class="page-subtitle">Built-in Study Handbooks + your personal Markdown notes &amp; uploaded PDFs/audio/images — synced privately via Supabase Storage.</p>
      </div>
      <div class="header-actions">
        <button type="button" class="btn btn-primary" id="vault-upload-btn">${ICONS.upload(14)} Upload File</button>
        <button type="button" class="btn" id="vault-add-note-btn">${ICONS.plus(14)} New Study Note</button>
      </div>
    </div>

    <div class="dropzone" id="vault-dropzone" role="button" tabindex="0" aria-label="Upload files to Materials Vault">
      <input type="file" id="vault-file-input" class="hidden" multiple />
      <div class="dropzone-title">Drop files here to store in your Materials Vault (or click to browse)</div>
      <div class="dropzone-sub">
        PDFs, MP3/M4A audio, images, Markdown/TXT, CSVs · Saved locally + ${cloudUser ? 'synced to your private Supabase Storage bucket (≤ 25 MB)' : 'sign in to Supabase Cloud to sync files across devices'}
      </div>
    </div>

    <div class="filter-bar">
      <input type="search" class="input search-input" id="vault-search" placeholder="Search handbooks, notes, or files..." value="${escapeHtml(vaultSearch)}" aria-label="Search materials vault" />
      <select class="select" id="vault-phase-filter" aria-label="Filter by phase">
        <option value="all" ${vaultPhaseFilter === 'all' ? 'selected' : ''}>All Phases</option>
        ${state.phases.map((p) => `<option value="${p.id}" ${vaultPhaseFilter === p.id ? 'selected' : ''}>${escapeHtml(p.code)} (${escapeHtml(p.hsk)})</option>`).join('')}
      </select>
      <select class="select" id="vault-type-filter" aria-label="Filter by type">
        <option value="all" ${vaultTypeFilter === 'all' ? 'selected' : ''}>All Types</option>
        <option value="Study Guide" ${vaultTypeFilter === 'Study Guide' ? 'selected' : ''}>Study Guide</option>
        <option value="Note / Markdown" ${vaultTypeFilter === 'Note / Markdown' ? 'selected' : ''}>Note / Markdown</option>
        <option value="Uploaded File" ${vaultTypeFilter === 'Uploaded File' ? 'selected' : ''}>Uploaded File</option>
      </select>
      <select class="select" id="vault-tag-filter" aria-label="Filter by focus">
        <option value="all" ${vaultTagFilter === 'all' ? 'selected' : ''}>All Focuses</option>
        <option value="Phonetics" ${vaultTagFilter === 'Phonetics' ? 'selected' : ''}>Phonetics</option>
        <option value="Everyday" ${vaultTagFilter === 'Everyday' ? 'selected' : ''}>Everyday</option>
        <option value="Travel" ${vaultTagFilter === 'Travel' ? 'selected' : ''}>Travel</option>
        <option value="Work" ${vaultTagFilter === 'Work' ? 'selected' : ''}>Work</option>
        <option value="Business/Tech" ${vaultTagFilter === 'Business/Tech' ? 'selected' : ''}>Business/Tech</option>
      </select>
      <button type="button" class="btn btn-sm ${vaultFavoritesOnly ? 'btn-primary' : ''}" id="vault-fav-btn">★ Favorites</button>
    </div>

    <div id="vault-results"></div>
  `;

  const fileInput = document.getElementById('vault-file-input');
  const dropzone = document.getElementById('vault-dropzone');
  document.getElementById('vault-upload-btn')?.addEventListener('click', () => fileInput?.click());
  dropzone?.addEventListener('click', () => fileInput?.click());
  dropzone?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput?.click(); }
  });

  dropzone?.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('drag-over'); });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
  dropzone?.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    if (e.dataTransfer?.files?.length) {
      await handleVaultFileUpload(e.dataTransfer.files);
      renderVaultResults(root);
    }
  });
  fileInput?.addEventListener('change', async (e) => {
    if (e.target.files?.length) {
      await handleVaultFileUpload(e.target.files);
      fileInput.value = '';
      renderVaultResults(root);
    }
  });

  const renderResults = () => renderVaultResults(root);
  document.getElementById('vault-add-note-btn')?.addEventListener('click', () => openMaterialFormModal(null, 'Note / Markdown'));
  document.getElementById('vault-search')?.addEventListener('input', (e) => { vaultSearch = e.target.value; renderResults(); });
  document.getElementById('vault-phase-filter')?.addEventListener('change', (e) => { vaultPhaseFilter = e.target.value; renderResults(); });
  document.getElementById('vault-type-filter')?.addEventListener('change', (e) => { vaultTypeFilter = e.target.value; renderResults(); });
  document.getElementById('vault-tag-filter')?.addEventListener('change', (e) => { vaultTagFilter = e.target.value; renderResults(); });
  document.getElementById('vault-fav-btn')?.addEventListener('click', () => { vaultFavoritesOnly = !vaultFavoritesOnly; renderVaultView(root); });

  renderResults();
}

function renderVaultResults(root) {
  const container = document.getElementById('vault-results');
  if (!container) return;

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

  const hasFilter = Boolean(vaultSearch.trim() || vaultPhaseFilter !== 'all' || vaultTypeFilter !== 'all' || vaultTagFilter !== 'all' || vaultFavoritesOnly);

  container.innerHTML = `
    <div class="results-meta-bar">
      <span>Showing ${filtered.length} of ${state.materials.length} materials</span>
      ${hasFilter ? `<button type="button" class="btn btn-xs btn-ghost" id="clear-vault-filters">Clear filters</button>` : ''}
    </div>
    ${
      filtered.length === 0
        ? `<div class="empty-state">No materials match your filters. Upload a file or create a personal Markdown study note.</div>`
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
                        <button type="button" class="star-btn ${m.favorite ? 'active' : ''}" data-mat-id="${m.id}" title="${m.favorite ? 'Remove favorite' : 'Mark favorite'}" aria-label="${m.favorite ? 'Unfavorite' : 'Favorite'} ${escapeHtml(m.title)}">${m.favorite ? '★' : '☆'}</button>
                      </div>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;">
                        <span class="badge badge-vermilion">${escapeHtml(m.type)}</span>
                        ${ph ? `<span class="badge">${escapeHtml(ph.code)}</span>` : ''}
                        ${isFile && m.fileSize ? `<span class="badge">${formatBytes(m.fileSize)}</span>` : ''}
                        ${isFile && m.storagePath ? `<span class="badge badge-jade">Cloud</span>` : ''}
                        ${(m.tags || []).slice(0, 2).map((t) => `<span class="badge ${tagBadgeClass(t)}">${escapeHtml(t)}</span>`).join('')}
                      </div>
                      <p class="material-notes">${escapeHtml(m.notes || (isFile ? m.fileName : '') || 'Click Read to open.')}</p>
                    </div>
                    <div class="material-foot">
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-xs btn-primary preview-mat-btn" data-mat-id="${m.id}">${isFile ? 'Preview' : 'Read'}</button>
                        <button type="button" class="btn btn-xs edit-mat-btn" data-mat-id="${m.id}">Edit</button>
                      </div>
                      <button type="button" class="icon-btn danger-hover delete-mat-btn" data-mat-id="${m.id}" title="Delete material" aria-label="Delete ${escapeHtml(m.title)}">${ICONS.trash(14)}</button>
                    </div>
                  </article>`;
              })
              .join('')}
          </div>`
    }
  `;

  document.getElementById('clear-vault-filters')?.addEventListener('click', () => {
    vaultSearch = '';
    vaultPhaseFilter = 'all';
    vaultTypeFilter = 'all';
    vaultTagFilter = 'all';
    vaultFavoritesOnly = false;
    renderVaultView(root);
  });

  container.querySelectorAll('.star-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const m = state.materials.find((item) => item.id === btn.dataset.matId);
      if (!m) return;
      m.favorite = !m.favorite;
      await persist();
      renderVaultResults(root);
    });
  });

  container.querySelectorAll('.preview-mat-btn').forEach((btn) => {
    btn.addEventListener('click', () => openMaterialPreviewModal(btn.dataset.matId));
  });

  container.querySelectorAll('.edit-mat-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = state.materials.find((item) => item.id === btn.dataset.matId);
      if (m) openMaterialFormModal(m);
    });
  });

  container.querySelectorAll('.delete-mat-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = state.materials.find((item) => item.id === btn.dataset.matId);
      if (!m) return;
      openConfirmModal({
        title: 'Delete Material?',
        message: `Remove "${m.title}" from your Materials Vault? Any links from lessons will also be removed.`,
        confirmLabel: 'Delete Material',
        danger: true,
        onConfirm: async () => {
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
          renderVaultResults(root);
        },
      });
    });
  });
}

async function handleVaultFileUpload(fileList) {
  let count = 0;
  let cloudUploaded = 0;
  let oversizedForCloud = 0;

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
    if (cloudUser) {
      if (file.size <= 25 * 1024 * 1024) {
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
      } else {
        oversizedForCloud++;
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
  if (oversizedForCloud > 0) {
    showToast(`Saved ${count} file(s) locally (${oversizedForCloud} exceeded the 25 MB cloud limit).`);
  } else {
    showToast(
      cloudUploaded > 0
        ? `Saved ${count} file(s) locally & synced to private Supabase Storage!`
        : `Saved ${count} file(s) to your local Vault!`,
      'success'
    );
  }
}

// ---------- View 6: 30-Min Schedule ----------

function renderScheduleView(root) {
  const stage = WEEKLY_SCHEDULES[scheduleStageId] || WEEKLY_SCHEDULES['stage-a'];
  const todayName = DAY_NAMES[new Date().getDay()];

  root.innerHTML = `
    <div class="page-header">
      <div class="page-header-copy">
        <h1 class="page-title">Your 30-Minute/Day Weekly Playbook</h1>
        <p class="page-subtitle">Structured 7-day study splits aligned with your phase — Simplified Chinese · Everyday &amp; Travel → Business, Tech &amp; Work.</p>
      </div>
      <div class="header-actions">
        <button type="button" class="btn btn-primary" id="schedule-start-today-btn">${ICONS.play(13)} Go to Today's Timer</button>
      </div>
    </div>

    <div class="stage-tabs" role="tablist" aria-label="Study stage schedule">
      ${Object.values(WEEKLY_SCHEDULES)
        .map(
          (st) => `
        <button type="button" role="tab" aria-selected="${scheduleStageId === st.id}" class="phase-tab ${scheduleStageId === st.id ? 'active' : ''}" data-stage="${st.id}">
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

  document.getElementById('schedule-start-today-btn')?.addEventListener('click', () => navigate('dashboard'));

  root.querySelectorAll('.phase-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      scheduleStageId = btn.dataset.stage;
      renderScheduleView(root);
    });
  });
}

// ---------- Modals ----------

function openModal(html, { wide = false, compact = false } = {}) {
  const overlay = document.getElementById('modal-overlay');
  const dialog = document.getElementById('modal-dialog');
  dialog.className = `modal-dialog ${wide ? 'wide' : ''} ${compact ? 'compact' : ''}`.trim();
  dialog.innerHTML = html;
  overlay.classList.remove('hidden');
  overlay.setAttribute('aria-hidden', 'false');
  syncOverlayBodyLock();
}

function closeModal() {
  if (activePreviewObjectUrl) {
    URL.revokeObjectURL(activePreviewObjectUrl);
    activePreviewObjectUrl = null;
  }
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.add('hidden');
  overlay.setAttribute('aria-hidden', 'true');
  syncOverlayBodyLock();
  if (pendingRealtimeRefresh) applyRealtimePull();
}

function openConfirmModal({ title, message, confirmLabel = 'Confirm', danger = false, onConfirm }) {
  openModal(
    `
    <div class="modal-head">
      <h3>${escapeHtml(title)}</h3>
      <button type="button" class="icon-btn" id="close-modal-btn" aria-label="Close dialog">${ICONS.close(16)}</button>
    </div>
    <p style="margin:0;color:var(--ink-secondary);font-size:14px;line-height:1.55;">${escapeHtml(message)}</p>
    <div class="modal-footer">
      <button type="button" class="btn" id="cancel-modal-btn">Cancel</button>
      <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-modal-ok-btn">${escapeHtml(confirmLabel)}</button>
    </div>
  `,
    { compact: true }
  );

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('cancel-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('confirm-modal-ok-btn')?.addEventListener('click', async () => {
    closeModal();
    await onConfirm?.();
  });
}

function openCloudModal() {
  if (cloudUser) {
    openModal(`
      <div class="modal-head">
        <h3>Supabase Realtime Cloud Sync</h3>
        <button type="button" class="icon-btn" id="close-modal-btn" aria-label="Close dialog">${ICONS.close(16)}</button>
      </div>
      <div class="callout" style="margin-bottom:14px;">
        <strong>Connected as:</strong> ${escapeHtml(cloudUser.email)}<br/>
        <strong>Project:</strong> <code>${escapeHtml(SUPABASE_URL)}</code><br/>
        <strong>Security:</strong> Strict Postgres Row Level Security (RLS) isolates your lessons, notes, streak, vocab, and uploaded files privately to your account. Changes sync in real time across devices.
      </div>
      <div class="modal-footer" style="justify-content:space-between;">
        <button type="button" class="btn btn-danger btn-sm" id="cloud-signout-btn">Sign Out</button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" id="cloud-pull-btn">Refresh from Cloud ↓</button>
          <button type="button" class="btn btn-sm btn-primary" id="cloud-push-btn">Sync Now ↑</button>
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

  let authMode = 'signin';
  const renderAuthDialog = () => {
    openModal(`
      <div class="modal-head">
        <h3>Supabase Realtime Cloud Sync</h3>
        <button type="button" class="icon-btn" id="close-modal-btn" aria-label="Close dialog">${ICONS.close(16)}</button>
      </div>
      <div class="callout" style="margin-bottom:14px;">
        <strong>Real-time Postgres database + Private File Storage (25 MB/file).</strong><br/>
        Create a personal account or sign in to sync your lessons, study streak, vocabulary SRS, notes, and uploaded files live across your laptop and phone. Protected by Postgres Row Level Security.
      </div>
      <div class="subtabs" style="margin-bottom:14px;">
        <button type="button" class="subtab ${authMode === 'signin' ? 'active' : ''}" id="auth-tab-signin">Sign In</button>
        <button type="button" class="subtab ${authMode === 'signup' ? 'active' : ''}" id="auth-tab-signup">Create Account</button>
      </div>
      <form class="form-grid" id="supabase-auth-form">
        <div class="field">
          <label for="auth-email">Email</label>
          <input type="email" class="input" id="auth-email" name="email" placeholder="you@example.com" required />
        </div>
        <div class="field">
          <label for="auth-password">Password (min 6 characters)</label>
          <input type="password" class="input" id="auth-password" name="password" minlength="6" placeholder="••••••••" required />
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
      <button type="button" class="icon-btn" id="close-modal-btn" aria-label="Close dialog">${ICONS.close(16)}</button>
    </div>
    <form class="form-grid" id="log-session-form">
      <div class="form-row-2">
        <div class="field"><label for="log-date">Date</label><input type="date" class="input" id="log-date" name="date" value="${todayIso()}" required /></div>
        <div class="field"><label for="log-mins">Minutes Studied</label><input type="number" class="input" id="log-mins" name="minutes" min="1" max="600" value="${mins}" required /></div>
      </div>
      <div class="field">
        <label for="log-phase">Phase</label>
        <select class="select" id="log-phase" name="phaseId">
          ${state.phases.map((p) => `<option value="${p.id}" ${p.id === state.profile.activePhaseId ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label for="log-note">What did you practice?</label><input type="text" class="input" id="log-note" name="note" placeholder="e.g., Pinyin Chart + Ear Trainer + 第一杯咖啡" /></div>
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
      minutes: Math.min(1440, Math.max(1, Number(fd.get('minutes')) || 30)),
      phaseId: fd.get('phaseId'),
      note: String(fd.get('note') || '').trim() || 'Mandarin study session',
      createdAt: new Date().toISOString(),
    });
    timerState.elapsedSecondsThisRun = 0;
    updateAllTimerDisplays();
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
      <button type="button" class="icon-btn" id="close-modal-btn" aria-label="Close dialog">${ICONS.close(16)}</button>
    </div>
    <form class="form-grid" id="lesson-form">
      <div class="field"><label for="les-title">Lesson Title</label><input type="text" class="input" id="les-title" name="title" value="${escapeHtml(existing?.title || '')}" required /></div>
      <div class="form-row-2">
        <div class="field">
          <label for="les-phase">Phase</label>
          <select class="select" id="les-phase" name="phaseId">
            ${state.phases.map((p) => `<option value="${p.id}" ${(existing?.phaseId || (selectedPhaseFilter !== 'all' ? selectedPhaseFilter : state.profile.activePhaseId)) === p.id ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label for="les-dur">Duration (minutes)</label><input type="number" class="input" id="les-dur" name="durationMin" min="5" max="240" value="${existing?.durationMin || 30}" /></div>
      </div>
      <div class="field"><label for="les-tags">Tags (comma separated)</label><input type="text" class="input" id="les-tags" name="tags" value="${escapeHtml((existing?.tags || ['Everyday']).join(', '))}" /></div>
      <div class="field"><label for="les-summary">Short Summary</label><input type="text" class="input" id="les-summary" name="summary" value="${escapeHtml(existing?.summary || '')}" /></div>
      <div class="field"><label for="les-guide">Lesson Guide (Markdown)</label><textarea class="textarea" id="les-guide" name="guide" rows="5">${escapeHtml(existing?.guide || '')}</textarea></div>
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
    if (activeDrawerLessonId && isEdit) openLessonDrawer(existing.id, { preserveScroll: true });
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
      <button type="button" class="icon-btn" id="close-modal-btn" aria-label="Close dialog">${ICONS.close(16)}</button>
    </div>
    <form class="form-grid" id="material-form">
      <div class="field"><label for="mat-title">Title</label><input type="text" class="input" id="mat-title" name="title" value="${escapeHtml(existing?.title || '')}" placeholder="e.g., My Work Meeting Vocabulary Sheet" required /></div>
      <div class="form-row-2">
        <div class="field">
          <label for="mat-type">Type</label>
          <select class="select" id="mat-type" name="type" ${matType === 'Uploaded File' ? 'disabled' : ''}>
            ${['Note / Markdown', 'Study Guide', ...(matType === 'Uploaded File' ? ['Uploaded File'] : [])]
              .map((t) => `<option value="${t}" ${matType === t ? 'selected' : ''}>${t}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label for="mat-phase">Phase</label>
          <select class="select" id="mat-phase" name="phaseId">
            ${state.phases.map((p) => `<option value="${p.id}" ${(existing?.phaseId || state.profile.activePhaseId) === p.id ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field"><label for="mat-tags">Tags (comma separated)</label><input type="text" class="input" id="mat-tags" name="tags" value="${escapeHtml((existing?.tags || ['Everyday']).join(', '))}" /></div>
      <div class="field"><label for="mat-notes">Short Summary</label><input type="text" class="input" id="mat-notes" name="notes" value="${escapeHtml(existing?.notes || '')}" /></div>
      ${
        matType !== 'Uploaded File'
          ? `<div class="field"><label for="mat-content">Markdown Content</label><textarea class="textarea" id="mat-content" name="content" rows="10" placeholder="# Study Note&#10;- ...">${escapeHtml(existing?.content || '')}</textarea></div>`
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
          <div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">${escapeHtml(m.notes || m.type)}</div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button type="button" class="btn btn-sm" id="preview-edit-note-btn">Edit</button>
          <button type="button" class="icon-btn" id="close-modal-btn" aria-label="Close preview">${ICONS.close(16)}</button>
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
  if (mime === 'application/pdf' || nameLower.endsWith('.pdf')) {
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
        <div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">${escapeHtml(record.name)} · ${formatBytes(record.size)}</div>
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0;">
        <a class="btn btn-sm btn-primary" href="${url}" download="${escapeHtml(record.name)}">Download ↓</a>
        <button type="button" class="icon-btn" id="close-modal-btn" aria-label="Close preview">${ICONS.close(16)}</button>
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
      <button type="button" class="icon-btn" id="close-modal-btn" aria-label="Close dialog">${ICONS.close(16)}</button>
    </div>
    <form class="form-grid" id="vocab-form">
      <div class="form-row-2">
        <div class="field"><label for="voc-hanzi">Simplified Hanzi</label><input type="text" class="input" id="voc-hanzi" name="hanzi" lang="zh-CN" value="${escapeHtml(existing?.hanzi || '')}" required /></div>
        <div class="field"><label for="voc-pinyin">Pinyin</label><input type="text" class="input" id="voc-pinyin" name="pinyin" value="${escapeHtml(existing?.pinyin || '')}" required /></div>
      </div>
      <div class="form-row-2">
        <div class="field"><label for="voc-meaning">English Meaning</label><input type="text" class="input" id="voc-meaning" name="meaning" value="${escapeHtml(existing?.meaning || '')}" required /></div>
        <div class="field"><label for="voc-tones">Tone Pattern</label><input type="text" class="input" id="voc-tones" name="tones" value="${escapeHtml(existing?.tones || '')}" placeholder="e.g., 1+4" /></div>
      </div>
      <div class="form-row-2">
        <div class="field">
          <label for="voc-cat">Category</label>
          <select class="select" id="voc-cat" name="category">
            ${['Everyday', 'Travel', 'Work', 'Business/Tech'].map((c) => `<option value="${c}" ${(existing?.category || 'Everyday') === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="voc-phase">Phase</label>
          <select class="select" id="voc-phase" name="phaseId">
            ${state.phases.map((p) => `<option value="${p.id}" ${(existing?.phaseId || state.profile.activePhaseId) === p.id ? 'selected' : ''}>${escapeHtml(p.code)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field"><label for="voc-ex">Example Sentence (Hanzi)</label><input type="text" class="input" id="voc-ex" name="example" lang="zh-CN" value="${escapeHtml(existing?.example || '')}" /></div>
      <div class="field"><label for="voc-ex-en">Example Translation (English)</label><input type="text" class="input" id="voc-ex-en" name="exampleEn" value="${escapeHtml(existing?.exampleEn || '')}" /></div>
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
      <button type="button" class="icon-btn" id="close-modal-btn" aria-label="Close settings">${ICONS.close(16)}</button>
    </div>
    <form class="form-grid" id="settings-form">
      <div class="form-row-2">
        <div class="field"><label for="set-goal">Daily Study Goal (minutes)</label><input type="number" class="input" id="set-goal" name="dailyGoalMin" min="5" max="240" value="${state.profile.dailyGoalMin || 30}" /></div>
        <div class="field">
          <label for="set-phase">Active Learning Phase</label>
          <select class="select" id="set-phase" name="activePhaseId">
            ${state.phases.map((p) => `<option value="${p.id}" ${p.id === state.profile.activePhaseId ? 'selected' : ''}>${escapeHtml(p.code)} — ${escapeHtml(p.title)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div><button type="submit" class="btn btn-primary">Save Preferences</button></div>
    </form>

    <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:10px;">
      <div class="section-kicker">Offline JSON Snapshot</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm" id="export-json-btn">Export JSON ↓</button>
        <button type="button" class="btn btn-sm" id="import-json-btn">Import JSON ↑</button>
        <input type="file" id="import-json-input" accept="application/json" class="hidden" />
        <button type="button" class="btn btn-sm btn-danger" id="reset-all-btn" style="margin-left:auto;">Reset Starter Curriculum</button>
      </div>
    </div>
  `);

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.profile.dailyGoalMin = Math.min(240, Math.max(5, Number(fd.get('dailyGoalMin')) || 30));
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
      hydrateSeedMetadata(state);
      await persist();
      applyTheme(state.profile?.theme || 'light');
      closeModal();
      showToast('Backup restored!', 'success');
      renderCurrentView();
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error');
    }
  });

  document.getElementById('reset-all-btn')?.addEventListener('click', () => {
    openConfirmModal({
      title: 'Reset Starter Curriculum?',
      message: 'This clears local progress, custom notes, logs, and uploaded files and restores the fresh self-contained curriculum.',
      confirmLabel: 'Reset Everything',
      danger: true,
      onConfirm: async () => {
        await clearAllStorage();
        state = createInitialState();
        await persist({ syncCloud: Boolean(cloudUser) });
        applyTheme(state.profile.theme);
        resetTimerToSegment(-1);
        showToast('Reset to self-contained starter curriculum.');
        renderCurrentView();
      },
    });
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
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    const nextOpen = !sidebar?.classList.contains('open');
    sidebar?.classList.toggle('open', nextOpen);
    backdrop?.classList.toggle('open', nextOpen);
    document.getElementById('mobile-menu-btn')?.setAttribute('aria-expanded', String(nextOpen));
    syncOverlayBodyLock();
  });
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  // Persistent mini-timer controls
  document.getElementById('sidebar-timer-toggle')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleTimer();
  });
  document.querySelector('.sidebar-timer-info')?.addEventListener('click', () => navigate('dashboard'));
  document.getElementById('mobile-timer-chip')?.addEventListener('click', () => navigate('dashboard'));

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

  // Flush pending notes & stop speech safely on page unload
  window.addEventListener('beforeunload', () => {
    flushPendingNotes();
    stopActiveMediaAndAudio();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (isModalOpen()) { closeModal(); return; }
      if (isDrawerOpen()) { closeLessonDrawer(); return; }
      if (document.getElementById('sidebar')?.classList.contains('open')) { closeMobileSidebar(); return; }
    }

    // Never fire background studio hotkeys while typing or while any modal/drawer is open
    if (isModalOpen() || isDrawerOpen()) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (currentView === 'vocab' && practiceSubtab === 'flashcards') {
      if (e.code === 'Space') {
        e.preventDefault();
        const card = getFlashcardDeck()[fcIndex];
        if (!card) return;
        fcFlipped = !fcFlipped;
        if (fcFlipped) speakMandarin(card.hanzi);
        const sub = document.getElementById('practice-subview');
        if (sub) renderFlashcardStudio(sub);
      } else if (fcFlipped && ['1', '2', '3'].includes(e.key)) {
        rateCurrentFlashcard(Number(e.key) - 1);
      }
    } else if (currentView === 'vocab' && practiceSubtab === 'ear') {
      const choices = getEarChoices();
      if (e.key.toLowerCase() === 'r' && earCurrentItem) {
        e.preventDefault();
        speakMandarin(earCurrentItem.zh);
      } else if (earAnswered === null && ['1', '2', '3', '4'].includes(e.key)) {
        const choice = choices[Number(e.key) - 1];
        if (choice) {
          e.preventDefault();
          answerEarQuestion(choice.val);
        }
      } else if (earAnswered !== null && e.key === 'Enter') {
        e.preventDefault();
        pickNextEarItem();
        const sub = document.getElementById('practice-subview');
        if (sub) renderEarTrainerStudio(sub);
        speakMandarin(earCurrentItem.zh);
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
