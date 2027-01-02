import type {
	Lesson,
	Material,
	Phase,
	TonePairCell,
	VocabItem,
	WeeklyScheduleStage,
	WorkspaceState
} from '#lib/types/domain';
import { CORE_VOCAB_PACK } from './vocab-packs';

// 100% Self-Contained Simplified Mandarin Curriculum (Zero External Websites or Third-Party Apps).
// Tailored for: Simplified Chinese, 30 min/day, Everyday Conversation & Travel -> Business/Tech & Work.

export const CURRICULUM_VERSION = 4;

export const PHASES: Phase[] = [
  {
    id: 'phase-0',
    index: 0,
    code: 'Phase 0',
    title: 'Sound & Script Foundation',
    hanzi: '语音与汉字入门',
    hsk: 'Pre-HSK',
    cefr: 'Pre-A1',
    targetWords: 50,
    targetChars: 50,
    estHours: 25,
    timeline30m: 'Weeks 1–4',
    focusTag: 'Phonetics',
    description:
      'Master Pinyin sound traps, the 4 tones + neutral tone, all 20 tone pairs, tone sandhi rules, and phono-semantic character logic using HanziPath’s built-in audio studios.',
    timerSplits: [
      { label: 'Pinyin & Tone Chart', minutes: 10 },
      { label: 'Ear Trainer & Lesson', minutes: 12 },
      { label: 'Vocab & Typing Drill', minutes: 8 },
    ],
    exitChecklist: [
      { id: 'p0-c1', text: 'Score 90%+ in HanziPath’s built-in Ear & Tone Trainer quiz', done: false },
      { id: 'p0-c2', text: 'Speak and shadow all 20 tone pairs in the Tone Matrix', done: false },
      { id: 'p0-c3', text: 'Complete all Phase 0 Pinyin Typing Drills with your Simplified keyboard', done: false },
      { id: 'p0-c4', text: 'Review all 18 core semantic radicals in the Character Explorer', done: false },
      { id: 'p0-c5', text: 'Read & pass the quiz for Built-In Story 1: 第一杯咖啡 (First Coffee)', done: false },
    ],
  },
  {
    id: 'phase-1',
    index: 1,
    code: 'Phase 1',
    title: 'Survival & Travel Basics',
    hanzi: '日常与旅行生存',
    hsk: 'HSK 1–2',
    cefr: 'A1',
    targetWords: 500,
    targetChars: 371,
    estHours: 150,
    timeline30m: 'Months 2–9',
    focusTag: 'Travel',
    description:
      'Master core Mandarin word order, dining, hotels, airports, subways, numbers, and reading connected dialogues with Pinyin turned off.',
    timerSplits: [
      { label: 'Flashcards Review', minutes: 8 },
      { label: 'Grammar & Graded Story', minutes: 12 },
      { label: 'Shadowing & Typing', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p1-c1', text: 'Read 午餐吃什么？ and 机场、滴滴和酒店 with Pinyin toggled OFF', done: false },
      { id: 'p1-c2', text: 'Shadow all Phase 1 travel dialogues using the built-in Voice Recorder', done: false },
      { id: 'p1-c3', text: 'Master Phase 1 Grammar units (Word Order, Questions, Measure Words, Aspect)', done: false },
      { id: 'p1-c4', text: 'Master 100% of starter Everyday & Travel flashcards', done: false },
    ],
  },
  {
    id: 'phase-2',
    index: 2,
    code: 'Phase 2',
    title: 'Elementary Conversation',
    hanzi: '基础自由交流',
    hsk: 'HSK 3',
    cefr: 'A2',
    targetWords: 1000,
    targetChars: 655,
    estHours: 350,
    timeline30m: 'Months 10–20',
    focusTag: 'Everyday',
    description:
      'Build real conversational fluency with resultative complements (看完, 听得懂), 把 sentences, comparisons, logical connectors, and office small talk.',
    timerSplits: [
      { label: 'Flashcards Review', minutes: 8 },
      { label: 'Story & Grammar Lab', minutes: 12 },
      { label: 'Voice Recording & Notes', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p2-c1', text: 'Read and pass quizzes for 忙碌的星期一 and 去北京出差 without Pinyin', done: false },
      { id: 'p2-c2', text: 'Record a 2-minute solo Mandarin summary of your workday in Voice Shadowing', done: false },
      { id: 'p2-c3', text: 'Use resultative complements and 把 structures accurately in your lesson notes', done: false },
    ],
  },
  {
    id: 'phase-3',
    index: 3,
    code: 'Phase 3',
    title: 'Workplace & Tech Bridge',
    hanzi: '职场与科技过渡',
    hsk: 'HSK 4',
    cefr: 'B1',
    targetWords: 2000,
    targetChars: 1096,
    estHours: 700,
    timeline30m: 'Year 2–3.5',
    focusTag: 'Work',
    description:
      'Pivot directly into modern workplace Mandarin: WeChat/Feishu messaging etiquette, tech & product terminology, 就 vs 才, and polite alignment.',
    timerSplits: [
      { label: 'Work/Tech Flashcards', minutes: 7 },
      { label: 'Workplace Dialogue & Grammar', minutes: 13 },
      { label: 'Drafting Messages & Shadowing', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p3-c1', text: 'Master the Feishu/WeChat Pre-Launch Product Sync story (产品上线前的同步)', done: false },
      { id: 'p3-c2', text: 'Complete all Tech & Work Typing Drills without Pinyin hints', done: false },
      { id: 'p3-c3', text: 'Write 5 realistic workplace status updates in your Materials Vault notes', done: false },
    ],
  },
  {
    id: 'phase-4',
    index: 4,
    code: 'Phase 4',
    title: 'Business & Tech Fluency',
    hanzi: '商务与科技流利',
    hsk: 'HSK 5',
    cefr: 'B2',
    targetWords: 3600,
    targetChars: 1527,
    estHours: 1400,
    timeline30m: 'Year 3.5–5.5',
    focusTag: 'Business/Tech',
    description:
      'Read native-style Chinese AI & tech essays, deploy high-ROI business Chengyu (事半功倍, 一目了然), and communicate trade-offs clearly in meetings.',
    timerSplits: [
      { label: 'Chengyu & Tech Flashcards', minutes: 6 },
      { label: 'Native Tech Essay & Handbooks', minutes: 14 },
      { label: 'Executive Summary & Shadowing', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p4-c1', text: 'Read 人工智能产品如何真正落地 with Pinyin & English hidden', done: false },
      { id: 'p4-c2', text: 'Master the Built-In Top 16 Business & Everyday Chengyu Handbook', done: false },
      { id: 'p4-c3', text: 'Write a 300-character product analysis in your Vault Notes', done: false },
    ],
  },
  {
    id: 'phase-5',
    index: 5,
    code: 'Phase 5',
    title: 'Advanced Professional Command',
    hanzi: '高级专业掌控',
    hsk: 'HSK 6',
    cefr: 'C1',
    targetWords: 5400,
    targetChars: 1940,
    estHours: 2400,
    timeline30m: 'Year 5.5–7.5',
    focusTag: 'Business/Tech',
    description:
      'Master formal written register (书面语), near-synonym precision (实施 vs 实行, 反映 vs 反应), cross-border strategy memos, and persuasive presentations.',
    timerSplits: [
      { label: 'Register & Synonym Review', minutes: 5 },
      { label: 'Formal Memo & Register Lab', minutes: 15 },
      { label: 'Register-Shift Writing Drill', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p5-c1', text: 'Complete the Register Shift study (口语 vs 书面语：跨国技术合作汇报)', done: false },
      { id: 'p5-c2', text: 'Rewrite 3 casual spoken updates into formal 书面语 memos in your Vault', done: false },
      { id: 'p5-c3', text: 'Master the Built-In Near-Synonym Precision Handbook', done: false },
    ],
  },
  {
    id: 'phase-6',
    index: 6,
    code: 'Phase 6',
    title: 'Executive & Expert Mastery',
    hanzi: '专家与近母语精通',
    hsk: 'HSK 7–9',
    cefr: 'C2+',
    targetWords: 11000,
    targetChars: 3088,
    estHours: 4000,
    timeline30m: 'Year 7.5+',
    focusTag: 'Business/Tech',
    description:
      'Command Classical Chinese roots living inside modern speeches (之, 于, 以, 乃, 方), rhetorical polish, deep industry specialization, and native-level prosody.',
    timerSplits: [
      { label: 'Classical Roots & Idioms', minutes: 5 },
      { label: 'Executive Rhetoric Reader', minutes: 15 },
      { label: 'Long-Form Essay & Prosody', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p6-c1', text: 'Master 现代商业演讲中的文言与成语 and Classical Particles Grammar Unit', done: false },
      { id: 'p6-c2', text: 'Shadow and record an authoritative 3-minute keynote excerpt in Voice Studio', done: false },
      { id: 'p6-c3', text: 'Build your personal industry glossary inside the Materials Vault & Vocab Bank', done: false },
    ],
  },
];

export const INITIAL_LESSONS: Lesson[] = [
  // Phase 0
  {
    id: 'les-p0-1',
    phaseId: 'phase-0',
    order: 1,
    title: 'Day 1: The 4 Tones, Pinyin Traps & First 10 Words',
    durationMin: 30,
    tags: ['Phonetics', 'Everyday', 'Travel', 'Work'],
    status: 'in_progress',
    completedAt: null,
    showToneQuickBar: true,
    storyId: 'story-p0-coffee',
    labTab: 'pinyin',
    vocabIds: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10'],
    summary: 'Complete your entire Day 1 session right inside HanziPath: 4 tones audio, built-in Pinyin Chart, first 10 words, and a quick practice check.',
    guide: `### Today's 30-Minute Beginner Plan
- [ ] **Min 0–5 (Audio Check & Quick Intro)**: Tap any card in the **5 Tones Audio Bar** below to make sure you can hear Mandarin clearly, then click **Read** on the **Tone Sandhi & Pinyin Traps Handbook** below for a quick overview.
- [ ] **Min 5–12 (The 4 Tones + Neutral)**: Tap each button in the **5 Tones Audio Bar** below (\`mā / má / mǎ / mà / ma\`) and mimic the pitch aloud. Tip: in real speech, the 3rd tone stays **low and relaxed** most of the time!
- [ ] **Min 12–20 (Built-In Pinyin Sound Chart)**: Click **Open Pinyin Chart** below and listen to Sound Traps 1–3: \`j / q / x\` (smile, tongue behind bottom teeth), \`zh / ch / sh / r\` (tongue curled back), \`z / c / s\` (flat behind top teeth), and \`ü\` ("ee" tongue + "oo" lips).
- [ ] **Min 20–27 (First 10 Words Audio)**: Tap the speaker icon and **0.6x** (slow) on all 10 **Lesson Vocabulary Cards** below and repeat each word 3 times aloud: 你好, 谢谢, 请问, 咖啡, 中国, 工作, 电脑, 手机, 北京, 再见.
- [ ] **Min 27–30 (Quick Practice Check)**: Launch **Typing & Voice** (works in Pinyin mode with no Chinese keyboard needed!) or jot down the words you liked best in **Your Lesson Notes** below.`,
    userNotes: '',
    materialIds: ['mat-guide-tones', 'mat-guide-radicals'],
  },
  {
    id: 'les-p0-2',
    phaseId: 'phase-0',
    order: 2,
    title: 'All 20 Tone Pairs & Tone Sandhi Rules (不, 一, 3+3)',
    durationMin: 30,
    tags: ['Phonetics'],
    status: 'not_started',
    completedAt: null,
    showToneQuickBar: true,
    labTab: 'ear',
    vocabIds: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8'],
    summary: 'Train muscle memory on 2-syllable tone combinations using HanziPath’s built-in 20 Tone-Pair Matrix and Ear Trainer.',
    guide: `### Why Tone Pairs Are the Real Secret
Most Mandarin words are 2 syllables long. Drilling all 20 pairs builds natural rhythm far faster than single syllables.

### 3 Essential Tone Sandhi Rules
- **3 + 3 → 2 + 3**: \`你好 nǐ hǎo\` → spoken \`ní hǎo\`.
- **不 (bù) before a 4th tone → bú**: \`不是 bù shì\` → \`bú shì\`.
- **一 (yī)**: Before 4th tone → \`yí\` (\`一个 yí gè\`); before 1st/2nd/3rd tone → \`yì\` (\`一杯 yì bēi\`).

### 30-Minute Built-In Drill
- [ ] Click **Open Ear & Tone Trainer** below and click through all 20 cells of the **Tone-Pair Matrix** aloud.
- [ ] Switch to the **Blind Tone Quiz** right above the matrix and score 10+ correct answers.
- [ ] Open the **Tone Sandhi Handbook** below to review tricky exceptions.`,
    userNotes: '',
    materialIds: ['mat-guide-tones'],
  },
  {
    id: 'les-p0-3',
    phaseId: 'phase-0',
    order: 3,
    title: 'How Chinese Characters Work (Phono-Semantic Logic & Radicals)',
    durationMin: 30,
    tags: ['Phonetics', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    labTab: 'characters',
    vocabIds: ['v1', 'v3', 'v6', 'v7', 'v8'],
    summary: 'Stop treating characters as random pictures: explore meaning radicals + sound hints in the built-in Character Explorer.',
    guide: `### The 80% Shortcut: Phono-Semantic Compounds (形声字)
Over 80% of Simplified characters combine one **meaning component** + one **sound hint**:
- \`请 (qǐng, please)\` = \`讠\` (speech) + \`青 (qīng)\` (sound)
- \`问 (wèn, ask)\` = \`口\` (mouth) + \`门 (mén)\` (door/sound)
- \`铁 (tiě, iron/metro)\` = \`钅\` (metal) + \`失\` (sound)

### 30-Minute Built-In Drill
- [ ] Click **Open Character Explorer** below and study all **18 Core Semantic Radicals** (\`氵, 讠, 亻, 口, 木, 扌, 心, 女, 日, 火, 钅, 饣, 辶, 宀, 目, 门, 车, 贝\`).
- [ ] Inspect 10 character breakdown cards (\`好, 请, 问, 谢, 电, 脑, 机, 工, 作, 明\`) and tap 🔊 on their compound words.`,
    userNotes: '',
    materialIds: ['mat-guide-radicals'],
  },
  {
    id: 'les-p0-4',
    phaseId: 'phase-0',
    order: 4,
    title: 'Phase 0 Checkpoint: Blind Ear Test, Voice Check & First Story',
    durationMin: 30,
    tags: ['Phonetics', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p0-coffee',
    labTab: 'ear',
    vocabIds: ['v1', 'v2', 'v3', 'v4', 'v6', 'v7', 'v10'],
    summary: 'Test your ear blind, record your voice to self-check tones, and read your first built-in Mandarin story!',
    guide: `### Phase 0 Graduation Checklist
- [ ] Run **15 questions** in the built-in **Ear Trainer (Single Tones + Pinyin Sound Traps)** — aim for 85–90%+.
- [ ] Click **Open Built-In Story: 第一杯咖啡** below, listen line-by-line, and pass the 2 comprehension questions.
- [ ] Open **Typing & Voice Studio**, record yourself saying the 6 lines of *第一杯咖啡*, and play your recording back next to the native audio.`,
    userNotes: '',
    materialIds: ['mat-guide-tones', 'mat-guide-radicals'],
  },

  // Phase 1
  {
    id: 'les-p1-1',
    phaseId: 'phase-1',
    order: 1,
    title: 'Core Word Order, Pronouns & Introducing Yourself + Job',
    durationMin: 30,
    tags: ['Everyday', 'Work'],
    status: 'not_started',
    completedAt: null,
    labTab: 'typing',
    vocabIds: ['v1', 'v5', 'v6', 'v9', 'v23'],
    summary: 'Master Subject + Time + Location + Verb + Object and introduce your name, city, and work role.',
    guide: `### Golden Word Order Formula
\`Subject + Time + Location + Verb + Object\`
- **我明天在北京工作。** (\`Wǒ míngtiān zài Běijīng gōngzuò.\`) — I work in Beijing tomorrow.

### Essential Intro Patterns
- **我叫...** — My name is...
- **我是工程师 / 产品经理。** — I am an engineer / product manager.
- **很高兴认识你！** — Nice to meet you!

### Built-In Practice
- [ ] Open **Stories & Grammar → Grammar Handbook** and study **Golden Mandarin Word Order**.
- [ ] Write a 3-sentence Mandarin self-intro in your Lesson Notes below and record yourself speaking it in **Typing & Voice Studio**.`,
    userNotes: '',
    materialIds: ['mat-guide-grammar-a1'],
  },
  {
    id: 'les-p1-2',
    phaseId: 'phase-1',
    order: 2,
    title: 'Numbers, Money, Dates, Time & Scheduling Basics',
    durationMin: 30,
    tags: ['Travel', 'Work', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    labTab: 'flashcards',
    vocabIds: ['v15', 'v11', 'v21'],
    summary: 'Handle prices, WeChat Pay totals, meeting times, weekdays, and dates cleanly.',
    guide: `### Logical Mandarin Time & Money System
- Months = Number + \`月\` (\`一月\` Jan … \`十二月\` Dec).
- Days of week = \`星期\` + Number (\`星期一\` Mon … \`星期六\` Sat, \`星期天\` Sun).
- Use **两 (liǎng)** instead of 二 before measure words: \`两点\` (2:00), \`两杯咖啡\` (2 coffees).

### Built-In Practice
- [ ] Study **Essential Measure Words** in the built-in Grammar Handbook.
- [ ] Say 5 prices (¥18, ¥48, ¥120) and 5 meeting times (9:00, 14:30, 17:15) aloud in Mandarin.`,
    userNotes: '',
    materialIds: ['mat-guide-grammar-a1', 'mat-guide-travel'],
  },
  {
    id: 'les-p1-3',
    phaseId: 'phase-1',
    order: 3,
    title: 'Travel Survival 1: Restaurants, Coffee & WeChat Pay',
    durationMin: 30,
    tags: ['Travel', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p1-restaurant',
    vocabIds: ['v4', 'v11', 'v15', 'v16', 'v17'],
    summary: 'Read and shadow the built-in Shanghai lunch dialogue: asking recommendations, spice level, and QR payment.',
    guide: `### Built-In Travel Dialogue Study
- [ ] Click **Open Story: 午餐吃什么？** below.
- [ ] **Pass 1**: Read with Pinyin + English ON, tapping 🔊 on every sentence.
- [ ] **Pass 2**: Toggle **Pinyin OFF** and **English OFF** to train pure Simplified character recognition!
- [ ] Save all 4 story vocab words (\`推荐, 微辣, 二维码, 一共\`) straight into your Vocab Bank and pass the comprehension quiz.`,
    userNotes: '',
    materialIds: ['mat-guide-dining', 'mat-guide-travel'],
  },
  {
    id: 'les-p1-4',
    phaseId: 'phase-1',
    order: 4,
    title: 'Travel Survival 2: Airports, Didi Rides, Subways & Hotels',
    durationMin: 30,
    tags: ['Travel'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p1-hotel',
    vocabIds: ['v3', 'v12', 'v13', 'v14', 'v18'],
    summary: 'Master airport taxis, hotel check-in, passports, breakfast hours, and walking directions.',
    guide: `### Built-In Transit & Hotel Practice
- [ ] Click **Open Story: 机场、滴滴和酒店** below and listen through all 8 lines.
- [ ] Toggle Pinyin OFF and read the customer lines aloud without hesitating.
- [ ] Open the built-in **China Travel Survival Handbook** below and practice the emergency & transit phrases.`,
    userNotes: '',
    materialIds: ['mat-guide-travel'],
  },
  {
    id: 'les-p1-5',
    phaseId: 'phase-1',
    order: 5,
    title: 'Questions, Measure Words & Core Aspect (在, 了, 过)',
    durationMin: 30,
    tags: ['Everyday'],
    status: 'not_started',
    completedAt: null,
    labTab: 'flashcards',
    vocabIds: ['v16', 'v19', 'v5', 'v9'],
    summary: 'Talk about ongoing actions, completed events, and past travel experiences without verb conjugation.',
    guide: `### Built-In Grammar Study
- [ ] Open **Stories & Grammar → Grammar Handbook** and study: **Asking Questions**, **Essential Measure Words**, and **Aspect (在, 了, 过)**.
- [ ] Write 3 original sentences in your notes below: 1 using \`正在\`, 1 using \`了\`, and 1 using \`过\` (e.g., \`我去过上海\`).`,
    userNotes: '',
    materialIds: ['mat-guide-grammar-a1'],
  },

  // Phase 2
  {
    id: 'les-p2-1',
    phaseId: 'phase-2',
    order: 1,
    title: 'Resultative & Potential Complements (看完, 听得懂, 写完)',
    durationMin: 30,
    tags: ['Everyday', 'Work'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p2-monday',
    vocabIds: ['v21', 'v22', 'v23', 'v24'],
    summary: 'Unlock natural A2 expression by attaching result endings directly to verbs.',
    guide: `### The #1 Upgrade From A1 to A2
- **听懂** → **听得懂** (can understand) / **听不懂** (can’t understand)
- **写完** → **我已经把报告写完了** (I finished writing the report)

### Built-In Practice
- [ ] Study **Resultative & Potential Complements** in the Grammar Handbook.
- [ ] Open **Built-In Story: 忙碌的星期一**, listen at normal speed, and pass the quiz.`,
    userNotes: '',
    materialIds: ['mat-guide-grammar-a2'],
  },
  {
    id: 'les-p2-2',
    phaseId: 'phase-2',
    order: 2,
    title: '把 Sentences, Comparisons (比) & Paired Connectors',
    durationMin: 30,
    tags: ['Everyday', 'Work'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p2-monday',
    vocabIds: ['v22', 'v24', 'v29'],
    summary: 'Handle files/objects with 把 (请把文件发给我) and link arguments with 虽然…但是 and 如果…就.',
    guide: `### Built-In Practice
- [ ] Study **The 把 Structure** and **Paired Logical Connectors** in the Grammar Handbook.
- [ ] Translate these 2 work sentences into Simplified Mandarin inside your Lesson Notes: *"Please send the report to me"* and *"Although time is tight, we can finish today."*`,
    userNotes: '',
    materialIds: ['mat-guide-grammar-a2'],
  },
  {
    id: 'les-p2-3',
    phaseId: 'phase-2',
    order: 3,
    title: 'Business Travel: High-Speed Rail, Client Visits & Demos',
    durationMin: 30,
    tags: ['Travel', 'Work'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p2-trip',
    vocabIds: ['v9', 'v20', 'v21', 'v22'],
    summary: 'Combine travel and office Mandarin through the built-in Beijing business trip story (去北京出差).',
    guide: `### Built-In Story & Shadowing
- [ ] Open **Built-In Story: 去北京出差** below.
- [ ] Listen twice, toggle Pinyin OFF, and save \`高铁, 拜访, 演示\` to your Vocab Bank.
- [ ] Record a 60-second voice note in **Typing & Voice Studio** describing a real or imaginary business trip.`,
    userNotes: '',
    materialIds: ['mat-guide-travel', 'mat-guide-workplace'],
  },

  // Phase 3
  {
    id: 'les-p3-1',
    phaseId: 'phase-3',
    order: 1,
    title: 'Workplace WeChat, Feishu & Polite Alignment Etiquette',
    durationMin: 30,
    tags: ['Work', 'Business/Tech'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p3-sync',
    labTab: 'typing',
    vocabIds: ['v17', 'v24', 'v25', 'v29'],
    summary: 'Master real Chinese office chat culture: 收到, 辛苦了, 麻烦您, 同步进度, and 对齐.',
    guide: `### Built-In Workplace Immersion
- [ ] Open **Built-In Story: 产品上线前的同步** below and study all 6 team chat messages.
- [ ] Read **Polite Workplace Cushioning** in the Grammar Handbook and the **WeChat & Feishu Workplace Phrasebook** below.
- [ ] Complete the Work Typing Drills (\`收到, 辛苦了, 需求, 上线\`) in **Practice Studio → Typing & Voice**.`,
    userNotes: '',
    materialIds: ['mat-guide-workplace'],
  },
  {
    id: 'les-p3-2',
    phaseId: 'phase-3',
    order: 2,
    title: 'Core Tech, Product & AI Glossary (需求, 上线, 接口, 优化)',
    durationMin: 30,
    tags: ['Business/Tech', 'Work'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p3-sync',
    vocabIds: ['v7', 'v8', 'v26', 'v27', 'v28', 'v30'],
    summary: 'Build fluency across software engineering, product specs, QA testing, analytics, and AI discussions.',
    guide: `### Built-In Tech Studio
- [ ] Read the built-in **Tech, Product & AI Mandarin Glossary** below.
- [ ] Study **就 vs 才** in the Grammar Handbook so your timeline updates sound natural.
- [ ] Practice all Business/Tech flashcards with Pinyin hidden.`,
    userNotes: '',
    materialIds: ['mat-guide-tech-glossary', 'mat-guide-workplace'],
  },

  // Phase 4
  {
    id: 'les-p4-1',
    phaseId: 'phase-4',
    order: 1,
    title: 'Native Tech Essay: How AI Products Ship in Production (落地)',
    durationMin: 30,
    tags: ['Business/Tech', 'Work'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p4-ai',
    vocabIds: ['v26', 'v27', 'v28', 'v30'],
    summary: 'Read native-style Chinese tech analysis with Pinyin hidden and master high-impact business Chengyu.',
    guide: `### Native-Style Reading Without Training Wheels
- [ ] Open **Built-In Essay: 人工智能产品如何真正落地** below.
- [ ] Read Paragraph 1–4 first with **Pinyin OFF** and **English OFF**, using audio only if you get stuck.
- [ ] Save \`落地, 痛点, 事半功倍, 一目了然\` into your Vocab Bank and summarize the essay in 3 Chinese sentences in your notes below.`,
    userNotes: '',
    materialIds: ['mat-guide-chengyu', 'mat-guide-tech-glossary'],
  },
  {
    id: 'les-p4-2',
    phaseId: 'phase-4',
    order: 2,
    title: 'Top 16 Everyday & Business Chengyu (成语) for Meetings',
    durationMin: 30,
    tags: ['Business/Tech', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    labTab: 'flashcards',
    vocabIds: ['v31', 'v32', 'v33', 'v34'],
    summary: 'Deploy concise 4-character idioms naturally in discussions without sounding stiff.',
    guide: `### Built-In Chengyu Mastery
- [ ] Open the built-in **Top 16 High-ROI Business & Everyday Chengyu Handbook** below.
- [ ] Pick 4 Chengyu relevant to your real job and write one original work sentence for each inside your Lesson Notes.`,
    userNotes: '',
    materialIds: ['mat-guide-chengyu'],
  },

  // Phase 5
  {
    id: 'les-p5-1',
    phaseId: 'phase-5',
    order: 1,
    title: 'Register Shifting: Casual Speech (口语) → Formal Memo (书面语)',
    durationMin: 30,
    tags: ['Business/Tech', 'Work'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p5-memo',
    vocabIds: ['v35', 'v36', 'v37', 'v38'],
    summary: 'Transform everyday spoken Mandarin into crisp executive memos and strategy proposals.',
    guide: `### Executive Register Upgrade
- [ ] Open **Built-In Study: 口语 vs 书面语：跨国技术合作汇报** below and compare each Spoken vs. Formal pair side-by-side.
- [ ] Study **Spoken → Formal Written Upgrades** in the Grammar Handbook and the **Near-Synonym Precision Guide** below.
- [ ] Rewrite one casual project update from your real job into formal \`书面语\` inside your Lesson Notes.`,
    userNotes: '',
    materialIds: ['mat-guide-register-synonyms'],
  },

  // Phase 6
  {
    id: 'les-p6-1',
    phaseId: 'phase-6',
    order: 1,
    title: 'Classical Chinese Roots (文言文) in Modern Executive Rhetoric',
    durationMin: 30,
    tags: ['Business/Tech', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    storyId: 'story-p6-classical',
    vocabIds: ['v39', 'v40'],
    summary: 'Decode classical particles (之, 于, 以, 乃, 方) and classical maxims used in high-level speeches and essays.',
    guide: `### C2 / HSK 7–9 Rhetoric Study
- [ ] Open **Built-In Study: 现代商业演讲中的文言与成语** below and listen at normal speed.
- [ ] Study **Classical Particles Living in Modern Chinese** in the Grammar Handbook and the **Classical Roots Cheat Sheet** below.
- [ ] Shadow both keynote excerpts in **Typing & Voice Studio**, focusing on pacing, stress, and authoritative delivery.`,
    userNotes: '',
    materialIds: ['mat-guide-classical'],
  },
];

// 100% Built-In Study Handbooks & Cheat Sheets (Zero External Links!)
export const INITIAL_MATERIALS: Material[] = [
  {
    id: 'mat-guide-tones',
    title: 'Handbook: Tone Sandhi & The 4 Pinyin Sound Traps',
    phaseId: 'phase-0',
    type: 'Study Guide',
    tags: ['Phonetics'],
    favorite: true,
    notes: 'Complete Phase 0 pronunciation handbook covering pitch contours, tone changes, and mouth/tongue positioning.',
    content: `# Tone Sandhi & The 4 Pinyin Sound Traps

## 1. Pitch Scale (1 = Lowest, 5 = Highest)
- **1st Tone (\`55\`)**: High and completely flat — \`mā 妈\` (mom).
- **2nd Tone (\`35\`)**: Smooth upward rise like asking *"What?"* — \`má 麻\`.
- **3rd Tone (\`21\`)**: **Low and flat 90% of the time!** Only dip up (\`214\`) when the syllable is alone or at the end of a phrase — \`mǎ 马\`.
- **4th Tone (\`51\`)**: Crisp, energetic downward drop like *"No!"* — \`mà 骂\`.
- **Neutral Tone**: Light, quick, unstressed tap — \`ma 吗\`.

## 2. The 3 Essential Tone Sandhi Rules
- **3rd + 3rd → 2nd + 3rd**: \`你好 nǐ hǎo\` → spoken \`ní hǎo\`; \`很好 hěn hǎo\` → \`hén hǎo\`.
- **不 (bù) before a 4th tone → bú**: \`不是 bú shì\`, \`不对 bú duì\`, \`不要 bú yào\`.
- **一 (yī)**:
  - Alone / counting / dates: \`yī\`
  - Before a 4th tone: \`yí\` (\`一个 yí gè\`, \`一下 yí xià\`, \`一共 yígòng\`)
  - Before a 1st / 2nd / 3rd tone: \`yì\` (\`一杯 yì bēi\`, \`一起 yì qǐ\`, \`一台 yì tái\`)

## 3. The 4 Pinyin Sound Traps
- **\`j / q / x\`**: Smile lightly, press tongue tip behind **bottom** teeth.
- **\`zh / ch / sh / r\`**: Curl tongue tip gently **up and back** (retroflex).
- **\`z / c / s\`**: Tongue flat right behind **top** teeth (\`z\` ≈ ds in *cads*, \`c\` ≈ ts in *cats*).
- **\`ü\`**: Say "ee" with your tongue while rounding your lips tightly into "oo". After \`j / q / x / y\`, the two dots disappear (\`去 qù\`, \`需 xū\`, \`鱼 yú\`), but the \`ü\` sound stays!`,
    fileId: null,
    createdAt: '2026-12-30T00:01:00.000Z',
  },
  {
    id: 'mat-guide-radicals',
    title: 'Handbook: Phono-Semantic Character Logic & Stroke Order',
    phaseId: 'phase-0',
    type: 'Study Guide',
    tags: ['Phonetics', 'Everyday'],
    favorite: true,
    notes: 'How 80%+ of Simplified Chinese characters work so you recognize them logically instead of memorizing squiggles.',
    content: `# Phono-Semantic Character Architecture

## Why Characters Are Learnable
Over **80% of modern Chinese characters** are **phono-semantic compounds (形声字)** made of just two parts:
1. **Semantic Component (Meaning Hint)** — tells you the rough topic (water, speech, person, metal, food).
2. **Phonetic Component (Sound Hint)** — hints at the pronunciation!

### Classic Examples
- \`青 (qīng)\` family: \`请 (qǐng)\` speech + qīng = please · \`清 (qīng)\` water + qīng = clear · \`晴 (qíng)\` sun + qīng = sunny.
- \`马 (mǎ)\` family: \`妈 (mā)\` woman + mǎ = mom · \`吗 (ma)\` mouth + mǎ = question particle · \`码 (mǎ)\` stone + mǎ = code/number (\`密码\` password, \`二维码\` QR code).

## 7 Core Stroke Order Principles (For Clean Visual Memory)
1. Top before bottom (\`三\`)
2. Left before right (\`好\`)
3. Horizontal before vertical (\`十\`)
4. Outside before inside (\`问\`)
5. Inside before closing bottom frame (\`国\`, \`日\`)
6. Center vertical before symmetrical sides (\`小\`)
7. Dots/minor strokes last (\`玉\`)`,
    fileId: null,
    createdAt: '2026-12-30T00:02:00.000Z',
  },
  {
    id: 'mat-guide-travel',
    title: 'Handbook: China Travel Survival Kit (Airports, Didi, Metro & Hotels)',
    phaseId: 'phase-1',
    type: 'Study Guide',
    tags: ['Travel', 'Everyday'],
    favorite: true,
    notes: 'Ready-to-use Simplified travel phrasebook for flights, Didi drivers, high-speed rail, hotels, and emergencies.',
    content: `# China Travel Survival Kit (Simplified)

## Airport, Didi & Subway
- **师傅，麻烦去这个地址。** (\`Shīfu, máfan qù zhège dìzhǐ.\`) — Driver, please go to this address.
- **请问，最近的地铁站在哪儿？** — Excuse me, where is the nearest subway station?
- **到机场大概要多久？** — About how long does it take to get to the airport?
- **这里停就可以了，谢谢师傅！** — Stopping right here is fine, thanks driver!

## Hotel Check-In & Requests
- **您好，我预订了房间，住三晚。** — Hello, I reserved a room for 3 nights.
- **请问 Wi-Fi 密码是多少？** — What is the Wi-Fi password?
- **早餐几点开始？在哪里吃？** — What time does breakfast start, and where is it?
- **我可以延迟退房吗？** (\`yánchí tuìfáng\`) — Could I have a late checkout?

## Communication Lifesavers
- **不好意思，能说慢一点吗？** — Sorry, could you speak a bit slower?
- **我没听懂，可以再说一遍吗？** — I didn’t catch that, could you say it once more?`,
    fileId: null,
    createdAt: '2026-12-30T00:03:00.000Z',
  },
  {
    id: 'mat-guide-dining',
    title: 'Handbook: Ordering Food, Coffee & WeChat Pay in China',
    phaseId: 'phase-1',
    type: 'Study Guide',
    tags: ['Travel', 'Everyday'],
    favorite: false,
    notes: 'Customize coffee, specify spice/allergies, order like a local, and pay smoothly.',
    content: `# Dining, Coffee & Payment Phrasebook

## Coffee & Milk Tea Customization
- **冰的 / 热的** — Iced / Hot
- **少冰 / 去冰** — Less ice / No ice
- **不加糖 / 微糖 / 半糖** — No sugar / Light sugar / Half sugar
- **我要一杯冰美式 / 拿铁，去冰不加糖。** — One iced Americano / latte, no ice, no sugar.

## Restaurants
- **请问几位？** — How many people? → **两位 / 一位。**
- **有什么特色菜 / 推荐菜？** — What are your specialty / recommended dishes?
- **不要辣 / 微辣 / 中辣。** — No spice / Mild / Medium spicy.
- **不要香菜 / 不要花生。** — No cilantro / No peanuts.
- **服务员，买单！可以扫微信 / 支付宝吗？** — Check please! Can I scan WeChat / Alipay?`,
    fileId: null,
    createdAt: '2026-12-30T00:04:00.000Z',
  },
  {
    id: 'mat-guide-grammar-a1',
    title: 'Cheat Sheet: Phase 1 Core Grammar (A1 Foundations)',
    phaseId: 'phase-1',
    type: 'Study Guide',
    tags: ['Everyday'],
    favorite: false,
    notes: 'Compact A1 reference: word order, question particles, top measure words, and 了/过/在.',
    content: `# Phase 1 Core Grammar Cheat Sheet

- **Word Order**: \`Subject + Time + Place (在...) + Verb + Object\`
- **Yes/No Questions**: Add \`吗\` at the end (\`你在北京工作吗？\`) or use \`Verb + 不/没 + Verb\` (\`你去不去？\`).
- **Top 8 Measure Words**: \`个\` (general), \`杯\` (cup), \`碗\` (bowl), \`位\` (polite person), \`本\` (book), \`张\` (card/ticket), \`台\` (laptop/device), \`家\` (company/restaurant).
- **Negation**: Use \`不\` for present/future/habits (\`我不喝咖啡\`); use \`没\` for past completion (\`我今天没喝咖啡\`).`,
    fileId: null,
    createdAt: '2026-12-30T00:05:00.000Z',
  },
  {
    id: 'mat-guide-grammar-a2',
    title: 'Cheat Sheet: Phase 2 Grammar (Complements, 把 & Connectors)',
    phaseId: 'phase-2',
    type: 'Study Guide',
    tags: ['Everyday', 'Work'],
    favorite: false,
    notes: 'Quick drills for resultative complements, 把 disposal sentences, and paired logical clauses.',
    content: `# Phase 2 Grammar Upgrade Cheat Sheet

## Resultative & Potential Complements
- \`看完\` (finish reading) · \`写完\` (finish writing) · \`听懂\` (understand by listening) · \`找到\` (find successfully).
- Insert \`得\` (can) or \`不\` (cannot): \`听得懂 / 听不懂\`, \`看得见 / 看不见\`, \`来得及 / 来不及\` (make it in time / too late).

## The 把 Structure
\`Subject + 把 + Object + Verb + Result/Place\`
- **请把报告发到我邮箱。** — Please send the report to my email.
- **我已经把会议时间改到明天了。** — I already moved the meeting time to tomorrow.

## Paired Connectors
- **因为…所以…** (Because... therefore...)
- **虽然…但是…** (Although... yet...)
- **如果…就…** (If... then...)
- **不但…而且…** (Not only... but also...)`,
    fileId: null,
    createdAt: '2026-12-30T00:06:00.000Z',
  },
  {
    id: 'mat-guide-workplace',
    title: 'Handbook: Modern WeChat, Feishu & Office Etiquette',
    phaseId: 'phase-3',
    type: 'Study Guide',
    tags: ['Work', 'Business/Tech'],
    favorite: true,
    notes: 'Real-world workplace templates for acknowledging messages, scheduling meetings, polite follow-ups, and syncing teams.',
    content: `# Modern Chinese Workplace Phrasebook (WeChat / Feishu / Email)

## Daily Chat Replies
- **收到，谢谢！** — Got it, thanks!
- **辛苦了！** — Thanks for your hard work!
- **好的，我马上处理。** — Okay, I’ll handle it right away.
- **没问题，稍后同步给您。** — No problem, I’ll sync back to you shortly.

## Scheduling & Alignment
- **方便的话，我们下午三点开个短会对齐一下。** — If convenient, let’s have a quick sync at 3 PM to align.
- **不好意思，三点我有一个冲突，改到四点可以吗？** — Sorry, I have a conflict at 3 PM; can we move to 4 PM?
- **会议纪要已经整理好了，麻烦大家确认一下。** — Meeting notes are ready, please review and confirm.

## Polite Disagreement & Escalation
- **我理解您的考虑，不过从技术风险来看，我建议...** — I understand your concern; however, from a technical risk perspective, I recommend...`,
    fileId: null,
    createdAt: '2026-12-30T00:07:00.000Z',
  },
  {
    id: 'mat-guide-tech-glossary',
    title: 'Handbook: Tech, Product, Engineering & AI Mandarin Glossary',
    phaseId: 'phase-3',
    type: 'Study Guide',
    tags: ['Business/Tech', 'Work'],
    favorite: true,
    notes: 'Essential modern vocabulary used across Chinese tech teams, startups, cloud engineering, and AI discussions.',
    content: `# Tech, Product & AI Mandarin Glossary

| Hanzi | Pinyin | Meaning |
| :--- | :--- | :--- |
| **需求** | \`xūqiú\` | Product requirement / spec / demand |
| **上线** | \`shàngxiàn\` | Launch / ship to production |
| **迭代** | \`diédài\` | Iterate / sprint release |
| **接口** | \`jiēkǒu\` | API / interface |
| **架构** | \`jiàgòu\` | System architecture |
| **部署** | \`bùshǔ\` | Deploy |
| **性能** | \`xìngnéng\` | Performance |
| **稳定** | \`wěndìng\` | Stable / reliable |
| **数据埋点** | \`shùjù máidiǎn\` | Analytics event tracking |
| **痛点** | \`tòngdiǎn\` | User pain point |
| **落地** | \`luòdì\` | Execute / land in real business workflows |
| **大模型** | \`dàmóxíng\` | Large Language Model (LLM) |
| **算力** | \`suànlì\` | Compute power |
| **合规** | \`héguī\` | Regulatory compliance |`,
    fileId: null,
    createdAt: '2026-12-30T00:08:00.000Z',
  },
  {
    id: 'mat-guide-chengyu',
    title: 'Handbook: Top 16 High-ROI Business & Everyday Chengyu (成语)',
    phaseId: 'phase-4',
    type: 'Study Guide',
    tags: ['Business/Tech', 'Everyday'],
    favorite: false,
    notes: 'Four-character idioms you will actually hear in meetings, podcasts, and everyday conversations.',
    content: `# High-ROI Chengyu (成语) for Work & Life

## Strategy, Efficiency & Quality (10)
- **事半功倍 (shìbàn-gōngbèi)** — Half the effort, double the result.
- **一目了然 (yímù-liǎorán)** — Clear at a glance (great for dashboards & decks!).
- **精益求精 (jīngyì-qiújīng)** — Constantly strive for perfection.
- **循序渐进 (xúnxù-jiànjìn)** — Progress step by step systematically.
- **防患于未然 (fánghuàn yú wèirán)** — Prevent trouble before it happens.
- **行稳致远 (xíngwěn-zhìyuǎn)** — Go steady and travel far.
- **知行合一 (zhīxíng-héyī)** — Unity of knowledge and action.
- **实事求是 (shíshì-qiúshì)** — Seek truth from facts; be pragmatic.
- **当务之急 (dāngwù-zhījí)** — The top priority / most urgent task right now.
- **因地制宜 (yīndì-zhìyí)** — Adapt measures to local conditions (key for regional launches!).

## Everyday Life & Problem-Solving (6)
- **顺其自然 (shùnqí-zìrán)** — Let nature take its course.
- **半途而废 (bàntú-érfèi)** — Give up halfway.
- **莫名其妙 (mòmíng-qímiào)** — Baffling / makes no sense.
- **理所当然 (lǐsuǒ-dāngrán)** — Take for granted / as a matter of course.
- **水落石出 (shuǐluò-shíchū)** — The truth finally comes out (great for root-cause debugging!).
- **入乡随俗 (rùxiāng-suísú)** — When in Rome, do as the locals do.`,
    fileId: null,
    createdAt: '2026-12-30T00:09:00.000Z',
  },
  {
    id: 'mat-guide-register-synonyms',
    title: 'Handbook: Spoken → Formal Written (书面语) & Near-Synonyms',
    phaseId: 'phase-5',
    type: 'Study Guide',
    tags: ['Business/Tech', 'Work'],
    favorite: false,
    notes: 'C1 precision guide: convert casual speech into executive memos and avoid classic near-synonym mistakes.',
    content: `# C1 Register Shifting & Near-Synonym Precision

## Spoken (口语) → Formal Written (书面语)
- **因为 → 由于 / 鉴于** (because → due to / given that)
- **打算 → 拟 / 计划** (plan to → intend to)
- **很多 → 诸多 / 大量** (many → numerous)
- **用 → 使用 / 采用** (use → utilize / adopt)
- **马上 → 立即 / 即刻** (right away → immediately)
- **看 → 审阅 / 考察** (look at → review / inspect)

## High-Frequency Near-Synonym Pairs (辨析)
- **反映 (report/reflect a situation)** vs **反应 (react/response)**: \`向团队反映问题\` vs \`市场反应热烈\`.
- **实施 (implement a concrete plan/law)** vs **实行 (put a system/policy into practice)**: \`实施新方案\` vs \`实行远程办公制度\`.
- **陆续 (one after another with gaps)** vs **连续 (continuously without break)**: \`嘉宾陆续到场\` vs \`连续加班三天\`.`,
    fileId: null,
    createdAt: '2026-12-30T00:10:00.000Z',
  },
  {
    id: 'mat-guide-classical',
    title: 'Handbook: Classical Chinese Particles (文言文) in Modern Mandarin',
    phaseId: 'phase-6',
    type: 'Study Guide',
    tags: ['Business/Tech', 'Everyday'],
    favorite: false,
    notes: 'C2 / HSK 7–9 guide to decoding 之, 于, 以, 其, 乃, 而, 方 inside modern speeches, legal prose, and idioms.',
    content: `# Classical Particles Inside Modern Executive Mandarin

- **之 (zhī)** ≈ \`的\` (possessive/modifier) or "it": \`立业之本\` (foundation of building an enterprise), \`总而言之\` (in summary).
- **于 (yú)** ≈ \`在 / 对 / 比\` (in, at, to, than): \`致力于\` (devoted to), \`优于\` (superior to), \`防患于未然\`.
- **以 (yǐ)** ≈ \`用 / 凭借 / 来\` (using, in order to): \`以终为始\` (begin with the end in mind), \`以此为准\`.
- **其 (qí)** ≈ \`他的 / 它的 / 其中\` (its/their): \`顺其自然\`, \`尤其\`.
- **乃 (nǎi)** ≈ \`是 / 竟然\` (is indeed): \`创新乃核心竞争力\`.
- **方 (fāng)** ≈ \`才\` (only then): \`唯有积累，方能行稳致远\`.`,
    fileId: null,
    createdAt: '2026-12-30T00:11:00.000Z',
  },
];

export const INITIAL_VOCAB: VocabItem[] = [
  // Phase 0 Starter 10
  { id: 'v1', hanzi: '你好', pinyin: 'nǐ hǎo (spoken: ní hǎo)', tones: '3+3→2+3', meaning: 'Hello', category: 'Everyday', phaseId: 'phase-0', example: '你好，很高兴认识你！', exampleEn: 'Hello, nice to meet you!', mastery: 1, nextReview: null },
  { id: 'v2', hanzi: '谢谢', pinyin: 'xièxie', tones: '4+0', meaning: 'Thank you', category: 'Everyday', phaseId: 'phase-0', example: '谢谢你的帮助！', exampleEn: 'Thank you for your help!', mastery: 1, nextReview: null },
  { id: 'v3', hanzi: '请问', pinyin: 'qǐngwèn', tones: '3+4', meaning: 'Excuse me / May I ask', category: 'Travel', phaseId: 'phase-0', example: '请问，地铁站在哪儿？', exampleEn: 'Excuse me, where is the subway station?', mastery: 0, nextReview: null },
  { id: 'v4', hanzi: '咖啡', pinyin: 'kāfēi', tones: '1+1', meaning: 'Coffee', category: 'Everyday', phaseId: 'phase-0', example: '我要一杯冰咖啡。', exampleEn: 'I want a cup of iced coffee.', mastery: 0, nextReview: null },
  { id: 'v5', hanzi: '中国', pinyin: 'Zhōngguó', tones: '1+2', meaning: 'China', category: 'Travel', phaseId: 'phase-0', example: '我想去中国旅行和工作。', exampleEn: 'I want to travel and work in China.', mastery: 0, nextReview: null },
  { id: 'v6', hanzi: '工作', pinyin: 'gōngzuò', tones: '1+4', meaning: 'Work / Job', category: 'Work', phaseId: 'phase-0', example: '你在哪家公司工作？', exampleEn: 'Which company do you work at?', mastery: 0, nextReview: null },
  { id: 'v7', hanzi: '电脑', pinyin: 'diànnǎo', tones: '4+3', meaning: 'Computer (electric + brain)', category: 'Business/Tech', phaseId: 'phase-0', example: '我的电脑需要充电。', exampleEn: 'My computer needs to charge.', mastery: 0, nextReview: null },
  { id: 'v8', hanzi: '手机', pinyin: 'shǒujī', tones: '3+1', meaning: 'Mobile phone (hand + machine)', category: 'Business/Tech', phaseId: 'phase-0', example: '请把文件发到我手机上。', exampleEn: 'Please send the file to my phone.', mastery: 0, nextReview: null },
  { id: 'v9', hanzi: '北京', pinyin: 'Běijīng', tones: '3+1', meaning: 'Beijing (north + capital)', category: 'Travel', phaseId: 'phase-0', example: '我下个月去北京出差。', exampleEn: 'I am going to Beijing for a business trip next month.', mastery: 0, nextReview: null },
  { id: 'v10', hanzi: '再见', pinyin: 'zàijiàn', tones: '4+4', meaning: 'Goodbye (again + see)', category: 'Everyday', phaseId: 'phase-0', example: '明天见，再见！', exampleEn: 'See you tomorrow, goodbye!', mastery: 0, nextReview: null },

  // Phase 1-2 Travel & Everyday
  { id: 'v11', hanzi: '买单', pinyin: 'mǎidān', tones: '3+1', meaning: 'Pay the bill / Check please', category: 'Travel', phaseId: 'phase-1', example: '服务员，买单！', exampleEn: 'Server, check please!', mastery: 0, nextReview: null },
  { id: 'v12', hanzi: '地铁', pinyin: 'dìtiě', tones: '4+3', meaning: 'Subway / Metro', category: 'Travel', phaseId: 'phase-1', example: '坐地铁去机场很快。', exampleEn: 'Taking the subway to the airport is fast.', mastery: 0, nextReview: null },
  { id: 'v13', hanzi: '机场', pinyin: 'jīchǎng', tones: '1+3', meaning: 'Airport', category: 'Travel', phaseId: 'phase-1', example: '师傅，我去首都机场。', exampleEn: 'Driver, I am going to Capital Airport.', mastery: 0, nextReview: null },
  { id: 'v14', hanzi: '酒店', pinyin: 'jiǔdiàn', tones: '3+4', meaning: 'Hotel', category: 'Travel', phaseId: 'phase-1', example: '我已经在网上预订了酒店。', exampleEn: 'I already booked the hotel online.', mastery: 0, nextReview: null },
  { id: 'v15', hanzi: '多少钱', pinyin: 'duōshao qián', tones: '1+0+2', meaning: 'How much does it cost?', category: 'Travel', phaseId: 'phase-1', example: '请问，这个多少钱？', exampleEn: 'Excuse me, how much is this?', mastery: 0, nextReview: null },
  { id: 'v16', hanzi: '不好意思', pinyin: 'bù hǎoyìsi', tones: '4+3+4+0', meaning: 'Excuse me / Sorry', category: 'Everyday', phaseId: 'phase-1', example: '不好意思，能说慢一点吗？', exampleEn: 'Sorry, could you speak a bit slower?', mastery: 0, nextReview: null },
  { id: 'v17', hanzi: '微信', pinyin: 'Wēixìn', tones: '1+4', meaning: 'WeChat', category: 'Everyday', phaseId: 'phase-1', example: '我们可以加个微信吗？', exampleEn: 'Can we add each other on WeChat?', mastery: 0, nextReview: null },
  { id: 'v18', hanzi: '地址', pinyin: 'dìzhǐ', tones: '4+3', meaning: 'Address', category: 'Travel', phaseId: 'phase-1', example: '请把公司地址发给我。', exampleEn: 'Please send me the company address.', mastery: 0, nextReview: null },
  { id: 'v19', hanzi: '没关系', pinyin: 'méi guānxi', tones: '2+1+0', meaning: "It's okay / No problem", category: 'Everyday', phaseId: 'phase-1', example: '没关系，我们明天再聊。', exampleEn: "No problem, let's talk tomorrow.", mastery: 0, nextReview: null },
  { id: 'v20', hanzi: '出差', pinyin: 'chūchāi', tones: '1+1', meaning: 'Go on a business trip', category: 'Travel', phaseId: 'phase-2', example: '我下周要去上海出差三天。', exampleEn: 'I am going to Shanghai for a 3-day business trip next week.', mastery: 0, nextReview: null },

  // Phase 2-3 Workplace & Tech
  { id: 'v21', hanzi: '会议', pinyin: 'huìyì', tones: '4+4', meaning: 'Meeting / Conference', category: 'Work', phaseId: 'phase-2', example: '下午两点有一个产品会议。', exampleEn: 'There is a product meeting at 2 PM.', mastery: 0, nextReview: null },
  { id: 'v22', hanzi: '项目', pinyin: 'xiàngmù', tones: '4+4', meaning: 'Project', category: 'Work', phaseId: 'phase-2', example: '这个项目进展很顺利。', exampleEn: 'This project is progressing smoothly.', mastery: 0, nextReview: null },
  { id: 'v23', hanzi: '同事', pinyin: 'tóngshì', tones: '2+4', meaning: 'Colleague / Coworker', category: 'Work', phaseId: 'phase-2', example: '我的同事都非常专业。', exampleEn: 'My colleagues are all very professional.', mastery: 0, nextReview: null },
  { id: 'v24', hanzi: '收到', pinyin: 'shōudào', tones: '1+4', meaning: 'Received / Got it (work chat)', category: 'Work', phaseId: 'phase-2', example: '收到，我马上处理！', exampleEn: 'Got it, I will handle it right away!', mastery: 0, nextReview: null },
  { id: 'v25', hanzi: '辛苦了', pinyin: 'xīnkǔ le', tones: '1+3+0', meaning: 'Thanks for your hard work!', category: 'Work', phaseId: 'phase-2', example: '大家今天辛苦了，早点休息！', exampleEn: 'Thanks for everyone’s hard work today, get some rest!', mastery: 0, nextReview: null },
  { id: 'v26', hanzi: '需求', pinyin: 'xūqiú', tones: '1+2', meaning: 'Requirement / Product spec / Demand', category: 'Business/Tech', phaseId: 'phase-3', example: '我们先确认一下客户的核心需求。', exampleEn: 'Let us first confirm the client’s core requirements.', mastery: 0, nextReview: null },
  { id: 'v27', hanzi: '上线', pinyin: 'shàngxiàn', tones: '4+4', meaning: 'Launch / Go live / Ship', category: 'Business/Tech', phaseId: 'phase-3', example: '新功能计划下周五上线。', exampleEn: 'The new feature is scheduled to launch next Friday.', mastery: 0, nextReview: null },
  { id: 'v28', hanzi: '人工智能', pinyin: 'réngōng zhìnéng', tones: '2+1+4+2', meaning: 'Artificial Intelligence (AI)', category: 'Business/Tech', phaseId: 'phase-3', example: '人工智能正在改变很多行业。', exampleEn: 'AI is transforming many industries.', mastery: 0, nextReview: null },
  { id: 'v29', hanzi: '进度', pinyin: 'jìndù', tones: '4+4', meaning: 'Progress / Timeline status', category: 'Work', phaseId: 'phase-3', example: '跟大家同步一下项目进度。', exampleEn: 'Syncing the project progress with everyone.', mastery: 0, nextReview: null },
  { id: 'v30', hanzi: '方案', pinyin: 'fāng’àn', tones: '1+4', meaning: 'Plan / Solution / Proposal', category: 'Business/Tech', phaseId: 'phase-3', example: '这个技术方案非常清晰。', exampleEn: 'This technical proposal is very clear.', mastery: 0, nextReview: null },

  // Phase 4-6 Business, Chengyu & Executive Mastery
  { id: 'v31', hanzi: '事半功倍', pinyin: 'shìbàn-gōngbèi', tones: '4+4+1+4', meaning: 'Half the effort, double the result', category: 'Business/Tech', phaseId: 'phase-4', example: '用对工具可以让团队事半功倍。', exampleEn: 'Using the right tools gives the team twice the result with half the effort.', mastery: 0, nextReview: null },
  { id: 'v32', hanzi: '一目了然', pinyin: 'yímù-liǎorán', tones: '2+4+3+2', meaning: 'Clear at a glance', category: 'Business/Tech', phaseId: 'phase-4', example: '这个数据看板让进度一目了然。', exampleEn: 'This dashboard makes progress clear at a glance.', mastery: 0, nextReview: null },
  { id: 'v33', hanzi: '精益求精', pinyin: 'jīngyì-qiújīng', tones: '1+4+2+1', meaning: 'Constantly strive for perfection', category: 'Business/Tech', phaseId: 'phase-4', example: '我们在产品细节上一直精益求精。', exampleEn: 'We constantly refine every product detail.', mastery: 0, nextReview: null },
  { id: 'v34', hanzi: '循序渐进', pinyin: 'xúnxù-jiànjìn', tones: '2+4+4+4', meaning: 'Progress step by step systematically', category: 'Everyday', phaseId: 'phase-4', example: '学中文要循序渐进，每天坚持三十分钟。', exampleEn: 'Learning Chinese requires steady step-by-step progress, 30 minutes a day.', mastery: 0, nextReview: null },
  { id: 'v35', hanzi: '鉴于', pinyin: 'jiànyú', tones: '4+2', meaning: 'Given / In view of (formal)', category: 'Business/Tech', phaseId: 'phase-5', example: '鉴于市场高速增长，我们决定加大投入。', exampleEn: 'Given rapid market growth, we decided to increase investment.', mastery: 0, nextReview: null },
  { id: 'v36', hanzi: '落实', pinyin: 'luòshí', tones: '4+2', meaning: 'Implement / Put into practice', category: 'Work', phaseId: 'phase-5', example: '安全合规方案必须先行落实。', exampleEn: 'The security compliance plan must be implemented first.', mastery: 0, nextReview: null },
  { id: 'v37', hanzi: '防患于未然', pinyin: 'fánghuàn yú wèirán', tones: '2+4+2+4+2', meaning: 'Prevent trouble before it occurs', category: 'Business/Tech', phaseId: 'phase-5', example: '提前做风险评估，做到防患于未然。', exampleEn: 'Conduct risk reviews early to prevent issues before they happen.', mastery: 0, nextReview: null },
  { id: 'v38', hanzi: '实施', pinyin: 'shíshī', tones: '2+1', meaning: 'Execute / Implement (a plan/policy)', category: 'Work', phaseId: 'phase-5', example: '新流程将于下月正式实施。', exampleEn: 'The new workflow will be officially implemented next month.', mastery: 0, nextReview: null },
  { id: 'v39', hanzi: '知行合一', pinyin: 'zhīxíng-héyī', tones: '1+2+2+1', meaning: 'Unity of knowledge and action', category: 'Business/Tech', phaseId: 'phase-6', example: '真正的高手能够做到知行合一。', exampleEn: 'True experts unite deep knowledge with disciplined action.', mastery: 0, nextReview: null },
  { id: 'v40', hanzi: '行稳致远', pinyin: 'xíngwěn-zhìyuǎn', tones: '2+3+4+3', meaning: 'Go steady and travel far', category: 'Business/Tech', phaseId: 'phase-6', example: '唯有长期积累，方能行稳致远。', exampleEn: 'Only through long-term accumulation can one go steady and far.', mastery: 0, nextReview: null },

  // Core HSK 1–2 words (curriculum v4)
  ...CORE_VOCAB_PACK,
];

export const TONE_PAIR_MATRIX: TonePairCell[][] = [
  [
    { pair: '1+1', hanzi: '咖啡', pinyin: 'kāfēi', meaning: 'coffee' },
    { pair: '1+2', hanzi: '中国', pinyin: 'Zhōngguó', meaning: 'China' },
    { pair: '1+3', hanzi: '机场', pinyin: 'jīchǎng', meaning: 'airport' },
    { pair: '1+4', hanzi: '工作', pinyin: 'gōngzuò', meaning: 'work' },
    { pair: '1+0', hanzi: '妈妈', pinyin: 'māma', meaning: 'mom' },
  ],
  [
    { pair: '2+1', hanzi: '明天', pinyin: 'míngtiān', meaning: 'tomorrow' },
    { pair: '2+2', hanzi: '学习', pinyin: 'xuéxí', meaning: 'study' },
    { pair: '2+3', hanzi: '牛奶', pinyin: 'niúnǎi', meaning: 'milk' },
    { pair: '2+4', hanzi: '同事', pinyin: 'tóngshì', meaning: 'colleague' },
    { pair: '2+0', hanzi: '什么', pinyin: 'shénme', meaning: 'what' },
  ],
  [
    { pair: '3+1', hanzi: '手机', pinyin: 'shǒujī', meaning: 'phone' },
    { pair: '3+2', hanzi: '旅行', pinyin: 'lǚxíng', meaning: 'travel' },
    { pair: '3+3→2+3', hanzi: '你好', pinyin: 'nǐ hǎo (ní hǎo)', meaning: 'hello (sandhi!)' },
    { pair: '3+4', hanzi: '请问', pinyin: 'qǐngwèn', meaning: 'excuse me' },
    { pair: '3+0', hanzi: '我们', pinyin: 'wǒmen', meaning: 'we / us' },
  ],
  [
    { pair: '4+1', hanzi: '菜单', pinyin: 'càidān', meaning: 'menu' },
    { pair: '4+2', hanzi: '问题', pinyin: 'wèntí', meaning: 'question / issue' },
    { pair: '4+3', hanzi: '电脑', pinyin: 'diànnǎo', meaning: 'computer' },
    { pair: '4+4', hanzi: '会议', pinyin: 'huìyì', meaning: 'meeting' },
    { pair: '4+0', hanzi: '谢谢', pinyin: 'xièxie', meaning: 'thank you' },
  ],
];

export const WEEKLY_SCHEDULES: Record<string, WeeklyScheduleStage> = {
  'stage-a': {
    id: 'stage-a',
    label: 'Phase 0 · Weeks 1–4',
    subtitle: 'Sounds, Tones & First Words · 30 min/day',
    days: [
      { day: 'Monday', blocks: ['0–10m: Pinyin Chart (j/q/x & zh/ch/sh/r)', '10–22m: 20 Tone-Pair Matrix aloud', '22–30m: Character Explorer (6 radicals)'] },
      { day: 'Tuesday', blocks: ['0–10m: Blind Ear & Tone Quiz (15 rounds)', '10–22m: Phase 0 Lesson guide & audio vocab', '22–30m: Typing Drill (first 8 words)'] },
      { day: 'Wednesday', blocks: ['0–10m: Pinyin Sound Traps (z/c/s & ü)', '10–22m: Tone-Pair Matrix slow + normal', '22–30m: Character Anatomy breakdowns'] },
      { day: 'Thursday', blocks: ['0–10m: Blind Ear Quiz (Pinyin contrasts)', '10–22m: Graded Story: 第一杯咖啡 (First Coffee)', '22–30m: Flashcards review'] },
      { day: 'Friday', blocks: ['0–10m: Tone Sandhi Handbook review (不, 一, 3+3)', '10–22m: Voice Shadowing Recorder (compare tones)', '22–30m: Add 3 personal words to Vocab Bank'] },
      { day: 'Saturday', blocks: ['0–10m: Re-drill hardest Pinyin sounds', '10–20m: Reread 第一杯咖啡 (First Coffee) without Pinyin', '20–30m: Flashcards + Typing check'] },
      { day: 'Sunday', blocks: ['0–30m: Light review of saved notes & Phase 0 checklist'] },
    ],
  },
  'stage-b': {
    id: 'stage-b',
    label: 'Phases 1–2 · Months 2–18',
    subtitle: 'Everyday Conversation & Travel · 30 min/day',
    days: [
      { day: 'Monday', blocks: ['0–8m: Vocab Flashcards (max 5 new words)', '8–20m: Grammar unit + audio examples', '20–30m: Graded Story (Pinyin ON → OFF)'] },
      { day: 'Tuesday', blocks: ['0–8m: Vocab Flashcards', '8–20m: Shadow Travel/Office story in Voice Studio', '20–30m: Character Explorer (5 new chars)'] },
      { day: 'Wednesday', blocks: ['0–8m: Vocab Flashcards', '8–20m: Active Phase Lesson + Handbook', '20–30m: Pinyin Typing Drills'] },
      { day: 'Thursday', blocks: ['0–8m: Vocab Flashcards', '8–20m: Reread story with Pinyin & English hidden', '20–30m: Write 4 original sentences in Lesson Notes'] },
      { day: 'Friday', blocks: ['0–8m: Vocab Flashcards', '8–20m: Travel/Work scenario roleplay in Voice Recorder', '20–30m: Pass Story Comprehension Quiz'] },
      { day: 'Saturday', blocks: ['0–15m: Review all week’s Vocab & Ear Trainer', '15–30m: Record a 2-min solo Mandarin summary & self-review'] },
      { day: 'Sunday', blocks: ['0–10m: Flashcards review only (0 new)', '10–30m: Organize personal notes & files in Study Vault'] },
    ],
  },
  'stage-c': {
    id: 'stage-c',
    label: 'Phase 3 · Year 2–3.5',
    subtitle: 'Workplace & Tech Bridge · 30 min/day',
    days: [
      { day: 'Monday', blocks: ['0–7m: Work/Tech Flashcards', '7–20m: Workplace Chat Story (Pre-Launch Sync)', '20–30m: Workplace Phrasebook & Typing Drills'] },
      { day: 'Tuesday', blocks: ['0–7m: Flashcards', '7–20m: Grammar Handbook (就 vs 才 & Polite Cushioning)', '20–30m: Voice Shadowing (workplace lines)'] },
      { day: 'Wednesday', blocks: ['0–7m: Flashcards', '7–20m: Tech & AI Glossary Study + Audio', '20–30m: Draft 1 realistic work status update in Notes'] },
      { day: 'Thursday', blocks: ['0–7m: Flashcards', '7–20m: Reread Phase 3 dialogue with Pinyin hidden', '20–30m: Add 5 real vocabulary terms from your job'] },
      { day: 'Friday', blocks: ['0–7m: Flashcards', '7–20m: Record a 2-min standup update in Mandarin', '20–30m: Review & polish phrasing in Study Vault'] },
      { day: 'Saturday', blocks: ['0–30m: Deep Practice — combine Travel + Workplace scenarios aloud & in writing'] },
      { day: 'Sunday', blocks: ['0–10m: Flashcards review only', '10–30m: Review Phase 3 checklist & upload custom docs to Study Vault'] },
    ],
  },
  'stage-d': {
    id: 'stage-d',
    label: 'Phases 4–6 · Year 3.5+',
    subtitle: 'Business, Tech & Executive Fluency · 30 min/day',
    days: [
      { day: 'Monday', blocks: ['0–6m: Idioms (Chengyu) & Formal Flashcards', '6–20m: Read AI Essay / Executive Memo (no Pinyin)', '20–30m: Write a 150-char Mandarin takeaway in Vault'] },
      { day: 'Tuesday', blocks: ['0–6m: Flashcards', '6–20m: Spoken → Formal Register Shift drill', '20–30m: Voice Shadowing for authoritative cadence'] },
      { day: 'Wednesday', blocks: ['0–6m: Flashcards', '6–20m: Near-Synonym Precision & Classical Particles study', '20–30m: Draft a formal memo or technical summary'] },
      { day: 'Thursday', blocks: ['0–6m: Flashcards', '6–20m: Classical Executive Rhetoric Reader', '20–30m: Record a 3-min structured presentation'] },
      { day: 'Friday', blocks: ['0–6m: Flashcards', '6–20m: Review your uploaded industry docs/PDFs in Vault', '20–30m: Mine 5 advanced phrases into Vocab Bank'] },
      { day: 'Saturday', blocks: ['0–30m: Long-form Mandarin writing + audio self-critique'] },
      { day: 'Sunday', blocks: ['0–10m: Flashcards review only', '10–30m: Review checklist & organize your Study Vault'] },
    ],
  },
};

export function createInitialState(): WorkspaceState {
  return {
    curriculumVersion: CURRICULUM_VERSION,
    profile: {
      script: 'Simplified',
      dailyGoalMin: 30,
      focus: ['Everyday & Travel', 'Business/Tech', 'Work'],
      activePhaseId: 'phase-0',
      showPinyinByDefault: true,
      theme: 'light',
    },
    phases: structuredClone(PHASES),
    lessons: structuredClone(INITIAL_LESSONS),
    materials: structuredClone(INITIAL_MATERIALS),
    vocab: structuredClone(INITIAL_VOCAB),
    studyLogs: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}
