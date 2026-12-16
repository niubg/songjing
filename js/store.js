/**
 * Persistent reactive store for Qingjing Zen Sanctuary (清境禅修)
 */

const STORAGE_KEY = 'qingjing_zen_v1';

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function nowTimeStr() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const DEFAULT_WISHES = [
  { id: 'seed-1', text: '山河无恙，岁月静好', color: 'gold', x: 0.28, y: 0.44, createdAt: '初愿' },
  { id: 'seed-2', text: '心如止水，自在安然', color: 'lotus', x: 0.56, y: 0.36, createdAt: '初愿' },
  { id: 'seed-3', text: '所求皆如愿，所行化坦途', color: 'jade', x: 0.74, y: 0.62, createdAt: '初愿' },
];

function createInitialState() {
  return {
    theme: 'night',
    scene: 'bell-tower',
    autoScene: true,
    sceneAudioSync: false,
    streakDays: 1,
    lastActiveDate: todayKey(),
    bellCount: 0,
    muyuCount: 0,
    bowlCount: 0,
    sutraCount: 0,
    tracedChars: 0,
    meditateMinutes: 0,
    incenseBurned: 0,
    beadCount: 0,
    malaRounds: 0,
    meritText: '功德 +1',
    dailyFortune: null, // { date: 'YYYY-MM-DD', id: 1 }
    wishes: [...DEFAULT_WISHES],
    recentLogs: [],
  };
}

function loadState() {
  const base = createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    const merged = { ...base, ...parsed };
    if (!Array.isArray(merged.wishes) || merged.wishes.length === 0) {
      merged.wishes = [...DEFAULT_WISHES];
    }
    if (!Array.isArray(merged.recentLogs)) {
      merged.recentLogs = [];
    }
    // Check daily streak update
    const today = todayKey();
    if (merged.lastActiveDate && merged.lastActiveDate !== today) {
      const prev = new Date(merged.lastActiveDate + 'T00:00:00');
      const cur = new Date(today + 'T00:00:00');
      const diffDays = Math.round((cur - prev) / 86400000);
      if (diffDays === 1) {
        merged.streakDays = (merged.streakDays || 1) + 1;
      } else if (diffDays > 1) {
        merged.streakDays = 1;
      }
      merged.lastActiveDate = today;
    }
    return merged;
  } catch {
    return base;
  }
}

let state = loadState();
const listeners = new Set();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

function emit() {
  persist();
  for (const fn of listeners) {
    try {
      fn(state);
    } catch (err) {
      console.error('Store subscriber error:', err);
    }
  }
}

function touchActiveDate() {
  const today = todayKey();
  if (state.lastActiveDate !== today) {
    const prev = new Date((state.lastActiveDate || today) + 'T00:00:00');
    const cur = new Date(today + 'T00:00:00');
    const diff = Math.round((cur - prev) / 86400000);
    state.streakDays = diff === 1 ? state.streakDays + 1 : 1;
    state.lastActiveDate = today;
  }
}

function appendLog(label) {
  if (!label) return;
  const entry = { label, time: `${todayKey().slice(5)} ${nowTimeStr()}` };
  state.recentLogs = [entry, ...state.recentLogs].slice(0, 15);
}

export const store = {
  getState() {
    return state;
  },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  setTheme(theme) {
    state = { ...state, theme };
    emit();
  },

  setScene(scene) {
    state = { ...state, scene };
    emit();
  },

  setAutoScene(autoScene) {
    state = { ...state, autoScene: Boolean(autoScene) };
    emit();
  },

  setSceneAudioSync(sceneAudioSync) {
    state = { ...state, sceneAudioSync: Boolean(sceneAudioSync) };
    emit();
  },

  setMeritText(meritText) {
    const clean = (meritText || '功德 +1').trim().slice(0, 14) || '功德 +1';
    state = { ...state, meritText: clean };
    emit();
  },

  recordBell(logMsg) {
    touchActiveDate();
    state = { ...state, bellCount: state.bellCount + 1 };
    if (logMsg) appendLog(logMsg);
    emit();
  },

  recordMuyu() {
    touchActiveDate();
    const next = state.muyuCount + 1;
    state = { ...state, muyuCount: next };
    if (next === 1 || next % 108 === 0) {
      appendLog(`叩击木鱼累计 ${next} 声`);
    }
    emit();
  },

  recordBowl(logMsg) {
    touchActiveDate();
    state = { ...state, bowlCount: state.bowlCount + 1 };
    if (logMsg) appendLog(logMsg);
    emit();
  },

  recordSutraComplete(title) {
    touchActiveDate();
    state = { ...state, sutraCount: state.sutraCount + 1 };
    appendLog(`恭诵《${title}》圆满`);
    emit();
  },

  recordTracedChars(count, title) {
    touchActiveDate();
    const prev = state.tracedChars;
    const next = prev + count;
    state = { ...state, tracedChars: next };
    if (Math.floor(next / 50) > Math.floor(prev / 50)) {
      appendLog(`静心抄经《${title}》累计 ${next} 字`);
    }
    emit();
  },

  recordMeditation(minutes, completedIncense = false) {
    touchActiveDate();
    state = {
      ...state,
      meditateMinutes: state.meditateMinutes + Math.max(1, Math.round(minutes)),
      incenseBurned: state.incenseBurned + (completedIncense ? 1 : 0),
    };
    appendLog(`打坐调息 ${Math.max(1, Math.round(minutes))} 分钟${completedIncense ? '（一炷香圆）' : ''}`);
    emit();
  },

  advanceBead() {
    touchActiveDate();
    let bead = state.beadCount + 1;
    let rounds = state.malaRounds;
    let completedRound = false;
    if (bead >= 108) {
      bead = 0;
      rounds += 1;
      completedRound = true;
    }
    state = { ...state, beadCount: bead, malaRounds: rounds };
    if (completedRound) {
      appendLog(`盘念珠圆满第 ${rounds} 串（108颗）`);
    }
    emit();
    return { beadCount: bead, malaRounds: rounds, completedRound };
  },

  resetBeads() {
    state = { ...state, beadCount: 0 };
    emit();
  },

  setDailyFortune(id, title) {
    touchActiveDate();
    state = {
      ...state,
      dailyFortune: { date: todayKey(), id },
    };
    appendLog(`摇得今日禅签：${title}`);
    emit();
  },

  addWish(text, color = 'lotus') {
    touchActiveDate();
    const clean = text.trim().slice(0, 36);
    if (!clean) return null;
    const wish = {
      id: `w-${Date.now()}`,
      text: clean,
      color,
      x: 0.16 + Math.random() * 0.68,
      y: 0.34 + Math.random() * 0.44,
      createdAt: nowTimeStr(),
    };
    state = {
      ...state,
      wishes: [wish, ...state.wishes].slice(0, 24),
    };
    appendLog(`莲池放灯祈愿：「${clean}」`);
    emit();
    return wish;
  },

  resetAll() {
    state = createInitialState();
    emit();
  },
};

export function getCultivationScore(s = state) {
  return (
    s.bellCount * 3 +
    s.muyuCount * 1 +
    s.bowlCount * 3 +
    s.sutraCount * 40 +
    s.tracedChars * 2 +
    s.meditateMinutes * 8 +
    s.malaRounds * 60 +
    s.beadCount * 1
  );
}

const REALMS = [
  { min: 0, name: '初入禅门', desc: '一念初起，洗尘静心' },
  { min: 80, name: '听风悟道', desc: '钟磬入耳，万虑渐消' },
  { min: 260, name: '清心明镜', desc: '念念分明，如水照月' },
  { min: 700, name: '松月自在', desc: '行住坐卧，皆是禅机' },
  { min: 1600, name: '明心见性', desc: '山河大地，本来清净' },
];

export function getRealmInfo(s = state) {
  const score = getCultivationScore(s);
  let current = REALMS[0];
  let next = REALMS[1];
  for (let i = 0; i < REALMS.length; i++) {
    if (score >= REALMS[i].min) {
      current = REALMS[i];
      next = REALMS[i + 1] || null;
    }
  }
  const progress = next
    ? Math.min(100, Math.round(((score - current.min) / (next.min - current.min)) * 100))
    : 100;
  return { score, current, next, progress };
}

export function getZenSeals(s = state) {
  return [
    { id: 'bell', name: '晨钟初闻', hint: '敲响古刹梵钟 1 次', earned: s.bellCount >= 1 },
    { id: 'muyu', name: '木鱼百叩', hint: '敲击木鱼满 100 声', earned: s.muyuCount >= 100 },
    { id: 'mala', name: '百珠圆满', hint: '盘完 1 串 108 颗念珠', earned: s.malaRounds >= 1 },
    { id: 'incense', name: '一炷清香', hint: '完成至少 1 次打坐燃香', earned: s.incenseBurned >= 1 || s.meditateMinutes >= 5 },
    { id: 'sutra', name: '心经诵毕', hint: '圆满诵读经典 1 遍', earned: s.sutraCount >= 1 },
    { id: 'trace', name: '墨韵抄经', hint: '抄经描红满 30 字', earned: s.tracedChars >= 30 },
    { id: 'wish', name: '莲灯寄愿', hint: '在祈愿池放一盏莲灯', earned: s.wishes.some((w) => !w.id.startsWith('seed-')) },
  ];
}

export function getTodayKey() {
  return todayKey();
}
