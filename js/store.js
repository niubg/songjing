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

function freshDailyQuests(date = todayKey()) {
  return {
    date,
    strikes: 0,
    chantOrMeditate: 0,
    playCount: 0,
    bonusClaimed: false,
  };
}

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
    rhythmBestScore: 0,
    rhythmMaxCombo: 0,
    rhythmPlays: 0,
    worriesCleared: 0,
    worryBestScore: 0,
    gardenCreations: 0,
    bonusMerit: 0,
    questCompletedEver: false,
    dailyQuests: freshDailyQuests(),
    avatarName: '清风居士',
    avatarStyle: 'scholar',
    visitedRooms: ['buddha-hall'],
    worldMeditationSec: 0,
    incenseOfferings: 0,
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
    if (!Array.isArray(merged.visitedRooms) || merged.visitedRooms.length === 0) {
      merged.visitedRooms = ['buddha-hall'];
    }
    if (typeof merged.avatarName !== 'string' || !merged.avatarName.trim()) {
      merged.avatarName = '清风居士';
    }
    if (!['scholar', 'monk', 'maiden'].includes(merged.avatarStyle)) {
      merged.avatarStyle = 'scholar';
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
    if (!merged.dailyQuests || merged.dailyQuests.date !== today) {
      merged.dailyQuests = freshDailyQuests(today);
    } else {
      merged.dailyQuests = { ...freshDailyQuests(today), ...merged.dailyQuests };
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

function ensureDailyQuests(s = state) {
  const today = todayKey();
  if (!s.dailyQuests || s.dailyQuests.date !== today) {
    return freshDailyQuests(today);
  }
  return { ...freshDailyQuests(today), ...s.dailyQuests };
}

function withDailyQuest(s, field, amount = 1) {
  const baseQuests = ensureDailyQuests(s);
  return {
    ...baseQuests,
    [field]: (baseQuests[field] || 0) + amount,
  };
}

function touchActiveDate() {
  const today = todayKey();
  if (state.lastActiveDate !== today) {
    const prev = new Date((state.lastActiveDate || today) + 'T00:00:00');
    const cur = new Date(today + 'T00:00:00');
    const diff = Math.round((cur - prev) / 86400000);
    state.streakDays = diff === 1 ? state.streakDays + 1 : 1;
    state.lastActiveDate = today;
    state.dailyQuests = freshDailyQuests(today);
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
    state = {
      ...state,
      bellCount: state.bellCount + 1,
      dailyQuests: withDailyQuest(state, 'strikes', 1),
    };
    if (logMsg) appendLog(logMsg);
    emit();
  },

  recordMuyu() {
    touchActiveDate();
    const next = state.muyuCount + 1;
    state = {
      ...state,
      muyuCount: next,
      dailyQuests: withDailyQuest(state, 'strikes', 1),
    };
    if (next === 1 || next % 108 === 0) {
      appendLog(`叩击木鱼累计 ${next} 声`);
    }
    emit();
  },

  recordBowl(logMsg) {
    touchActiveDate();
    state = {
      ...state,
      bowlCount: state.bowlCount + 1,
      dailyQuests: withDailyQuest(state, 'strikes', 1),
    };
    if (logMsg) appendLog(logMsg);
    emit();
  },

  recordSutraComplete(title) {
    touchActiveDate();
    state = {
      ...state,
      sutraCount: state.sutraCount + 1,
      dailyQuests: withDailyQuest(state, 'chantOrMeditate', 1),
    };
    appendLog(`恭诵《${title}》圆满`);
    emit();
  },

  recordTracedChars(count, title) {
    touchActiveDate();
    const prev = state.tracedChars;
    const next = prev + count;
    const crossedThreshold = Math.floor(next / 10) > Math.floor(prev / 10);
    state = {
      ...state,
      tracedChars: next,
      dailyQuests: crossedThreshold
        ? withDailyQuest(state, 'chantOrMeditate', 1)
        : ensureDailyQuests(state),
    };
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
      dailyQuests: withDailyQuest(state, 'chantOrMeditate', 1),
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
    state = {
      ...state,
      beadCount: bead,
      malaRounds: rounds,
      dailyQuests: completedRound
        ? withDailyQuest(state, 'chantOrMeditate', 1)
        : ensureDailyQuests(state),
    };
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

  recordRhythmResult({ score = 0, maxCombo = 0, accuracy = 100, trackName = '梵音曲', rank = '清净' } = {}) {
    touchActiveDate();
    state = {
      ...state,
      rhythmBestScore: Math.max(state.rhythmBestScore || 0, score),
      rhythmMaxCombo: Math.max(state.rhythmMaxCombo || 0, maxCombo),
      rhythmPlays: (state.rhythmPlays || 0) + 1,
      dailyQuests: withDailyQuest(state, 'playCount', 1),
    };
    appendLog(`梵音音游《${trackName}》获「${rank}」境（${score}分 · ${accuracy}%）`);
    emit();
  },

  recordWorrySession({ cleared = 0, score = 0, modeLabel = '净心' } = {}) {
    touchActiveDate();
    const cleanCleared = Math.max(0, Math.round(cleared));
    const cleanScore = Math.max(0, Math.round(score));
    state = {
      ...state,
      worriesCleared: (state.worriesCleared || 0) + cleanCleared,
      worryBestScore: Math.max(state.worryBestScore || 0, cleanScore),
      dailyQuests:
        cleanCleared > 0
          ? withDailyQuest(state, 'playCount', 1)
          : ensureDailyQuests(state),
    };
    if (cleanCleared > 0) {
      appendLog(`破妄消烦（${modeLabel}）化解 ${cleanCleared} 念 · 得分 ${cleanScore}`);
    }
    emit();
  },

  recordGardenAction(logMsg, countAsPlay = true) {
    touchActiveDate();
    state = {
      ...state,
      gardenCreations: (state.gardenCreations || 0) + 1,
      dailyQuests: countAsPlay
        ? withDailyQuest(state, 'playCount', 1)
        : ensureDailyQuests(state),
    };
    if (logMsg) appendLog(logMsg);
    emit();
  },

  setAvatarProfile({ name, style }) {
    const cleanName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 10) : '清风居士';
    const validStyle = ['scholar', 'monk', 'maiden'].includes(style) ? style : state.avatarStyle;
    state = {
      ...state,
      avatarName: cleanName,
      avatarStyle: validStyle,
    };
    emit();
  },

  recordRoomVisit(sceneId) {
    if (!sceneId) return;
    const prev = Array.isArray(state.visitedRooms) ? state.visitedRooms : ['buddha-hall'];
    if (prev.includes(sceneId)) return;
    touchActiveDate();
    const next = [...prev, sceneId];
    state = { ...state, visitedRooms: next };
    if (next.length === 4) {
      appendLog('行禅游寺：已参访禅院四境殿堂');
    } else if (next.length >= 8) {
      appendLog('云游八境圆满：踏遍禅院全部八处清境');
    }
    emit();
  },

  recordIncenseOffering(sceneName = '大雄佛堂') {
    touchActiveDate();
    state = {
      ...state,
      incenseOfferings: (state.incenseOfferings || 0) + 1,
      dailyQuests: withDailyQuest(state, 'playCount', 1),
    };
    appendLog(`化身于「${sceneName}」敬香礼佛`);
    emit();
  },

  recordWorldMeditation(seconds, sceneName = '大雄佛堂') {
    const cleanSec = Math.max(0, Math.round(seconds));
    if (cleanSec <= 0) return;
    touchActiveDate();
    const earnedMin = cleanSec >= 10 ? Math.max(1, Math.round(cleanSec / 60)) : 0;
    let nextQuests = ensureDailyQuests(state);
    if (cleanSec >= 10) {
      nextQuests = withDailyQuest({ ...state, dailyQuests: nextQuests }, 'chantOrMeditate', 1);
      nextQuests = withDailyQuest({ ...state, dailyQuests: nextQuests }, 'playCount', 1);
    }
    state = {
      ...state,
      worldMeditationSec: (state.worldMeditationSec || 0) + cleanSec,
      meditateMinutes: state.meditateMinutes + earnedMin,
      dailyQuests: nextQuests,
    };
    if (cleanSec >= 10) {
      const label = cleanSec >= 60 ? `${Math.round(cleanSec / 60)} 分钟` : `${cleanSec} 秒`;
      appendLog(`化身入「${sceneName}」蒲团打坐 ${label}`);
    }
    emit();
  },

  claimDailyQuestBonus() {
    touchActiveDate();
    const q = ensureDailyQuests(state);
    if (q.bonusClaimed || q.strikes < 10 || q.chantOrMeditate < 1 || q.playCount < 1) {
      return false;
    }
    state = {
      ...state,
      bonusMerit: (state.bonusMerit || 0) + 50,
      questCompletedEver: true,
      dailyQuests: { ...q, bonusClaimed: true },
    };
    appendLog('今日禅课圆满，领取回向功德 +50');
    emit();
    return true;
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
    s.beadCount * 1 +
    (s.rhythmPlays || 0) * 15 +
    (s.worriesCleared || 0) * 2 +
    (s.gardenCreations || 0) * 8 +
    (s.incenseOfferings || 0) * 6 +
    Math.min(8, s.visitedRooms?.length || 0) * 5 +
    (s.bonusMerit || 0)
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
    { id: 'rhythm', name: '梵音宗师', hint: '木鱼音游单局最高连击达 30', earned: (s.rhythmMaxCombo || 0) >= 30 },
    { id: 'worry', name: '拂尘破妄', hint: '破妄消烦累计化解 50 朵烦恼墨泡', earned: (s.worriesCleared || 0) >= 50 },
    { id: 'garden', name: '枯山造境', hint: '枯山水禅庭完成 5 次造景创作', earned: (s.gardenCreations || 0) >= 5 },
    { id: 'pilgrim', name: '云游八境', hint: '操控化身游历禅院全部 8 处实景殿堂', earned: (s.visitedRooms?.length || 0) >= 8 },
    { id: 'incenseOffer', name: '诚心敬香', hint: '操控化身在佛堂香案敬香礼佛 1 次', earned: (s.incenseOfferings || 0) >= 1 },
    {
      id: 'quest',
      name: '日课圆满',
      hint: '完成今日全部三项禅课并领取回向功德',
      earned: Boolean(s.questCompletedEver || ensureDailyQuests(s).bonusClaimed),
    },
  ];
}

export function getDailyQuestStatus(s = state) {
  const q = ensureDailyQuests(s);
  const items = [
    {
      id: 'strikes',
      label: '晨钟叩响',
      desc: '今日敲钟、叩木鱼或击引磬满 10 声',
      current: Math.min(10, q.strikes || 0),
      target: 10,
      done: (q.strikes || 0) >= 10,
    },
    {
      id: 'chantOrMeditate',
      label: '诵读或静坐',
      desc: '今日诵经、抄经、盘完念珠或打坐 1 次',
      current: Math.min(1, q.chantOrMeditate || 0),
      target: 1,
      done: (q.chantOrMeditate || 0) >= 1,
    },
    {
      id: 'playCount',
      label: '禅游净心',
      desc: '今日体验一次「禅游雅趣」修心互动',
      current: Math.min(1, q.playCount || 0),
      target: 1,
      done: (q.playCount || 0) >= 1,
    },
  ];
  const completedCount = items.filter((it) => it.done).length;
  const allDone = completedCount === items.length;
  return {
    date: q.date,
    items,
    completedCount,
    totalCount: items.length,
    allDone,
    bonusClaimed: Boolean(q.bonusClaimed),
    canClaim: allDone && !q.bonusClaimed,
  };
}

export function getTodayKey() {
  return todayKey();
}
