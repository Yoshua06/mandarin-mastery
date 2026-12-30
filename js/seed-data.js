// Seed curriculum, 30-min schedules, HSK 3.0 benchmarks, materials vault, tone matrix, and starter vocab.
// Tailored for: Simplified Chinese, 30 min/day, Everyday Conversation & Travel -> Business/Tech & Work.

export const CURRICULUM_VERSION = 2;

export const PHASES = [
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
      'Lock in accurate Pinyin, the 4 tones + neutral tone, all 20 tone pairs, tone sandhi rules, and phono-semantic character logic before memorizing vocabulary.',
    timerSplits: [
      { label: 'Pinyin & Tone Pairs', minutes: 10 },
      { label: 'Core Lesson & Listening', minutes: 12 },
      { label: 'Characters & Output', minutes: 8 },
    ],
    exitChecklist: [
      { id: 'p0-c1', text: 'Score 90%+ on a blind Pinyin & tone recognition drill', done: false },
      { id: 'p0-c2', text: 'Read all 20 tone-pair combinations cleanly out loud', done: false },
      { id: 'p0-c3', text: 'Install Simplified Pinyin keyboard and type your first 10 words', done: false },
      { id: 'p0-c4', text: 'Recognize the top 50 semantic components (氵, 木, 口, 讠, 扌, etc.)', done: false },
      { id: 'p0-c5', text: 'Complete 1–2 introductory pronunciation checks with a native tutor', done: false },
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
      'Master core Mandarin sentence order, everyday greetings, numbers, food ordering, hotels, taxis, and reading connected sentences without Pinyin.',
    timerSplits: [
      { label: 'SRS Vocab Review', minutes: 8 },
      { label: 'Structured Lesson / Input', minutes: 12 },
      { label: 'Graded Reading & Shadowing', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p1-c1', text: 'Read a Mandarin Companion Breakthrough novella without Pinyin', done: false },
      { id: 'p1-c2', text: 'Hold a 5-minute basic conversation about yourself, food, and daily routine', done: false },
      { id: 'p1-c3', text: 'Navigate restaurant, coffee shop, taxi, and hotel dialogues smoothly', done: false },
      { id: 'p1-c4', text: 'Type short WeChat-style messages fluently via Pinyin IME', done: false },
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
      'Build real conversational momentum with complements (看完, 听得懂), 把 sentences, comparisons, storytelling, and 20–30 minute Mandarin-only chats.',
    timerSplits: [
      { label: 'SRS Vocab Review', minutes: 8 },
      { label: 'Listening & Grammar Input', minutes: 12 },
      { label: 'Graded Reading & Voice Memo', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p2-c1', text: 'Finish 3+ Level 1 graded novels (Mandarin Companion / Chinese Breeze)', done: false },
      { id: 'p2-c2', text: 'Understand 80%+ of a slow learner podcast like TeaTime Chinese', done: false },
      { id: 'p2-c3', text: 'Sustain a 20-minute Mandarin-only conversation on travel, hobbies, and work basics', done: false },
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
      'Break the intermediate plateau. Pivot into workplace messaging, schedules, project updates, tech discussions, sentence mining, and Chinese-only subtitles.',
    timerSplits: [
      { label: 'Sentence-Mining SRS', minutes: 7 },
      { label: 'Podcast / Drama / Work Input', minutes: 13 },
      { label: 'Output (Retell / Work Email)', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p3-c1', text: 'Follow unscripted intermediate podcasts (Dashu Mandarin) comfortably', done: false },
      { id: 'p3-c2', text: 'Write clear workplace emails and WeChat status updates in natural Simplified Mandarin', done: false },
      { id: 'p3-c3', text: 'Discuss your job, tech projects, and travel plans for 45 min with a tutor', done: false },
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
      'Step into real native media: Chinese tech blogs (36Kr, 少数派), native business podcasts (硅谷101, 故事FM), everyday Chengyu, and monolingual dictionaries.',
    timerSplits: [
      { label: 'Collocation & Chengyu SRS', minutes: 6 },
      { label: 'Native Tech/Business Media', minutes: 14 },
      { label: 'Summary / Essay / Shadowing', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p4-c1', text: 'Read 36Kr / 少数派 tech & product articles with high comprehension', done: false },
      { id: 'p4-c2', text: 'Finish 2+ full-length native Chinese books (e.g., 活着 or business non-fiction)', done: false },
      { id: 'p4-c3', text: 'Participate actively in Mandarin work syncs and explain technical trade-offs', done: false },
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
      'Master formal written register (书面语), near-synonym precision, negotiations, investigative tech/finance journalism (财新, 晚点 LatePost), and regional accents.',
    timerSplits: [
      { label: 'Synonym & Register SRS', minutes: 5 },
      { label: 'Deep Journalism / Interviews', minutes: 15 },
      { label: 'Presentations & Formal Writing', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p5-c1', text: 'Read Caixin / LatePost industry analysis without losing nuanced arguments', done: false },
      { id: 'p5-c2', text: 'Deliver a 10-minute structured presentation + Q&A in formal Mandarin', done: false },
      { id: 'p5-c3', text: 'Follow unscripted native debates/podcasts (圆桌派, 商业就是这样) at 90%+ without subs', done: false },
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
      'Command domain specialization, Classical Chinese foundations powering formal rhetoric and Chengyu, persuasive executive writing, and polished native prosody.',
    timerSplits: [
      { label: 'Idiom / Domain Precision', minutes: 5 },
      { label: 'Primary Books / Classical / Talks', minutes: 15 },
      { label: 'Rhetoric, Shadowing & Essays', minutes: 10 },
    ],
    exitChecklist: [
      { id: 'p6-c1', text: 'Read primary technical/business books, reports, and formal editorials effortlessly', done: false },
      { id: 'p6-c2', text: 'Recognize common Classical Chinese structures and literary allusions in modern speeches', done: false },
      { id: 'p6-c3', text: 'Lead complex negotiations, strategy discussions, and cross-cultural workshops smoothly', done: false },
    ],
  },
];

export const INITIAL_LESSONS = [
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
    vocabIds: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10'],
    summary: 'Master pitch contours (55, 35, 21, 51), j/q/x vs zh/ch/sh/r, and your first 10 high-value words.',
    guide: `### Today's 30-Minute Plan
- [ ] **Min 0–5**: Add a **Chinese (Simplified) — Pinyin** keyboard on your device, and install [Pleco](https://www.pleco.com/) + [HelloChinese](https://www.hellochinese.cc/).
- [ ] **Min 5–12**: Practice all 4 tones + neutral tone on \`mā / má / mǎ / mà / ma\` using the **5 Tones Audio Bar** right below. Remember: in real speech, the 3rd tone stays **low and flat (21)** 90% of the time!
- [ ] **Min 12–20**: Drill the 4 Pinyin traps on the [Yoyo Chinese Pinyin Chart](https://yoyochinese.com/chinese-learning-tools/Mandarin-Chinese-pronunciation-lesson/pinyin-chart-table): \`j / q / x\` (smile, tongue behind bottom teeth), \`zh / ch / sh / r\` (tongue curled back), \`z / c / s\` (flat behind top teeth), and \`ü\` ("ee" tongue + "oo" lips).
- [ ] **Min 20–28**: Say your first 10 words aloud 3x each using the **Lesson Vocabulary Audio Cards** below: 你好, 谢谢, 请问, 咖啡, 中国, 工作, 电脑, 手机, 北京, 再见.
- [ ] **Min 28–30**: Type \`nihao\`, \`qingwen\`, and \`xiexie, zaijian\` using your Simplified Pinyin keyboard in the Notes box below.

> **All materials for this lesson** are linked right above (including the built-in **Tone Sandhi & Pinyin Sound Traps Cheat Sheet**) — click any item to open it immediately.`,
    userNotes: '',
    materialIds: ['mat-yoyo-pinyin', 'mat-pleco', 'mat-hellochinese', 'mat-note-tones'],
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
    vocabIds: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8'],
    summary: 'Train muscle memory on 2-syllable tone combinations — the real secret to natural-sounding Mandarin.',
    guide: `### Why Tone Pairs Matter More Than Single Syllables
Most modern Mandarin words are 2 syllables long. Drilling all 20 pairs builds automatic rhythm.

### 3 Essential Tone Sandhi Rules
- **3 + 3 → 2 + 3**: \`你好 nǐ hǎo\` is spoken \`ní hǎo\`.
- **不 (bù) before a 4th tone → bú**: \`不是 bù shì\` becomes \`bú shì\` (not / isn't).
- **一 (yī)**: Before 4th tone → \`yí\` (\`一个 yí gè\`); before 1st/2nd/3rd tone → \`yì\` (\`一杯 yì bēi\`, \`一起 yì qǐ\`).

### Practice Checklist
- [ ] Click **Open Tone & Pinyin Lab** above and spend 12 minutes clicking through the **20 Tone-Pair Matrix**, repeating every pair aloud.
- [ ] Practice with [Sinosplice Tone Pair Drills](https://www.sinosplice.com/learn-chinese/tone-pair-drills) and read the built-in **Tone Sandhi Cheat Sheet** above.`,
    userNotes: '',
    materialIds: ['mat-sinosplice-tones', 'mat-note-tones'],
  },
  {
    id: 'les-p0-3',
    phaseId: 'phase-0',
    order: 3,
    title: 'How Chinese Characters Actually Work (Phono-Semantic Logic)',
    durationMin: 30,
    tags: ['Phonetics', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    summary: 'Stop treating characters as random drawings: learn the 80% phono-semantic pattern and top 50 components.',
    guide: `### The 80% Shortcut: Phono-Semantic Compounds (形声字)
Over 80% of Mandarin characters combine a **meaning radical** + a **sound hint**:
- \`妈 (mā, mom)\` = \`女\` (female) + \`马 (mǎ)\` (sound)
- \`吗 (ma, question)\` = \`口\` (mouth) + \`马 (mǎ)\` (sound)
- \`请 (qǐng, please)\` = \`讠\` (speech) + \`青 (qīng)\` (sound)
- \`清 (qīng, clear)\` = \`氵\` (water) + \`青 (qīng)\` (sound)

### Checklist
- [ ] Learn the 7 core stroke-order principles (top-to-bottom, left-to-right, outside-before-inside) and explore [Outlier Linguistics](https://www.outlier-linguistics.com/) or character breakdown inside [Pleco](https://www.pleco.com/).
- [ ] Study 15 core semantic components: \`氵\` water, \`木\` wood, \`口\` mouth, \`讠\` speech, \`扌\` hand, \`亻\` person, \`心/忄\` heart, \`日\` sun, \`火\` fire, \`钅\` metal, \`饣\` food, \`走/辶\` walk, \`女\` woman, \`目\` eye, \`门\` door.`,
    userNotes: '',
    materialIds: ['mat-outlier', 'mat-pleco'],
  },
  {
    id: 'les-p0-4',
    phaseId: 'phase-0',
    order: 4,
    title: 'Pinyin Blind Listening Test & First Native Tutor Check',
    durationMin: 30,
    tags: ['Phonetics', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    summary: 'Verify your ear and pronunciation early so tone mistakes never fossilize.',
    guide: `### Phase 0 Gatekeeper Session
- [ ] Take a 10-minute blind Pinyin & tone listening quiz on [Dong Chinese Pronunciation Trainer](https://www.dong-chinese.com/learn/sounds/pinyin) (aim for 90%+).
- [ ] Book one 30-minute trial lesson on [iTalki](https://www.italki.com/) with a Mandarin teacher. Ask specifically: *"Please test my Pinyin initials/finals and 20 tone pairs, and correct every mistake strictly."*
- [ ] Log your top 3 personal sound traps inside your Lesson Notes below so you can revisit them weekly.`,
    userNotes: '',
    materialIds: ['mat-dong-pronunciation', 'mat-italki'],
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
    vocabIds: ['v1', 'v5', 'v6', 'v9'],
    summary: 'Subject + Time + Location + Verb + Object. Say your name, nationality, and what you do for work.',
    guide: `### Golden Word Order Formula
\`Subject + Time + Location + Verb + Object\`
- **我明天在北京工作。** (\`Wǒ míngtiān zài Běijīng gōngzuò.\`) — I work in Beijing tomorrow.

### Essential Intro Patterns
- **我叫...** (\`Wǒ jiào...\`) — My name is...
- **我是工程师 / 经理。** (\`Wǒ shì gōngchéngshī / jīnglǐ.\`) — I am an engineer / manager.
- **很高兴认识你！** (\`Hěn gāoxìng rènshi nǐ!\`) — Nice to meet you!

### Practice
- [ ] Complete [HelloChinese](https://www.hellochinese.cc/) Unit 1–2 and skim A1 word order on the [Chinese Grammar Wiki](https://resources.allsetlearning.com/chinese/grammar/).
- [ ] Write and speak a 3-sentence self-introduction including your city and job title.`,
    userNotes: '',
    materialIds: ['mat-hellochinese', 'mat-grammar-wiki'],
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
    vocabIds: ['v15', 'v11', 'v21'],
    summary: 'Handle prices, WeChat Pay/Alipay totals, meeting times, days of the week, and flight dates.',
    guide: `### Logical Mandarin Time System
- Months = Number + \`月\` (\`一月\` Jan, \`十二月\` Dec).
- Days of week = \`星期\` + Number (\`星期一\` Mon ... \`星期六\` Sat, \`星期天\` Sun).
- Asking time/price: **现在几点？** (\`Xiànzài jǐ diǎn?\`), **这个多少钱？** (\`Zhège duōshao qián?\`).

### Practice
- [ ] Practice reading prices (¥15, ¥88, ¥250) and times (9:30, 14:15, 19:00) aloud.
- [ ] Drill \`两 (liǎng)\` vs \`二 (èr)\` before measure words (\`两点\` 2 o'clock, \`两杯咖啡\` 2 cups of coffee) via [Chinese Grammar Wiki](https://resources.allsetlearning.com/chinese/grammar/).`,
    userNotes: '',
    materialIds: ['mat-hellochinese', 'mat-grammar-wiki'],
  },
  {
    id: 'les-p1-3',
    phaseId: 'phase-1',
    order: 3,
    title: 'Travel Survival 1: Coffee, Restaurants & Ordering Food',
    durationMin: 30,
    tags: ['Travel', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    vocabIds: ['v4', 'v11', 'v15', 'v16', 'v17'],
    summary: 'Order drinks, customize sugar/ice, ask for recommendations, and pay the bill cleanly.',
    guide: `### High-Frequency Dining Phrases
- **我要一杯冰美式，少糖。** — I want an iced Americano, less sugar.
- **请问，有什么推荐的吗？** — Excuse me, what do you recommend?
- **不要辣 / 微辣。** — No spice / mildly spicy.
- **服务员，买单！** (\`Fúwùyuán, mǎidān!\`) — Server, check please!
- **可以用微信支付 / 支付宝吗？** — Can I use WeChat Pay / Alipay?

### Practice
- [ ] Read a Newbie dining story in [Du Chinese](https://duchinese.net/) and open the **Travel & Workplace Phrases Cheat Sheet** above.
- [ ] Roleplay ordering breakfast and dinner out loud without reading Pinyin.`,
    userNotes: '',
    materialIds: ['mat-du-chinese', 'mat-note-travel-work'],
  },
  {
    id: 'les-p1-4',
    phaseId: 'phase-1',
    order: 4,
    title: 'Travel Survival 2: Airports, Taxis (Didi), Subways & Hotels',
    durationMin: 30,
    tags: ['Travel'],
    status: 'not_started',
    completedAt: null,
    vocabIds: ['v3', 'v12', 'v13', 'v14', 'v18'],
    summary: 'Give addresses, check into hotels, ask directions, and handle transit smoothly.',
    guide: `### Essential Transit & Hotel Phrases
- **师傅，我去这个地址。** (\`Shīfu, wǒ qù zhège dìzhǐ.\`) — Driver, I'm going to this address.
- **地铁站在哪儿？** — Where is the subway station?
- **我预订了房间。** (\`Wǒ yùdìng le fángjiān.\`) — I booked a room.
- **请问 Wi-Fi 密码是多少？** — Excuse me, what is the Wi-Fi password?

### Practice
- [ ] Read 1 Newbie/Elementary travel story in [Du Chinese](https://duchinese.net/) with Pinyin toggled OFF on the second pass.
- [ ] Watch 1 beginner video on [Comprehensible Chinese](https://www.youtube.com/@ComprehensibleChinese).`,
    userNotes: '',
    materialIds: ['mat-du-chinese', 'mat-note-travel-work', 'mat-comprehensible-chinese'],
  },
  {
    id: 'les-p1-5',
    phaseId: 'phase-1',
    order: 5,
    title: 'Questions, Measure Words & Core Aspect (了, 过, 在)',
    durationMin: 30,
    tags: ['Everyday'],
    status: 'not_started',
    completedAt: null,
    summary: 'Unlock everyday fluency with question words, top 12 measure words, and talking about past/ongoing actions.',
    guide: `### Core Grammar Milestones
- Question words stay *in place* (no English word-order inversion): **你在哪儿工作？** (You at where work?)
- Top measure words: \`个\` (general), \`杯\` (cup), \`本\` (book), \`张\` (flat/ticket), \`台\` (computer/device), \`家\` (company/restaurant).
- Aspect: \`在 + V\` (ongoing), \`V + 了\` (completed/change of state), \`V + 过\` (past experience: \`我去过上海\`).`,
    userNotes: '',
    materialIds: ['mat-grammar-wiki', 'mat-hellochinese'],
  },
  {
    id: 'les-p1-6',
    phaseId: 'phase-1',
    order: 6,
    title: 'First Graded Book Milestone: Reading Without Pinyin',
    durationMin: 30,
    tags: ['Everyday', 'Travel'],
    status: 'not_started',
    completedAt: null,
    summary: 'Read your first complete 150-character Breakthrough novella and build effortless character recognition.',
    guide: `### Extensive Reading Breakthrough
- [ ] Pick a **Mandarin Companion Breakthrough Level** book (150 unique characters), e.g., *Xiao Ming, Boy Sherlock*.
- [ ] Read 1 chapter per session (10 min/day) without Pinyin. Look up a word only if it blocks understanding the scene.
- [ ] Celebrate finishing your first entire Chinese book!`,
    userNotes: '',
    materialIds: ['mat-mandarin-companion', 'mat-little-fox'],
  },

  // Phase 2
  {
    id: 'les-p2-1',
    phaseId: 'phase-2',
    order: 1,
    title: 'Resultative & Potential Complements (看完, 听得懂, 找不到)',
    durationMin: 30,
    tags: ['Everyday', 'Work'],
    status: 'not_started',
    completedAt: null,
    summary: 'Express results and abilities the way native speakers actually talk every minute.',
    guide: `### The #1 Upgrade From A1 to A2
Instead of vague verbs, Mandarin attaches result endings:
- **听懂** (listen + understand) → **听得懂** (can understand) / **听不懂** (can't understand)
- **写完** (finish writing) → **我写完报告了** (I finished writing the report)
- **找到** (find successfully) → **我找不到文件** (I can't find the file)`,
    userNotes: '',
    materialIds: ['mat-grammar-wiki', 'mat-du-chinese'],
  },
  {
    id: 'les-p2-2',
    phaseId: 'phase-2',
    order: 2,
    title: '把 Sentences, Comparisons (比) & Logical Connectors',
    durationMin: 30,
    tags: ['Everyday', 'Work'],
    status: 'not_started',
    completedAt: null,
    summary: 'Handle objects cleanly with 把 (把文件发给我) and link real arguments (因为…所以, 虽然…但是, 如果…就).',
    guide: `### Workplace & Everyday Power Patterns
- **请把文件发给我。** — Please send the file to me.
- **今天比昨天忙多了。** — Today is much busier than yesterday.
- **虽然时间很紧，但是我们可以完成。** — Although time is tight, we can finish it.
- **如果明天有空，我们一起喝咖啡吧。** — If you're free tomorrow, let's grab coffee.`,
    userNotes: '',
    materialIds: ['mat-grammar-wiki', 'mat-teatime-chinese'],
  },
  {
    id: 'les-p2-3',
    phaseId: 'phase-2',
    order: 3,
    title: 'Everyday Travel Problem-Solving & Small Talk',
    durationMin: 30,
    tags: ['Travel', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    summary: 'Handle flight delays, changing reservations, asking locals for tips, and chatting with taxi drivers.',
    guide: `### Real-World Travel Scenarios
- Practice describing a lost item, rescheduling a train/hotel, asking how long something takes (\`大概要多久？\`), and chatting naturally about where you're from and what food you like.
- [ ] Run a 20-minute Mandarin-only travel roleplay with your iTalki tutor.`,
    userNotes: '',
    materialIds: ['mat-teatime-chinese', 'mat-italki'],
  },
  {
    id: 'les-p2-4',
    phaseId: 'phase-2',
    order: 4,
    title: 'Elementary Work Small Talk: Teams, Schedules & Daily Standup',
    durationMin: 30,
    tags: ['Work', 'Business/Tech'],
    status: 'not_started',
    completedAt: null,
    vocabIds: ['v6', 'v20', 'v21', 'v22', 'v23'],
    summary: 'Talk simply about meetings, colleagues, deadlines, working from home, and daily tasks.',
    guide: `### Starter Office Vocabulary
- **开会** (have a meeting), **同事** (colleague), **老板** (boss), **项目** (project), **加班** (work overtime), **远程办公** (work remotely).
- **今天上午十点我们有一个会。** — We have a meeting at 10 AM today.
- **这个项目下周开始。** — This project starts next week.`,
    userNotes: '',
    materialIds: ['mat-note-travel-work', 'mat-du-chinese'],
  },
  {
    id: 'les-p2-5',
    phaseId: 'phase-2',
    order: 5,
    title: 'Level 1 Graded Novels & First 20-Minute Unscripted Chat',
    durationMin: 30,
    tags: ['Everyday'],
    status: 'not_started',
    completedAt: null,
    summary: 'Read 300-character novels smoothly and hold your first sustained 20-minute Mandarin-only conversation.',
    guide: `### Phase 2 Capstone
- [ ] Finish 3 Level-1 graded novels (*Mandarin Companion* or *Chinese Breeze*).
- [ ] Listen to 5 full episodes of *TeaTime Chinese* while walking (zero-extra-time passive listening).
- [ ] Hold a 20-minute Mandarin-only call with your tutor without falling back to English.`,
    userNotes: '',
    materialIds: ['mat-mandarin-companion', 'mat-teatime-chinese', 'mat-italki'],
  },

  // Phase 3
  {
    id: 'les-p3-1',
    phaseId: 'phase-3',
    order: 1,
    title: 'Workplace WeChat, Feishu & Email Etiquette',
    durationMin: 30,
    tags: ['Work', 'Business/Tech'],
    status: 'not_started',
    completedAt: null,
    vocabIds: ['v17', 'v24', 'v25', 'v29'],
    summary: 'Write polite, natural Chinese workplace messages: 辛苦了, 麻烦您, 收到, 确认一下, 同步进度.',
    guide: `### Essential Chinese Workplace Phrases
- **收到，谢谢！** — Received, thanks! (The #1 WeChat/Feishu acknowledgment)
- **辛苦了！** — Thanks for your hard work!
- **麻烦您看一下这个文档。** — Could I trouble you to take a look at this document?
- **跟大家同步一下最新进度。** — Syncing the latest progress with everyone.
- **方便的话，我们下午三点对齐一下。** — If convenient, let's align at 3 PM.`,
    userNotes: '',
    materialIds: ['mat-new-silk-road', 'mat-note-travel-work'],
  },
  {
    id: 'les-p3-2',
    phaseId: 'phase-3',
    order: 2,
    title: 'Core Tech & Product Vocabulary (需求, 上线, 接口, 数据, AI)',
    durationMin: 30,
    tags: ['Business/Tech', 'Work'],
    status: 'not_started',
    completedAt: null,
    vocabIds: ['v7', 'v8', 'v26', 'v27', 'v28', 'v30'],
    summary: 'Build your practical tech glossary for product, software engineering, startups, and digital operations.',
    guide: `### High-Frequency Chinese Tech Terms
- **需求 (xūqiú)** — requirements / feature spec
- **上线 (shàngxiàn)** — launch / ship to production
- **测试 (cèshì)** — QA / testing
- **优化 (yōuhuà)** — optimize
- **用户体验 (yònghù tǐyàn)** — UX / user experience
- **人工智能 / 大模型** — AI / Large Language Model
- **痛点 (tòngdiǎn)** — pain point · **落地 (luòdì)** — execute / ship in the real world`,
    userNotes: '',
    materialIds: ['mat-chairmans-bao', 'mat-sspai'],
  },
  {
    id: 'les-p3-3',
    phaseId: 'phase-3',
    order: 3,
    title: 'Passive Voice (被), Nuanced Adverbs (就/才, 又/再) & Written Style Intro',
    durationMin: 30,
    tags: ['Everyday', 'Work'],
    status: 'not_started',
    completedAt: null,
    summary: 'Distinguish spoken vs. semi-formal expressions and stop confusing 就 vs 才.',
    guide: `### Key B1 Precision Upgrades
- **就 (earlier/faster than expected)** vs **才 (later/slower than expected)**: \`他八点就到了\` vs \`他十点才到\`.
- **Spoken → Written bridge**: \`用 → 使用\`, \`因为 → 由于\`, \`如果 → 若/如果\`, \`给 → 为\`.`,
    userNotes: '',
    materialIds: ['mat-grammar-wiki', 'mat-dashu'],
  },
  {
    id: 'les-p3-4',
    phaseId: 'phase-3',
    order: 4,
    title: 'Sentence Mining & Switching to Chinese-Only Subtitles',
    durationMin: 30,
    tags: ['Everyday', 'Business/Tech'],
    status: 'not_started',
    completedAt: null,
    summary: 'Set up Language Reactor/Yomitan to mine real i+1 sentences from modern C-dramas and Dashu Mandarin.',
    guide: `### Breaking the Intermediate Plateau
- [ ] Watch 15 min of a modern urban/workplace drama (*Reset 开端* or *Ideal City 理想之城*) with **Chinese-only subtitles**.
- [ ] Mine 3–5 useful sentences where only ONE word is new, and add them to your Vocab & Tone Lab (or Anki).
- [ ] Listen to 2 episodes of *Dashu Mandarin* weekly.`,
    userNotes: '',
    materialIds: ['mat-dashu', 'mat-language-reactor'],
  },

  // Phase 4
  {
    id: 'les-p4-1',
    phaseId: 'phase-4',
    order: 1,
    title: 'Reading Real Tech & Productivity Articles (少数派 & 36Kr)',
    durationMin: 30,
    tags: ['Business/Tech', 'Work'],
    status: 'not_started',
    completedAt: null,
    summary: 'Transition from graded news to real Chinese tech/startup journalism using hover-dictionary reading.',
    guide: `### Native Tech Reading Workflow
- Start with **少数派 (sspai.com)** — clean, approachable articles on apps, workflows, and devices.
- Graduate to **36Kr (36氪)** and **极客公园** for AI, startups, and China tech industry news.
- Use **Yomitan** in desktop Chrome or **Pleco Document Reader** on mobile to read quickly without breaking flow.`,
    userNotes: '',
    materialIds: ['mat-sspai', 'mat-36kr'],
  },
  {
    id: 'les-p4-2',
    phaseId: 'phase-4',
    order: 2,
    title: 'Native Tech & Storytelling Podcasts (硅谷101 & 故事FM)',
    durationMin: 30,
    tags: ['Business/Tech', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    summary: 'Train native-speed listening across tech analysis and diverse regional accents.',
    guide: `### Native Podcast Immersion
- **硅谷101 (Silicon Valley 101)**: Crisp Mandarin deep dives into global & Chinese tech, AI, and startups.
- **故事FM (Story FM)**: Real-life 25-minute interviews across China — unmatched training for natural speed and regional accents.
- **Action**: Pick one 5-minute segment, summarize the core argument out loud in Mandarin, and note 5 new expressions.`,
    userNotes: '',
    materialIds: ['mat-sv101', 'mat-storyfm'],
  },
  {
    id: 'les-p4-3',
    phaseId: 'phase-4',
    order: 3,
    title: 'Top 100 Everyday & Business Chengyu (成语) + Monolingual Dictionary',
    durationMin: 30,
    tags: ['Business/Tech', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    summary: 'Use high-impact 4-character idioms naturally in meetings and switch Pleco to Chinese-to-Chinese lookups.',
    guide: `### High-ROI Business & Everyday Chengyu
- **一目了然** (clear at a glance) · **事半功倍** (half the effort, double the result)
- **循序渐进** (step by step) · **精益求精** (constantly strive for perfection)
- **顺其自然** (let nature take its course) · **莫名其妙** (baffling/inexplicable)
- **Action**: Enable a monolingual dictionary (*Guifan* in Pleco) and check the Chinese definition first.`,
    userNotes: '',
    materialIds: ['mat-pleco', 'mat-36kr'],
  },
  {
    id: 'les-p4-4',
    phaseId: 'phase-4',
    order: 4,
    title: 'Running Work Meetings, Trade-offs & Cross-Cultural Dining',
    durationMin: 30,
    tags: ['Work', 'Business/Tech', 'Travel'],
    status: 'not_started',
    completedAt: null,
    summary: 'Handle agendas, polite disagreement, follow-ups, and business dinners (敬酒, 客气话) with confidence.',
    guide: `### High-Context Workplace Communication
- Polite disagreement: **我理解您的考虑，不过从长期来看...** (I understand your concern, however in the long term...)
- Proposing next steps: **那我们先把第一步定下来，周五前同步结果。**
- Practice mock meetings and business dinner etiquette with a corporate-background iTalki teacher.`,
    userNotes: '',
    materialIds: ['mat-new-silk-road', 'mat-italki'],
  },

  // Phase 5
  {
    id: 'les-p5-1',
    phaseId: 'phase-5',
    order: 1,
    title: 'Formal Written Chinese (书面语) & Near-Synonym Precision',
    durationMin: 30,
    tags: ['Business/Tech', 'Work'],
    status: 'not_started',
    completedAt: null,
    summary: 'Eliminate "translationese" by mastering subtle synonyms (实施 vs 实行, 反映 vs 反应) and formal connectors.',
    guide: `### C1 Precision Drills
- Practice **Register Shifting**: take a casual spoken project update and rewrite it as an executive summary memo.
- Study 3 near-synonym pairs per week from *Using Chinese Synonyms* and build example sentences from your actual field.`,
    userNotes: '',
    materialIds: ['mat-caixin', 'mat-latepost'],
  },
  {
    id: 'les-p5-2',
    phaseId: 'phase-5',
    order: 2,
    title: 'Deep China Business & Tech Journalism (晚点 LatePost & 财新)',
    durationMin: 30,
    tags: ['Business/Tech'],
    status: 'not_started',
    completedAt: null,
    summary: 'Dissect long-form founder profiles, market strategy analyses, and macroeconomic reporting.',
    guide: `### Deep Reading Practice
- Read 1 feature article per week from **晚点 LatePost** or **财新 (Caixin)**.
- Extract executive phrasing, industry frameworks, and concise 4-character summaries used by Chinese founders and analysts.`,
    userNotes: '',
    materialIds: ['mat-latepost', 'mat-caixin'],
  },
  {
    id: 'les-p5-3',
    phaseId: 'phase-5',
    order: 3,
    title: 'Unscripted Group Discussions, Presentations & Negotiations',
    durationMin: 30,
    tags: ['Business/Tech', 'Work'],
    status: 'not_started',
    completedAt: null,
    summary: 'Follow fast overlapping debates (圆桌派, 商业就是这样) and deliver polished 10-minute Mandarin talks.',
    guide: `### Output Mastery
- Watch/listen to **圆桌派 (Roundtable)** and **商业就是这样** without subtitles.
- Prepare one 10-minute presentation per month on a topic from your work, deliver it to an advanced tutor, and refine transitions and tone.`,
    userNotes: '',
    materialIds: ['mat-roundtable', 'mat-italki'],
  },

  // Phase 6
  {
    id: 'les-p6-1',
    phaseId: 'phase-6',
    order: 1,
    title: 'Classical Chinese Foundations (文言文) for Modern Eloquence',
    durationMin: 30,
    tags: ['Business/Tech', 'Everyday'],
    status: 'not_started',
    completedAt: null,
    summary: 'Unlock the classical grammar (之, 乎, 者, 也, 以, 其, 乃) embedded inside high-level speeches, headlines, and idioms.',
    guide: `### Why Experts Study 文言文
High-level Mandarin rhetoric, executive speeches, legal/policy prose, and literary essays draw directly on Classical Chinese syntax and historical allusions.
- Work through short annotated passages from *A New Practical Primer of Literary Chinese* or *古文观止*.`,
    userNotes: '',
    materialIds: ['mat-classical-primer', 'mat-zdic'],
  },
  {
    id: 'les-p6-2',
    phaseId: 'phase-6',
    order: 2,
    title: 'Domain Specialization, Executive Writing & Prosody Polish',
    durationMin: 30,
    tags: ['Business/Tech', 'Work'],
    status: 'not_started',
    completedAt: null,
    summary: 'Shadow eloquent keynote speakers (一席, 十三邀), read primary industry books, and write publication-grade Mandarin.',
    guide: `### Reaching C2 / HSK 7–9
- Read full-length Chinese specialist books in your industry on **微信读书 (WeRead)**.
- Shadow 2-minute clips of eloquent speakers (**一席**, **张小珺｜商业访谈录**) focusing on sentence-level stress, pausing, and warmth.
- Write long-form analyses reviewed by a native editor and cross-train passive Traditional script reading.`,
    userNotes: '',
    materialIds: ['mat-yixi', 'mat-zdic'],
  },
];

export const INITIAL_MATERIALS = [
  // Core Tools & Phonetics
  {
    id: 'mat-pleco',
    title: 'Pleco Dictionary (iOS / Android)',
    phaseId: 'phase-0',
    type: 'App / Tool',
    tags: ['Phonetics', 'Everyday', 'Travel', 'Work'],
    url: 'https://www.pleco.com/',
    favorite: true,
    notes: 'Essential #1 Mandarin dictionary. Later add Outlier Character Dictionary, Document Reader, and Guifan monolingual dictionary.',
    content: '',
    fileId: null,
    fileName: null,
    fileSize: null,
    fileMime: null,
    createdAt: '2026-12-30T00:00:00.000Z',
  },
  {
    id: 'mat-yoyo-pinyin',
    title: 'Yoyo Chinese Interactive Pinyin Chart',
    phaseId: 'phase-0',
    type: 'Link / Web',
    tags: ['Phonetics'],
    url: 'https://yoyochinese.com/chinese-learning-tools/Mandarin-Chinese-pronunciation-lesson/pinyin-chart-table',
    favorite: true,
    notes: 'Click any Pinyin syllable for audio + video mouth-position guides. Best free resource for Day 1–14.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:01:00.000Z',
  },
  {
    id: 'mat-sinosplice-tones',
    title: 'Sinosplice Tone Pair Drills',
    phaseId: 'phase-0',
    type: 'Podcast / Audio',
    tags: ['Phonetics'],
    url: 'https://www.sinosplice.com/learn-chinese/tone-pair-drills',
    favorite: true,
    notes: 'Free audio sets covering all 20 Mandarin tone pairs. Drill 10 minutes daily during Weeks 1–3.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:02:00.000Z',
  },
  {
    id: 'mat-dong-pronunciation',
    title: 'Dong Chinese Pronunciation Trainer',
    phaseId: 'phase-0',
    type: 'Link / Web',
    tags: ['Phonetics'],
    url: 'https://www.dong-chinese.com/learn/sounds/pinyin',
    favorite: false,
    notes: 'Interactive blind listening quizzes to verify you can hear tricky Pinyin and tone contrasts accurately.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:03:00.000Z',
  },
  {
    id: 'mat-outlier',
    title: 'Outlier Linguistics Character Masterclass',
    phaseId: 'phase-0',
    type: 'Book / Reader',
    tags: ['Phonetics', 'Everyday'],
    url: 'https://www.outlier-linguistics.com/',
    favorite: false,
    notes: 'Accurate etymology and phono-semantic component logic. Also available as a Pleco dictionary add-on.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:04:00.000Z',
  },
  {
    id: 'mat-note-tones',
    title: 'Cheat Sheet: Tone Sandhi & Pinyin Sound Traps',
    phaseId: 'phase-0',
    type: 'Note / Markdown',
    tags: ['Phonetics'],
    url: '',
    favorite: true,
    notes: 'Built-in quick reference card for Phase 0 pronunciation mastery.',
    content: `# Tone Sandhi & Pinyin Sound Traps

## 1. The 3 Essential Tone Sandhi Rules
- **3rd + 3rd → 2nd + 3rd**: \`你好 nǐ hǎo\` → spoken \`ní hǎo\`; \`很好 hěn hǎo\` → \`hén hǎo\`.
- **Half 3rd Tone (90% of speech)**: Before tones 1, 2, 4, or neutral, the 3rd tone stays **low and flat (21)** without dipping back up.
- **不 (bù)**: Turns into **2nd tone (\`bú\`)** before a 4th tone: \`不是 bú shì\`, \`不对 bú duì\`, \`不要 bú yào\`.
- **一 (yī)**:
  - Alone / counting / dates: \`yī\`
  - Before 4th tone: \`yí\` (\`一个 yí gè\`, \`一下 yí xià\`)
  - Before 1st / 2nd / 3rd tone: \`yì\` (\`一杯 yì bēi\`, \`一起 yì qǐ\`)

## 2. The 4 Pinyin Traps
- **\`j / q / x\`**: Smile slightly, tongue tip tucked behind **bottom** teeth.
- **\`zh / ch / sh / r\`**: Curl tongue tip gently **up & back** (retroflex).
- **\`z / c / s\`**: Tongue flat right behind **top** teeth (\`z\` = ds in cads, \`c\` = ts in cats).
- **\`ü\`**: Say "ee" with tongue while tightly rounding lips to "oo". After \`j / q / x / y\`, the dots drop (\`去 qù\`, \`雨 yǔ\`), but the sound stays \`ü\`!`,
    fileId: null,
    createdAt: '2026-12-30T00:05:00.000Z',
  },
  {
    id: 'mat-note-travel-work',
    title: 'Cheat Sheet: Essential China Travel & Workplace Phrases',
    phaseId: 'phase-1',
    type: 'Note / Markdown',
    tags: ['Travel', 'Work', 'Business/Tech'],
    url: '',
    favorite: true,
    notes: 'High-ROI real-world phrases for China travel, dining, WeChat/Feishu, and office syncs.',
    content: `# Travel & Workplace Quick Phrases (Simplified)

## Travel & Dining Survival
- **请问，洗手间在哪儿？** (\`Qǐngwèn, xǐshǒujiān zài nǎr?\`) — Excuse me, where is the restroom?
- **师傅，麻烦去这个地址。** (\`Shīfu, máfan qù zhège dìzhǐ.\`) — Driver, please go to this address.
- **我要一杯冰美式，少冰不加糖。** — I'd like an iced Americano, less ice, no sugar.
- **服务员，买单！可以用微信支付吗？** — Check please! Can I pay with WeChat Pay?
- **不好意思，能说慢一点吗？** — Sorry, could you speak a little slower?

## Modern Workplace (WeChat / Feishu / Meetings)
- **收到，谢谢！** (\`Shōudào, xièxie!\`) — Got it, thanks!
- **辛苦了！** (\`Xīnkǔ le!\`) — Thanks for your hard work!
- **方便的话，我们下午三点开个短会。** — If convenient, let's have a quick meeting at 3 PM.
- **跟大家同步一下最新进度。** — Sharing the latest progress update with everyone.
- **麻烦您确认一下这个方案。** — Could you please confirm this proposal?`,
    fileId: null,
    createdAt: '2026-12-30T00:06:00.000Z',
  },

  // Phase 1-2
  {
    id: 'mat-hellochinese',
    title: 'HelloChinese (Main Beginner Course App)',
    phaseId: 'phase-1',
    type: 'App / Tool',
    tags: ['Everyday', 'Travel'],
    url: 'https://www.hellochinese.cc/',
    favorite: true,
    notes: 'Best structured beginner app for a 30-min/day schedule. Use from Phase 0 through Phase 2.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:07:00.000Z',
  },
  {
    id: 'mat-du-chinese',
    title: 'Du Chinese (Graded Reading + Native Audio)',
    phaseId: 'phase-1',
    type: 'Book / Reader',
    tags: ['Everyday', 'Travel'],
    url: 'https://duchinese.net/',
    favorite: true,
    notes: 'Bite-sized 5-minute stories from Newbie to Master. Toggle Pinyin OFF on the second pass.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:08:00.000Z',
  },
  {
    id: 'mat-grammar-wiki',
    title: 'AllSet Learning Chinese Grammar Wiki',
    phaseId: 'phase-1',
    type: 'Link / Web',
    tags: ['Everyday', 'Work'],
    url: 'https://resources.allsetlearning.com/chinese/grammar/',
    favorite: true,
    notes: 'Gold-standard free searchable grammar reference from A1 to C1.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:09:00.000Z',
  },
  {
    id: 'mat-comprehensible-chinese',
    title: 'Comprehensible Chinese (YouTube)',
    phaseId: 'phase-1',
    type: 'Video',
    tags: ['Everyday', 'Travel'],
    url: 'https://www.youtube.com/@ComprehensibleChinese',
    favorite: false,
    notes: 'Illustrated slow Mandarin stories with zero English needed. Perfect for early listening.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:10:00.000Z',
  },
  {
    id: 'mat-little-fox',
    title: 'Little Fox Chinese (Graded Animated Stories)',
    phaseId: 'phase-1',
    type: 'Video',
    tags: ['Everyday'],
    url: 'https://chinese.littlefox.com/',
    favorite: false,
    notes: 'Free graded animated series with printable transcripts and clear voice acting.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:11:00.000Z',
  },
  {
    id: 'mat-mandarin-companion',
    title: 'Mandarin Companion Graded Readers',
    phaseId: 'phase-1',
    type: 'Book / Reader',
    tags: ['Everyday'],
    url: 'https://mandarincompanion.com/',
    favorite: true,
    notes: 'Breakthrough (150 chars), Level 1 (300 chars), and Level 2 (450 chars) novels for effortless reading volume.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:12:00.000Z',
  },
  {
    id: 'mat-italki',
    title: 'iTalki (1-on-1 Native Tutors)',
    phaseId: 'phase-1',
    type: 'App / Tool',
    tags: ['Everyday', 'Travel', 'Work', 'Business/Tech'],
    url: 'https://www.italki.com/',
    favorite: true,
    notes: 'One 30-min session/week: pronunciation checks in Month 1, travel/daily chats in Phase 1–2, corporate/tech teachers in Phase 3+.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:13:00.000Z',
  },
  {
    id: 'mat-teatime-chinese',
    title: 'TeaTime Chinese Podcast',
    phaseId: 'phase-2',
    type: 'Podcast / Audio',
    tags: ['Everyday', 'Travel'],
    url: 'https://teatimechinese.com/',
    favorite: false,
    notes: 'Clear, engaging lower-intermediate episodes on everyday life and culture. Ideal for commute audio.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:14:00.000Z',
  },

  // Phase 3-4 (Workplace & Tech Bridge)
  {
    id: 'mat-dashu',
    title: 'Dashu Mandarin (大叔中文)',
    phaseId: 'phase-3',
    type: 'Podcast / Audio',
    tags: ['Everyday', 'Work'],
    url: 'https://www.youtube.com/@dashumandarin',
    favorite: true,
    notes: 'Natural, funny unscripted native conversations for intermediate learners with transcripts.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:15:00.000Z',
  },
  {
    id: 'mat-chairmans-bao',
    title: "The Chairman's Bao (Graded Business & Tech News)",
    phaseId: 'phase-3',
    type: 'Book / Reader',
    tags: ['Business/Tech', 'Work'],
    url: 'https://www.thechairmansbao.com/',
    favorite: false,
    notes: 'Filter by Business and Technology news graded to HSK 3–6 with audio.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:16:00.000Z',
  },
  {
    id: 'mat-new-silk-road',
    title: 'New Silk Road Business Chinese (新丝路商务汉语)',
    phaseId: 'phase-3',
    type: 'Book / Reader',
    tags: ['Business/Tech', 'Work'],
    url: 'https://www.blcup.com/',
    favorite: false,
    notes: 'Structured workplace textbook covering meetings, business trips, emails, and negotiations.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:17:00.000Z',
  },
  {
    id: 'mat-language-reactor',
    title: 'Language Reactor + Yomitan Browser Immersion',
    phaseId: 'phase-3',
    type: 'App / Tool',
    tags: ['Everyday', 'Business/Tech'],
    url: 'https://www.languagereactor.com/',
    favorite: false,
    notes: 'Chinese-only interactive subtitles for YouTube/Netflix + hover definitions for reading Chinese tech websites.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:18:00.000Z',
  },
  {
    id: 'mat-sspai',
    title: '少数派 (sspai.com — Tech & Productivity)',
    phaseId: 'phase-4',
    type: 'Link / Web',
    tags: ['Business/Tech', 'Work'],
    url: 'https://sspai.com/',
    favorite: true,
    notes: 'Clean, accessible native Chinese articles on software, hardware, productivity, and workflows.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:19:00.000Z',
  },
  {
    id: 'mat-36kr',
    title: '36Kr (36氪 — China Startups, AI & Tech)',
    phaseId: 'phase-4',
    type: 'Link / Web',
    tags: ['Business/Tech', 'Work'],
    url: 'https://36kr.com/',
    favorite: true,
    notes: 'Premier Chinese startup, AI, SaaS, and tech business news portal.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:20:00.000Z',
  },
  {
    id: 'mat-sv101',
    title: '硅谷101 (Silicon Valley 101 Podcast)',
    phaseId: 'phase-4',
    type: 'Podcast / Audio',
    tags: ['Business/Tech'],
    url: 'https://sv101.fireside.fm/',
    favorite: true,
    notes: 'High-signal Mandarin tech, AI, and venture business podcast with crystal-clear articulation.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:21:00.000Z',
  },
  {
    id: 'mat-storyfm',
    title: '故事FM (Story FM Documentary Podcast)',
    phaseId: 'phase-4',
    type: 'Podcast / Audio',
    tags: ['Everyday'],
    url: 'https://storyfm.cn/',
    favorite: false,
    notes: 'First-person real-life stories across China — the best training for real speed and diverse accents.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:22:00.000Z',
  },

  // Phase 5-6 (Advanced & Expert)
  {
    id: 'mat-latepost',
    title: '晚点 LatePost (Deep China Tech & Business)',
    phaseId: 'phase-5',
    type: 'Link / Web',
    tags: ['Business/Tech', 'Work'],
    url: 'https://www.latepost.com/',
    favorite: true,
    notes: 'Long-form investigative reporting on Chinese tech giants, AI, EVs, and executive strategy.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:23:00.000Z',
  },
  {
    id: 'mat-caixin',
    title: '财新 (Caixin — Finance & Macro Journalism)',
    phaseId: 'phase-5',
    type: 'Link / Web',
    tags: ['Business/Tech'],
    url: 'https://www.caixin.com/',
    favorite: false,
    notes: 'Gold-standard formal journalistic Chinese for economics, business, and policy.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:24:00.000Z',
  },
  {
    id: 'mat-roundtable',
    title: '圆桌派 (Roundtable Culture & Ideas Talk Show)',
    phaseId: 'phase-5',
    type: 'Video',
    tags: ['Everyday', 'Business/Tech'],
    url: 'https://www.youtube.com/results?search_query=%E5%9C%86%E6%A1%8C%E6%B4%BE',
    favorite: false,
    notes: 'Witty, high-level unscripted native conversation packed with idioms and nuance.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:25:00.000Z',
  },
  {
    id: 'mat-yixi',
    title: '一席 (Yixi — Chinese TED-Style Talks)',
    phaseId: 'phase-6',
    type: 'Video',
    tags: ['Business/Tech', 'Everyday'],
    url: 'https://www.yixi.tv/',
    favorite: false,
    notes: 'Eloquent 20–30 min Mandarin keynotes by scientists, architects, founders, and thinkers. Great for C2 shadowing.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:26:00.000Z',
  },
  {
    id: 'mat-classical-primer',
    title: 'A New Practical Primer of Literary Chinese (Paul Rouzer)',
    phaseId: 'phase-6',
    type: 'Book / Reader',
    tags: ['Everyday'],
    url: 'https://ctext.org/',
    favorite: false,
    notes: 'Structured bridge into 文言文 (Classical Chinese) that powers formal idioms and executive rhetoric.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:27:00.000Z',
  },
  {
    id: 'mat-zdic',
    title: '汉典 (Zdic — Comprehensive Monolingual Reference)',
    phaseId: 'phase-6',
    type: 'Link / Web',
    tags: ['Business/Tech', 'Everyday'],
    url: 'https://www.zdic.net/',
    favorite: false,
    notes: 'Deep monolingual definitions, etymology, Chengyu origins, and classical citations.',
    content: '',
    fileId: null,
    createdAt: '2026-12-30T00:28:00.000Z',
  },
];

export const INITIAL_VOCAB = [
  // Day 1 Starter 10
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

  // Travel & Everyday Essentials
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

  // Business, Tech & Work Essentials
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
];

export const TONE_PAIR_MATRIX = [
  // Row 1: 1st tone + [1,2,3,4,0]
  [
    { pair: '1+1', hanzi: '咖啡', pinyin: 'kāfēi', meaning: 'coffee' },
    { pair: '1+2', hanzi: '中国', pinyin: 'Zhōngguó', meaning: 'China' },
    { pair: '1+3', hanzi: '机场', pinyin: 'jīchǎng', meaning: 'airport' },
    { pair: '1+4', hanzi: '工作', pinyin: 'gōngzuò', meaning: 'work' },
    { pair: '1+0', hanzi: '妈妈', pinyin: 'māma', meaning: 'mom' },
  ],
  // Row 2: 2nd tone + [1,2,3,4,0]
  [
    { pair: '2+1', hanzi: '明天', pinyin: 'míngtiān', meaning: 'tomorrow' },
    { pair: '2+2', hanzi: '学习', pinyin: 'xuéxí', meaning: 'study' },
    { pair: '2+3', hanzi: '软件', pinyin: 'ruǎnjiàn*', meaning: 'software (3+4) → 牛奶 niúnǎi (milk)' , hanziDisplay: '牛奶', pinyinDisplay: 'niúnǎi', meaningDisplay: 'milk' },
    { pair: '2+4', hanzi: '同事', pinyin: 'tóngshì', meaning: 'colleague' },
    { pair: '2+0', hanzi: '什么', pinyin: 'shénme', meaning: 'what' },
  ],
  // Row 3: 3rd tone + [1,2,3,4,0]
  [
    { pair: '3+1', hanzi: '手机', pinyin: 'shǒujī', meaning: 'phone' },
    { pair: '3+2', hanzi: '旅行', pinyin: 'lǚxíng', meaning: 'travel' },
    { pair: '3+3→2+3', hanzi: '你好', pinyin: 'nǐ hǎo (ní hǎo)', meaning: 'hello (sandhi!)' },
    { pair: '3+4', hanzi: '请问', pinyin: 'qǐngwèn', meaning: 'excuse me' },
    { pair: '3+0', hanzi: '我们', pinyin: 'wǒmen', meaning: 'we / us' },
  ],
  // Row 4: 4th tone + [1,2,3,4,0]
  [
    { pair: '4+1', hanzi: '地铁', pinyin: 'dìtiě*', hanziDisplay: '菜单', pinyinDisplay: 'càidān', meaningDisplay: 'menu' },
    { pair: '4+2', hanzi: '问题', pinyin: 'wèntí', meaning: 'question / issue' },
    { pair: '4+3', hanzi: '电脑', pinyin: 'diànnǎo', meaning: 'computer' },
    { pair: '4+4', hanzi: '会议', pinyin: 'huìyì', meaning: 'meeting' },
    { pair: '4+0', hanzi: '谢谢', pinyin: 'xièxie', meaning: 'thank you' },
  ],
].map((row) =>
  row.map((cell) => ({
    pair: cell.pair,
    hanzi: cell.hanziDisplay || cell.hanzi,
    pinyin: cell.pinyinDisplay || cell.pinyin,
    meaning: cell.meaningDisplay || cell.meaning,
  }))
);

export const WEEKLY_SCHEDULES = {
  'stage-a': {
    id: 'stage-a',
    label: 'Stage A · Phase 0 (Weeks 1–4)',
    subtitle: 'Sound & Script Foundation — 30 min/day',
    days: [
      { day: 'Monday', blocks: ['0–10m: Yoyo Pinyin Chart tricky initials', '10–22m: Tone pair drills aloud', '22–30m: Learn 6 character components'] },
      { day: 'Tuesday', blocks: ['0–10m: Dong Chinese tone quiz', '10–22m: HelloChinese intro lesson', '22–30m: Shadow 5 starter phrases aloud'] },
      { day: 'Wednesday', blocks: ['0–10m: Review j/q/x & zh/ch/sh/r', '10–22m: Sinosplice tone pairs', '22–30m: Stroke order & component logic'] },
      { day: 'Thursday', blocks: ['0–10m: Tone listening quiz', '10–22m: HelloChinese lesson', '22–30m: Type 10 words via Pinyin IME'] },
      { day: 'Friday', blocks: ['0–10m: Tone sandhi review (不, 一, 3+3)', '10–22m: Tone Pair Matrix aloud', '22–30m: Add new words to Vocab Lab'] },
      { day: 'Saturday', blocks: ['0–10m: Review hardest sounds', '10–20m: Watch Comprehensible Chinese (no Eng subs)', '20–30m: Flashcards (Pinyin OFF)'] },
      { day: 'Sunday', blocks: ['0–30m: Intro iTalki pronunciation check (Weeks 2 & 4) OR light review & rest'] },
    ],
  },
  'stage-b': {
    id: 'stage-b',
    label: 'Stage B · Phases 1–2 (Months 2–18)',
    subtitle: 'Everyday Conversation & Travel — 30 min/day',
    days: [
      { day: 'Monday', blocks: ['0–8m: Vocab SRS review (max 5 new)', '8–20m: HelloChinese + Grammar Wiki', '20–30m: Read + shadow 1 Du Chinese story'] },
      { day: 'Tuesday', blocks: ['0–8m: Vocab SRS review', '8–20m: Comprehensible Chinese / TeaTime audio', '20–30m: 3-min solo voice memo + playback'] },
      { day: 'Wednesday', blocks: ['0–8m: Vocab SRS review', '8–20m: HelloChinese / core patterns', '20–30m: Du Chinese (hide Pinyin on 2nd read)'] },
      { day: 'Thursday', blocks: ['0–8m: Vocab SRS review', '8–20m: Little Fox / Lazy Chinese listening', '20–30m: Practice typing 5 travel/daily sentences'] },
      { day: 'Friday', blocks: ['0–8m: Vocab SRS review', '8–20m: Travel scenario roleplay (food/hotel/taxi)', '20–30m: Mandarin Companion graded chapter'] },
      { day: 'Saturday', blocks: ['0–30m: 1-on-1 iTalki Tutor Session (tones, travel & everyday speaking)'] },
      { day: 'Sunday', blocks: ['0–8m: SRS reviews only (0 new cards)', '8–25m: Fun Mandarin vlog or rewatch favorite story', '25–30m: Log 3 phrases from tutor session'] },
    ],
  },
  'stage-c': {
    id: 'stage-c',
    label: 'Stage C · Phase 3 (Year 2–3.5)',
    subtitle: 'Workplace & Tech Bridge — 30 min/day',
    days: [
      { day: 'Monday', blocks: ['0–7m: Sentence-mining SRS', '7–20m: New Silk Road Business / Boya unit', '20–30m: Du Chinese Upper-Int or Chairman’s Bao Tech'] },
      { day: 'Tuesday', blocks: ['0–7m: SRS review', '7–20m: Dashu Mandarin podcast (+ transcript)', '20–30m: Summarize episode aloud (3 min) + mine 3 sentences'] },
      { day: 'Wednesday', blocks: ['0–7m: SRS review', '7–20m: Workplace WeChat/email patterns', '20–30m: Read 1 少数派 (sspai) tech article excerpt'] },
      { day: 'Thursday', blocks: ['0–7m: SRS review', '7–20m: Dashu Mandarin / Talk Taiwanese Mandarin', '20–30m: Record 3-min work/project update aloud'] },
      { day: 'Friday', blocks: ['0–7m: SRS review', '7–22m: Modern workplace drama (CN subs only)', '22–30m: Draft 1 realistic work email or Slack/Feishu note'] },
      { day: 'Saturday', blocks: ['0–30m: 1-on-1 iTalki Session (discuss real job, tech topics & business travel)'] },
      { day: 'Sunday', blocks: ['0–7m: SRS review only', '7–25m: Native Chinese tech YouTube/Bilibili creator', '25–30m: Review tutor phrasing corrections'] },
    ],
  },
  'stage-d': {
    id: 'stage-d',
    label: 'Stage D · Phases 4–6 (Year 3.5+)',
    subtitle: 'Business, Tech & Executive Fluency — 30 min/day',
    days: [
      { day: 'Monday', blocks: ['0–6m: Collocation & Chengyu SRS', '6–20m: Read 36Kr / LatePost / Caixin article', '20–30m: Write 150-char executive takeaway'] },
      { day: 'Tuesday', blocks: ['0–6m: SRS review', '6–22m: 硅谷101 or 商业就是这样 podcast', '22–30m: Shadow 2-min speaker clip for prosody'] },
      { day: 'Wednesday', blocks: ['0–6m: SRS review', '6–20m: Industry book / WeRead / Classical roots', '20–30m: Register shift drill (casual → formal)'] },
      { day: 'Thursday', blocks: ['0–6m: SRS review', '6–22m: 故事FM / 圆桌派 / 一席 talk (no subs)', '22–30m: Oral critique aloud (3–5 min)'] },
      { day: 'Friday', blocks: ['0–6m: SRS review', '6–20m: Deep industry report or synonym precision', '20–30m: Prep talking points for Saturday call'] },
      { day: 'Saturday', blocks: ['0–30m: Executive/Business Tutor Call (mock meetings, negotiations, presentations)'] },
      { day: 'Sunday', blocks: ['0–6m: SRS review only', '6–30m: Pleasure reading or native media purely for enjoyment'] },
    ],
  },
};

export function createInitialState() {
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
