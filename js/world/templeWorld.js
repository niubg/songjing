/**
 * Interactive 2.5D Playable Temple World (游寺入禅 · 化身修行引擎)
 * Smooth manual avatar control across 8 photorealistic halls (WASD / Arrows / Click-to-Walk /
 * H5 Virtual Joystick), seamless lotus-sitting meditation on cushions, bowing incense offerings,
 * temple doorway portals, dynamic lighting & breathing guidance.
 */

import { zenAudio } from '../audio.js';
import { store } from '../store.js';
import { SCENES } from '../data/scenes.js';
import {
  WORLD_SCENES,
  getWorldScene,
  clampToWalkArea,
  getDepthScale,
} from './worldScenes.js';
import { AVATAR_STYLES, drawPractitioner } from './character.js';

const IMG_W = 1344;
const IMG_H = 756;

const BREATH_MODES = [
  { id: 'box', label: '箱式 4-4-4-4', phases: [4, 4, 4, 4] },
  { id: 'sleep', label: '安眠 4-7-8', phases: [4, 7, 8, 0] },
  { id: 'free', label: '自由观心', phases: null },
];

const ZEN_PHRASES = [
  '心如止水 · 万虑皆澄',
  '一念清净 · 本自具足',
  '呼吸绵长 · 安住当下',
  '闻声澄明 · 自在安然',
];

const DISTRACTION_WORDS = ['浮念', '尘劳', '牵挂', '微烦'];

export function createTempleWorld(containerEl, showToast, opts = {}) {
  const { onSelectScene, onQuestProgress } = opts;

  let currentSceneId = 'buddha-hall';
  let isVisible = false;
  let rafId = null;
  let lastFrameMs = 0;
  let totalTimeSec = 0;

  // Background image preloader cache
  const imageCache = new Map();

  // Smooth fade curtain for doorway portal transitions
  let curtainAlpha = 0;
  let pendingPortalSwap = null;

  // Camera state
  const camera = {
    panX: 0.5,
    panY: 0.78,
    zoom: 1.0,
    targetZoom: 1.0,
  };

  // Player state
  const initialScene = getWorldScene(currentSceneId);
  const player = {
    x: initialScene.spawn.x,
    y: initialScene.spawn.y,
    vx: 0,
    vy: 0,
    facing: initialScene.spawn.facing || 'right',
    dirX: 1,
    dirY: 0,
    state: 'idle', // 'idle' | 'walk' | 'entering_sit' | 'meditating' | 'standing_up' | 'bowing' | 'striking_bell' | 'chanting' | 'releasing_lantern'
    walkPhase: 0,
    lastStepHalfPi: 0,
    moveSpeed: 0,
    sitProgress: 0,
    bowProgress: 0,
    actionTimer: 0,
    actionDuration: 0,
    actionPhase: 0,
    clothLagX: 0,
    clothLagY: 0,
    targetX: null,
    targetY: null,
    pendingAction: null,
    sitAnchorX: null,
    sitAnchorY: null,
    sitFaceDir: 'back',
  };

  // Meditation live telemetry
  let breathModeIdx = 0;
  let breathClockMs = 0;
  let sitElapsedSec = 0;
  let recordedMinutesChunk = 0;
  let nextPhraseAtSec = 6;
  let nextWispAtSec = 9;
  let lastBreathPhaseIdx = -1;

  // World ambiance & floating interactive effects
  const floorRipples = [];
  const floatingWords = [];
  const sparkles = [];
  const wisps = [];
  const worldLanterns = [];
  const ambientMotes = [];
  let altarSmokeBoostSec = 0;
  let bellShockTimer = 0;
  let hoveredHit = null;

  // Input trackers
  const keysDown = new Set();
  const joystick = { active: false, pointerId: null, dx: 0, dy: 0 };

  let viewWidth = 900;
  let viewHeight = 520;

  containerEl.innerHTML = `
    <div class="world-shell">
      <div class="world-toolbar-row">
        <div class="world-scene-bar" id="world-scene-bar" role="navigation" aria-label="漫游八境场景切换">
          ${SCENES.map((sc) => {
            const ws = WORLD_SCENES[sc.id];
            return `
              <button type="button" class="pill-btn world-scene-chip ${sc.id === currentSceneId ? 'is-active' : ''}" data-world-scene="${sc.id}" title="${sc.name} · ${sc.desc}">
                <span class="visit-dot" aria-hidden="true"></span>
                <span>${ws?.shortName || sc.shortLabel}</span>
              </button>
            `;
          }).join('')}
        </div>
        <div class="world-toolbar-right">
          <span class="world-visit-badge" id="world-visit-count" title="已踏访殿堂">1/8 境</span>
          <button type="button" class="pill-btn" id="world-avatar-btn" aria-expanded="false" aria-controls="world-avatar-popover">化身装扮</button>
        </div>
      </div>

      <div class="world-stage" id="world-stage">
        <canvas id="world-canvas" aria-label="游寺入禅互动场景：点击地面或使用方向键移动化身，接近蒲团点击入座打坐"></canvas>

        <div class="world-room-badge" id="world-room-badge">
          <strong id="world-room-name">大雄佛堂</strong>
          <span id="world-room-sub">金身烛影 · 步入蒲团入静禅坐</span>
        </div>

        <div class="world-meditate-hud" id="world-meditate-hud" hidden>
          <div class="world-hud-top">
            <span class="world-breath-dot" aria-hidden="true"></span>
            <strong id="world-breath-label">缓慢吸气 · 4</strong>
            <span class="world-med-clock" id="world-med-timer">00:00</span>
          </div>
          <div class="world-hud-actions">
            <button type="button" class="pill-btn" id="world-breath-mode-btn">箱式 4-4-4-4</button>
            <button type="button" class="pill-btn" id="world-muyu-btn">叩木鱼</button>
            <button type="button" class="pill-btn is-primary" id="world-stand-btn">起身行禅</button>
          </div>
        </div>

        <div class="avatar-popover" id="world-avatar-popover" role="dialog" aria-label="设定修行化身" hidden>
          <div class="avatar-pop-head">
            <strong>选择修行化身与法号</strong>
            <button type="button" class="pill-btn" id="world-avatar-close">收起</button>
          </div>
          <div class="avatar-style-grid">
            ${Object.values(AVATAR_STYLES)
              .map(
                (st) => `
              <button type="button" class="avatar-style-card" data-avatar-style="${st.id}">
                <strong>${st.name}</strong>
                <span>${st.desc}</span>
              </button>
            `
              )
              .join('')}
          </div>
          <div class="avatar-name-row">
            <input type="text" id="world-avatar-name-input" class="wish-input" maxlength="10" placeholder="输入修行法号（如：清风居士）" aria-label="修行法号" />
            <button type="button" class="pill-btn is-primary" id="world-avatar-save-btn">确定</button>
          </div>
        </div>

        <div class="world-joystick" id="world-joystick" aria-label="触控移动摇杆">
          <div class="joystick-base">
            <div class="joystick-nub" id="world-joystick-nub"></div>
          </div>
        </div>

        <div class="world-controls-hint" id="world-controls-hint">
          <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 方向键 或 点击地面行走 · <kbd>空格</kbd> / <kbd>E</kbd> 互动入座
        </div>

        <button type="button" class="pill-btn is-primary world-action-btn" id="world-action-btn">入座打坐</button>
      </div>
    </div>
  `;

  const stageEl = containerEl.querySelector('#world-stage');
  const canvas = containerEl.querySelector('#world-canvas');
  const ctx = canvas.getContext('2d');

  const sceneBarEl = containerEl.querySelector('#world-scene-bar');
  const visitCountEl = containerEl.querySelector('#world-visit-count');
  const roomNameEl = containerEl.querySelector('#world-room-name');
  const roomSubEl = containerEl.querySelector('#world-room-sub');

  const medHudEl = containerEl.querySelector('#world-meditate-hud');
  const breathLabelEl = containerEl.querySelector('#world-breath-label');
  const medTimerEl = containerEl.querySelector('#world-med-timer');
  const breathModeBtn = containerEl.querySelector('#world-breath-mode-btn');
  const worldMuyuBtn = containerEl.querySelector('#world-muyu-btn');
  const standBtn = containerEl.querySelector('#world-stand-btn');
  const actionBtn = containerEl.querySelector('#world-action-btn');
  const hintEl = containerEl.querySelector('#world-controls-hint');

  const avatarBtn = containerEl.querySelector('#world-avatar-btn');
  const avatarPopover = containerEl.querySelector('#world-avatar-popover');
  const avatarCloseBtn = containerEl.querySelector('#world-avatar-close');
  const avatarStyleCards = Array.from(containerEl.querySelectorAll('[data-avatar-style]'));
  const avatarNameInput = containerEl.querySelector('#world-avatar-name-input');
  const avatarSaveBtn = containerEl.querySelector('#world-avatar-save-btn');
  let draftStyle = store.getState().avatarStyle || 'scholar';

  const joyEl = containerEl.querySelector('#world-joystick');
  const joyNubEl = containerEl.querySelector('#world-joystick-nub');

  function getSceneImage(sceneId) {
    if (imageCache.has(sceneId)) return imageCache.get(sceneId);
    const entry = { img: new Image(), ready: false };
    entry.img.onload = () => {
      entry.ready = true;
    };
    entry.img.onerror = () => {
      if (!entry.triedJpg) {
        entry.triedJpg = true;
        entry.img.src = `./assets/scene-${sceneId}.jpg`;
      }
    };
    entry.img.src = `./assets/scene-${sceneId}.webp`;
    imageCache.set(sceneId, entry);
    return entry;
  }

  // Pre-warm primary & adjacent scenes smoothly
  ['buddha-hall', 'meditation-room', 'bell-tower'].forEach(getSceneImage);

  function seedAmbientParticles() {
    ambientMotes.length = 0;
    for (let i = 0; i < 34; i += 1) {
      ambientMotes.push({
        x: Math.random(),
        y: Math.random(),
        r: 1 + Math.random() * 2,
        vx: (Math.random() - 0.5) * 0.015,
        vy: -0.015 - Math.random() * 0.025,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }
  seedAmbientParticles();

  function resizeCanvas() {
    const rect = stageEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewWidth = rect.width;
    viewHeight = rect.height;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function computeProjection() {
    const coverScale = Math.max(viewWidth / IMG_W, viewHeight / IMG_H);
    const drawW = IMG_W * coverScale * camera.zoom;
    const drawH = IMG_H * coverScale * camera.zoom;

    let offsetX = viewWidth * 0.5 - camera.panX * drawW;
    let offsetY = 0;
    if (viewWidth >= viewHeight && camera.zoom <= 1.01) {
      offsetY = 0;
    } else {
      const verticalBias = viewWidth >= viewHeight ? 0.42 : 0.20;
      offsetY = viewHeight * 0.5 - (camera.panY - verticalBias) * drawH;
    }

    offsetX = Math.min(0, Math.max(viewWidth - drawW, offsetX));
    offsetY = Math.min(0, Math.max(viewHeight - drawH, offsetY));
    return { drawW, drawH, offsetX, offsetY };
  }

  function worldToScreen(wx, wy, proj = computeProjection()) {
    return {
      sx: proj.offsetX + wx * proj.drawW,
      sy: proj.offsetY + wy * proj.drawH,
    };
  }

  function screenToWorld(sx, sy, proj = computeProjection()) {
    return {
      wx: (sx - proj.offsetX) / proj.drawW,
      wy: (sy - proj.offsetY) / proj.drawH,
    };
  }

  function syncScenePills() {
    const s = store.getState();
    const visited = s.visitedRooms || ['buddha-hall'];
    sceneBarEl.querySelectorAll('[data-world-scene]').forEach((btn) => {
      const id = btn.dataset.worldScene;
      btn.classList.toggle('is-active', id === currentSceneId);
      btn.classList.toggle('is-visited', visited.includes(id));
    });
    visitCountEl.textContent = `${visited.length}/8 境`;
  }

  function syncAvatarPopoverUI() {
    const s = store.getState();
    draftStyle = s.avatarStyle || 'scholar';
    avatarNameInput.value = s.avatarName || '清风居士';
    avatarStyleCards.forEach((card) => {
      card.classList.toggle('is-active', card.dataset.avatarStyle === draftStyle);
    });
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function flushMeditationProgress() {
    if (sitElapsedSec >= 10) {
      const scene = getWorldScene(currentSceneId);
      const unlogged = sitElapsedSec - recordedMinutesChunk * 60;
      if (unlogged >= 10) {
        store.recordWorldMeditation(unlogged, scene.name);
        onQuestProgress?.();
      }
    }
    sitElapsedSec = 0;
    recordedMinutesChunk = 0;
  }

  function enterSitting(station = null) {
    zenAudio.unlock();
    const scene = getWorldScene(currentSceneId);
    const targetX = station ? station.x : player.x;
    const targetY = station ? station.y : player.y;
    const clamped = clampToWalkArea(scene, targetX, targetY);

    player.sitAnchorX = clamped.x;
    player.sitAnchorY = clamped.y;
    player.sitFaceDir = station ? station.faceDir : 'back';
    player.targetX = null;
    player.targetY = null;
    player.pendingAction = null;
    player.state = 'entering_sit';
    player.actionTimer = 0;
    player.actionDuration = 0.95;

    sitElapsedSec = 0;
    recordedMinutesChunk = 0;
    breathClockMs = 0;
    lastBreathPhaseIdx = -1;
    nextPhraseAtSec = 5.5;
    nextWispAtSec = 8.5;
    wisps.length = 0;

    zenAudio.playClothRustle();
    camera.targetZoom = 1.07;
  }

  function exitSitting() {
    if (player.state !== 'meditating' && player.state !== 'entering_sit') return;
    flushMeditationProgress();
    player.state = 'standing_up';
    player.actionTimer = 0;
    player.actionDuration = 0.78;
    camera.targetZoom = 1.0;
    medHudEl.hidden = true;
    hintEl.hidden = false;
    zenAudio.playClothRustle();
  }

  function findNearestInteractable() {
    const scene = getWorldScene(currentSceneId);
    let best = null;
    let bestDist = Infinity;

    for (const st of scene.stations || []) {
      const d = Math.hypot(player.x - st.x, (player.y - st.y) * 1.45);
      if (d <= st.radius + 0.045 && d < bestDist) {
        bestDist = d;
        best = { kind: 'station', item: st, dist: d };
      }
    }
    for (const pt of scene.portals || []) {
      const d = Math.hypot(player.x - pt.x, (player.y - pt.y) * 1.45);
      if (d <= pt.radius + 0.045 && d < bestDist) {
        bestDist = d;
        best = { kind: 'portal', item: pt, dist: d };
      }
    }
    return best;
  }

  function updateContextActionButton() {
    if (player.state === 'meditating' || player.state === 'entering_sit') {
      actionBtn.textContent = '起身行禅';
      actionBtn.classList.remove('is-primary');
      return;
    }
    const near = findNearestInteractable();
    if (near?.kind === 'station') {
      actionBtn.textContent = near.item.actionLabel;
      actionBtn.classList.add('is-primary');
    } else if (near?.kind === 'portal') {
      actionBtn.textContent = near.item.label.split(' · ')[1]
        ? `踏入 · ${near.item.label.split(' · ')[1]}`
        : near.item.label;
      actionBtn.classList.add('is-primary');
    } else {
      actionBtn.textContent = '就地盘坐';
      actionBtn.classList.remove('is-primary');
    }
  }

  function spawnSparkBurst(wx, wy, color = '#f4d27a', count = 14) {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 0.02 + Math.random() * 0.045;
      sparkles.push({
        wx,
        wy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.015,
        size: 1.8 + Math.random() * 2.2,
        color,
        life: 1,
      });
    }
  }

  function spawnCalligraphy(wx, wy, text, color = '#f2cf7e') {
    floatingWords.push({
      wx,
      wy,
      text,
      color,
      life: 1,
    });
  }

  function triggerStation(st) {
    zenAudio.unlock();
    const scene = getWorldScene(currentSceneId);

    if (st.type === 'cushion') {
      enterSitting(st);
      return;
    }

    if (st.type === 'incense') {
      player.facing = st.faceDir || 'back';
      player.state = 'bowing';
      player.actionTimer = 0;
      player.actionDuration = 2.25;
      player.targetX = null;
      player.targetY = null;
      altarSmokeBoostSec = 6.5;
      zenAudio.playClothRustle();
      zenAudio.playYinqing();
      store.recordIncenseOffering(scene.name);
      onQuestProgress?.();
      spawnSparkBurst(st.x, st.y - 0.06, '#ffcb77', 16);
      spawnCalligraphy(st.x, st.y - 0.14, '心香一瓣 · 礼敬十方');
      showToast(`已在「${scene.name}」敬香礼佛`);
      return;
    }

    if (st.type === 'muyu') {
      zenAudio.playWoodenFish(0.95);
      store.recordMuyu();
      onQuestProgress?.();
      spawnSparkBurst(st.x, st.y - 0.04, '#ecc878', 10);
      spawnCalligraphy(player.x, player.y - 0.15, store.getState().meritText || '功德 +1');
      return;
    }

    if (st.type === 'bell') {
      player.facing = st.faceDir || 'back';
      player.state = 'striking_bell';
      player.actionTimer = 0;
      player.actionDuration = 0.95;
      bellShockTimer = 1.6;
      zenAudio.playTempleBell(0.95);
      store.recordBell(`游寺于「${scene.name}」撞响梵钟`);
      onQuestProgress?.();
      floorRipples.push({ wx: st.x, wy: st.y, life: 1, maxR: 120, color: '#f0cf82' });
      spawnCalligraphy(st.x, st.y - 0.18, '闻钟声 · 烦恼轻');
      showToast('洪钟远震 · 烦恼渐轻');
      return;
    }

    if (st.type === 'sutra') {
      player.facing = st.faceDir || 'back';
      player.state = 'chanting';
      player.actionTimer = 0;
      player.actionDuration = 1.8;
      zenAudio.playPentatonicNote(Math.floor(Math.random() * 6), 0.8);
      store.recordSutraComplete('般若波罗蜜多心经');
      onQuestProgress?.();
      spawnCalligraphy(st.x, st.y - 0.15, '观自在菩萨 · 行深般若');
      showToast('已于青灯经案恭诵《心经》一遍');
      return;
    }

    if (st.type === 'lantern') {
      player.facing = st.faceDir || 'back';
      player.state = 'releasing_lantern';
      player.actionTimer = 0;
      player.actionDuration = 1.4;
      zenAudio.playWaterDrop();
      zenAudio.playPerfectBloom();
      store.addWish('愿心澄明自在，所行皆坦途', 'gold');
      worldLanterns.push({
        wx: st.x + (Math.random() - 0.5) * 0.16,
        wy: st.y - 0.08 - Math.random() * 0.08,
        driftX: (Math.random() - 0.5) * 0.008,
        phase: Math.random() * Math.PI * 2,
      });
      floorRipples.push({ wx: st.x, wy: st.y - 0.06, life: 1, maxR: 64, color: '#ffd584' });
      spawnCalligraphy(st.x, st.y - 0.14, '莲灯寄愿 · 随波清净');
      showToast('已于月下莲池放入一盏祈愿莲灯');
    }
  }

  function transitionToScene(targetId, customSpawn = null, { walkToCushion = false, silent = false } = {}) {
    if (!WORLD_SCENES[targetId]) return;
    if (player.state === 'meditating' || player.state === 'entering_sit') {
      flushMeditationProgress();
      medHudEl.hidden = true;
      hintEl.hidden = false;
    }

    const doSwap = () => {
      currentSceneId = targetId;
      const sc = getWorldScene(targetId);
      const sp = customSpawn || sc.spawn;
      const clamped = clampToWalkArea(sc, sp.x, sp.y);
      player.x = clamped.x;
      player.y = clamped.y;
      player.vx = 0;
      player.vy = 0;
      player.moveSpeed = 0;
      player.facing = sp.facing || 'right';
      player.dirX = player.facing === 'left' ? -1 : player.facing === 'right' ? 1 : 0;
      player.dirY = player.facing === 'back' ? -1 : player.facing === 'front' ? 1 : 0;
      player.state = 'idle';
      player.sitProgress = 0;
      player.bowProgress = 0;
      player.targetX = null;
      player.targetY = null;
      player.pendingAction = null;

      camera.panX = player.x;
      camera.panY = player.y;
      camera.zoom = 1.0;
      camera.targetZoom = 1.0;

      wisps.length = 0;
      floorRipples.length = 0;
      worldLanterns.length = 0;
      if (targetId === 'night') {
        for (let i = 0; i < 4; i += 1) {
          worldLanterns.push({
            wx: 0.28 + i * 0.14,
            wy: 0.56 + (i % 2) * 0.06,
            driftX: 0.004 * (i % 2 ? 1 : -1),
            phase: i * 1.4,
          });
        }
      }

      getSceneImage(targetId);
      store.recordRoomVisit(targetId);
      syncScenePills();
      roomNameEl.textContent = sc.name;
      roomSubEl.textContent = sc.subtitle;
      onSelectScene?.(targetId);
      onQuestProgress?.();
      updateContextActionButton();

      if (walkToCushion) {
        const cushion = (sc.stations || []).find((st) => st.type === 'cushion');
        if (cushion) {
          const nearStart = clampToWalkArea(sc, cushion.x - 0.14, cushion.y + 0.05);
          player.x = nearStart.x;
          player.y = nearStart.y;
          camera.panX = player.x;
          camera.panY = player.y;
          player.targetX = cushion.x;
          player.targetY = cushion.y;
          player.pendingAction = { kind: 'station', item: cushion };
        }
      }
    };

    if (silent || !isVisible) {
      doSwap();
      curtainAlpha = 0;
    } else {
      const targetMeta = getWorldScene(targetId);
      roomNameEl.textContent = targetMeta.name;
      roomSubEl.textContent = targetMeta.subtitle;
      zenAudio.playDoorTransition();
      pendingPortalSwap = doSwap;
      curtainAlpha = 0.02;
    }
  }

  function triggerPrimaryAction() {
    if (player.state === 'meditating' || player.state === 'entering_sit') {
      exitSitting();
      return;
    }
    const near = findNearestInteractable();
    if (near?.kind === 'station') {
      triggerStation(near.item);
    } else if (near?.kind === 'portal') {
      transitionToScene(near.item.targetScene, near.item.spawnAt);
    } else {
      enterSitting(null);
    }
  }

  function updateBreathingHUD(dtMs) {
    const mode = BREATH_MODES[breathModeIdx];
    sitElapsedSec += dtMs / 1000;
    medTimerEl.textContent = formatMMSS(sitElapsedSec);

    const minsPassed = Math.floor(sitElapsedSec / 60);
    if (minsPassed > recordedMinutesChunk) {
      recordedMinutesChunk = minsPassed;
      store.recordWorldMeditation(60, getWorldScene(currentSceneId).name);
      onQuestProgress?.();
    }

    if (!mode.phases) {
      breathLabelEl.textContent = '随息默坐 · 安住当下';
      return Math.sin(totalTimeSec * 0.9);
    }

    const [inhale, hold1, exhale, hold2] = mode.phases;
    const totalCycleMs = (inhale + hold1 + exhale + hold2) * 1000;
    breathClockMs = (breathClockMs + dtMs) % totalCycleMs;
    const tSec = breathClockMs / 1000;

    let phaseIdx = 0;
    let label = '吸气';
    let bScale = 0;

    if (tSec < inhale) {
      phaseIdx = 0;
      const p = tSec / inhale;
      bScale = -Math.cos(p * Math.PI);
      label = `缓慢吸气 · ${Math.ceil(inhale - tSec)}`;
    } else if (tSec < inhale + hold1) {
      phaseIdx = 1;
      bScale = 1;
      label = `轻柔屏息 · ${Math.ceil(inhale + hold1 - tSec)}`;
    } else if (tSec < inhale + hold1 + exhale) {
      phaseIdx = 2;
      const p = (tSec - inhale - hold1) / exhale;
      bScale = Math.cos(p * Math.PI);
      label = `悠长呼气 · ${Math.ceil(inhale + hold1 + exhale - tSec)}`;
    } else {
      phaseIdx = 3;
      bScale = -1;
      label = `止息片刻 · ${Math.ceil(inhale + hold1 + exhale + hold2 - tSec)}`;
    }

    if (phaseIdx !== lastBreathPhaseIdx) {
      lastBreathPhaseIdx = phaseIdx;
      if (phaseIdx === 0) {
        zenAudio.playBeadClick?.();
        floorRipples.push({ wx: player.x, wy: player.y, life: 1, maxR: 72, color: '#e6c274' });
      }
    }

    breathLabelEl.textContent = label;
    return bScale;
  }

  function stepSimulation(dtSec, nowMs) {
    totalTimeSec += dtSec;
    const scene = getWorldScene(currentSceneId);

    // Handle doorway curtain transition
    if (pendingPortalSwap) {
      curtainAlpha = Math.min(1, curtainAlpha + dtSec * 6.8);
      if (curtainAlpha >= 1) {
        const fn = pendingPortalSwap;
        pendingPortalSwap = null;
        fn();
      }
    } else if (curtainAlpha > 0) {
      curtainAlpha = Math.max(0, curtainAlpha - dtSec * 5.2);
    }

    if (altarSmokeBoostSec > 0) altarSmokeBoostSec = Math.max(0, altarSmokeBoostSec - dtSec);
    if (bellShockTimer > 0) bellShockTimer = Math.max(0, bellShockTimer - dtSec);

    // Keyboard / joystick directional input
    let inX = 0;
    let inY = 0;
    if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) inX -= 1;
    if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) inX += 1;
    if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) inY -= 1;
    if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) inY += 1;

    if (Math.abs(joystick.dx) > 0.08 || Math.abs(joystick.dy) > 0.08) {
      inX = joystick.dx;
      inY = joystick.dy;
    }

    const inputMag = Math.hypot(inX, inY);
    if (inputMag > 1) {
      inX /= inputMag;
      inY /= inputMag;
    }

    // Manual directional input cancels auto-walk and stands up from meditation cleanly
    if (inputMag > 0.12) {
      player.targetX = null;
      player.targetY = null;
      player.pendingAction = null;
      if (player.state === 'meditating' || player.state === 'entering_sit') {
        exitSitting();
      }
    }

    let breathScale = Math.sin(totalTimeSec * 1.4) * 0.4;

    // State machine updates
    if (player.state === 'entering_sit') {
      player.actionTimer += dtSec;
      const t = Math.min(1, player.actionTimer / Math.max(0.1, player.actionDuration));
      player.sitProgress = t;
      player.x += (player.sitAnchorX - player.x) * Math.min(1, dtSec * 8);
      player.y += (player.sitAnchorY - player.y) * Math.min(1, dtSec * 8);
      player.facing = player.sitFaceDir || 'back';
      if (t >= 1) {
        player.state = 'meditating';
        player.sitProgress = 1;
        medHudEl.hidden = false;
        hintEl.hidden = true;
        zenAudio.playYinqing();
        floorRipples.push({ wx: player.x, wy: player.y, life: 1, maxR: 76, color: '#f0cf7d' });
      }
    } else if (player.state === 'meditating') {
      player.sitProgress = 1;
      player.facing = player.sitFaceDir || 'back';
      breathScale = updateBreathingHUD(dtSec * 1000);

      if (sitElapsedSec >= nextPhraseAtSec) {
        nextPhraseAtSec += 12;
        const phrase = ZEN_PHRASES[Math.floor(Math.random() * ZEN_PHRASES.length)];
        spawnCalligraphy(player.x, player.y - 0.18, phrase);
      }
      if (sitElapsedSec >= nextWispAtSec && wisps.length < 3) {
        nextWispAtSec += 9;
        wisps.push({
          id: Math.random(),
          wx: clampToWalkArea(scene, 0.28 + Math.random() * 0.44, 0.72).x,
          wy: 0.46 + Math.random() * 0.18,
          vx: (Math.random() - 0.5) * 0.02,
          phase: Math.random() * Math.PI * 2,
          word: DISTRACTION_WORDS[Math.floor(Math.random() * DISTRACTION_WORDS.length)],
        });
      }
    } else if (player.state === 'standing_up') {
      player.actionTimer += dtSec;
      const t = Math.min(1, player.actionTimer / Math.max(0.1, player.actionDuration));
      player.sitProgress = 1 - t;
      if (t >= 1) {
        player.sitProgress = 0;
        player.state = 'idle';
      }
    } else if (
      player.state === 'bowing' ||
      player.state === 'striking_bell' ||
      player.state === 'chanting' ||
      player.state === 'releasing_lantern'
    ) {
      player.actionTimer += dtSec;
      const t = Math.min(1, player.actionTimer / Math.max(0.1, player.actionDuration));
      player.actionPhase = t;
      if (player.state === 'bowing') {
        player.bowProgress = t < 0.3 ? t / 0.3 : t > 0.72 ? (1 - t) / 0.28 : 1;
      }
      if (t >= 1) {
        player.bowProgress = 0;
        player.actionPhase = 0;
        player.state = 'idle';
      }
    } else {
      // Walking / Idle state
      let desiredVX = 0;
      let desiredVY = 0;
      const walkSpeedX = 0.25;
      const walkSpeedY = 0.145; // foreshortened vertical perspective
      let triggeredAction = false;

      if (inputMag > 0.1) {
        desiredVX = inX * walkSpeedX;
        desiredVY = inY * walkSpeedY;
      } else if (player.targetX !== null && player.targetY !== null) {
        const dx = player.targetX - player.x;
        const dy = player.targetY - player.y;
        const dist = Math.hypot(dx, dy * 1.65);
        if (dist <= 0.030) {
          player.x = player.targetX;
          player.y = player.targetY;
          player.vx = 0;
          player.vy = 0;
          player.moveSpeed = 0;
          player.targetX = null;
          player.targetY = null;
          const act = player.pendingAction;
          player.pendingAction = null;
          if (act?.kind === 'station') {
            triggerStation(act.item);
            triggeredAction = true;
          } else if (act?.kind === 'portal') {
            transitionToScene(act.item.targetScene, act.item.spawnAt);
            triggeredAction = true;
          }
        } else {
          const dirN = Math.hypot(dx, dy);
          const speedRamp = Math.max(0.48, Math.min(1, dist / 0.06));
          desiredVX = (dx / dirN) * walkSpeedX * speedRamp;
          desiredVY = (dy / dirN) * walkSpeedY * speedRamp;
        }
      }

      if (!triggeredAction) {
        const damp = 1 - Math.exp(-12 * dtSec);
        player.vx += (desiredVX - player.vx) * damp;
        player.vy += (desiredVY - player.vy) * damp;

        const nextPos = clampToWalkArea(scene, player.x + player.vx * dtSec, player.y + player.vy * dtSec);
        player.x = nextPos.x;
        player.y = nextPos.y;

        const speedVal = Math.hypot(player.vx / walkSpeedX, player.vy / walkSpeedY);
        player.moveSpeed = Math.min(1, speedVal);

        if (player.moveSpeed > 0.08) {
          player.state = 'walk';
          player.walkPhase += dtSec * (4.4 + player.moveSpeed * 5.2);
          const stepBucket = Math.floor(player.walkPhase / Math.PI);
          if (stepBucket !== player.lastStepHalfPi) {
            player.lastStepHalfPi = stepBucket;
            zenAudio.playFootstep(scene.lighting?.surface || 'wood');
            if (scene.id === 'bamboo' || scene.id === 'night') {
              floorRipples.push({ wx: player.x, wy: player.y, life: 0.75, maxR: 26, color: 'rgba(205,232,224,0.45)' });
            }
          }

          // Smooth orientation assignment
          if (Math.abs(player.vx) > Math.abs(player.vy) * 1.15) {
            player.facing = player.vx < 0 ? 'left' : 'right';
          } else {
            player.facing = player.vy < 0 ? 'back' : 'front';
          }
          player.dirX = player.vx;
          player.dirY = player.vy;
        } else {
          player.state = 'idle';
        }

        // Check automatic portal trigger if walking cleanly onto portal without pressing click target
        if (inputMag > 0.1 && !pendingPortalSwap && curtainAlpha === 0) {
          for (const pt of scene.portals || []) {
            if (Math.hypot(player.x - pt.x, (player.y - pt.y) * 1.5) < pt.radius * 0.78) {
              transitionToScene(pt.targetScene, pt.spawnAt);
              break;
            }
          }
        }
      }
    }

    // Cloth drag spring lag
    const clothTargetX = -player.vx * 36;
    const clothTargetY = -player.vy * 18;
    const clothLerp = 1 - Math.exp(-9 * dtSec);
    player.clothLagX += (clothTargetX - player.clothLagX) * clothLerp;
    player.clothLagY += (clothTargetY - player.clothLagY) * clothLerp;

    // Smooth camera pan & zoom toward character
    const camLerp = 1 - Math.exp(-5.5 * dtSec);
    camera.panX += (player.x - camera.panX) * camLerp;
    camera.panY += (player.y - camera.panY) * camLerp;
    camera.zoom += (camera.targetZoom - camera.zoom) * (1 - Math.exp(-4 * dtSec));

    // Ambient world updates
    for (const m of ambientMotes) {
      m.x += m.vx * dtSec;
      m.y += m.vy * dtSec;
      if (m.y < 0) {
        m.y = 1;
        m.x = Math.random();
      }
      if (m.x < 0) m.x = 1;
      if (m.x > 1) m.x = 0;
    }

    for (let i = floorRipples.length - 1; i >= 0; i -= 1) {
      floorRipples[i].life -= dtSec * 1.1;
      if (floorRipples[i].life <= 0) floorRipples.splice(i, 1);
    }

    for (let i = sparkles.length - 1; i >= 0; i -= 1) {
      const sp = sparkles[i];
      sp.wx += sp.vx * dtSec;
      sp.wy += sp.vy * dtSec;
      sp.life -= dtSec * 1.15;
      if (sp.life <= 0) sparkles.splice(i, 1);
    }

    for (let i = floatingWords.length - 1; i >= 0; i -= 1) {
      const fw = floatingWords[i];
      fw.wy -= dtSec * 0.045;
      fw.life -= dtSec * 0.45;
      if (fw.life <= 0) floatingWords.splice(i, 1);
    }

    for (let i = wisps.length - 1; i >= 0; i -= 1) {
      const wp = wisps[i];
      wp.wx += wp.vx * dtSec;
      wp.wy += Math.sin(totalTimeSec * 1.3 + wp.phase) * 0.008 * dtSec;
      if (wp.wx < 0.12 || wp.wx > 0.88) wp.vx *= -1;
    }

    for (const lt of worldLanterns) {
      lt.wx += lt.driftX * dtSec;
      if (lt.wx < 0.18 || lt.wx > 0.84) lt.driftX *= -1;
    }

    updateContextActionButton();
    return breathScale;
  }

  function drawWovenCushion(sx, sy, depthScale, nearHighlight, isStone = false) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(depthScale, depthScale);

    if (nearHighlight) {
      const pulse = 0.55 + 0.3 * Math.sin(totalTimeSec * 3.2);
      ctx.strokeStyle = `rgba(242, 204, 120, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 2, 34, 13.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Contact shadow
    ctx.fillStyle = 'rgba(10, 8, 6, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 28, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isStone) {
      // Flat moss stone + cloth pad
      ctx.fillStyle = '#474c47';
      ctx.beginPath();
      ctx.ellipse(0, 1, 29, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c5548';
      ctx.beginPath();
      ctx.ellipse(0, -1, 21, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Woven straw base rim + crimson/gold brocade meditation cushion (蒲团)
      const rimGrad = ctx.createLinearGradient(-26, 0, 26, 0);
      rimGrad.addColorStop(0, '#6e4e2a');
      rimGrad.addColorStop(0.5, '#b89458');
      rimGrad.addColorStop(1, '#5c3f20');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.ellipse(0, 1, 27, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      const topGrad = ctx.createRadialGradient(-4, -2, 2, 0, -1, 24);
      topGrad.addColorStop(0, '#c8a76d');
      topGrad.addColorStop(0.62, '#997542');
      topGrad.addColorStop(1, '#6c4927');
      ctx.fillStyle = topGrad;
      ctx.beginPath();
      ctx.ellipse(0, -1.5, 24, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Woven reed concentric rings
      ctx.strokeStyle = 'rgba(252, 238, 206, 0.28)';
      ctx.lineWidth = 0.85;
      [17, 11].forEach((r) => {
        ctx.beginPath();
        ctx.ellipse(0, -1.5, r, r * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
    }

    ctx.restore();
  }

  function drawStationProp(st, proj, isHighlighted) {
    const { sx, sy } = worldToScreen(st.x, st.y, proj);
    const sc = getDepthScale(getWorldScene(currentSceneId), st.y);

    if (st.propVisual === 'cushion' || st.propVisual === 'stone-cushion') {
      drawWovenCushion(sx, sy, sc, isHighlighted, st.propVisual === 'stone-cushion');
      return;
    }

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(sc, sc);

    if (isHighlighted) {
      ctx.strokeStyle = 'rgba(244, 206, 122, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 2, 24, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (st.propVisual === 'incense-altar') {
      // Subtle amber censer ember & curling smoke above floor mark
      const smokeRate = altarSmokeBoostSec > 0 ? 1.7 : 0.7;
      for (let i = 0; i < 4; i += 1) {
        const lift = ((totalTimeSec * 22 * smokeRate + i * 18) % 66);
        const alpha = (1 - lift / 66) * (altarSmokeBoostSec > 0 ? 0.42 : 0.2);
        ctx.fillStyle = `rgba(232, 224, 208, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(Math.sin(totalTimeSec * 2 + i) * 6, -34 - lift, 3 + lift * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 134, 62, 0.72)';
      ctx.beginPath();
      ctx.arc(0, -28, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (st.propVisual === 'muyu-stand') {
      // Warm lacquer cushion + small wooden fish silhouette
      ctx.fillStyle = 'rgba(14, 10, 8, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 3, 18, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8b2f24';
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9a6432';
      ctx.beginPath();
      ctx.ellipse(0, -7, 11, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (st.propVisual === 'tea-table') {
      // Subtle tea steam curls
      for (let i = 0; i < 3; i += 1) {
        const lift = ((totalTimeSec * 15 + i * 14) % 40);
        const alpha = (1 - lift / 40) * 0.22;
        ctx.fillStyle = `rgba(244, 240, 232, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(Math.sin(totalTimeSec + i) * 4, -18 - lift, 2.5 + lift * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function renderFrame(breathScale) {
    if (!viewWidth || !viewHeight) return;
    const scene = getWorldScene(currentSceneId);
    const proj = computeProjection();

    ctx.clearRect(0, 0, viewWidth, viewHeight);

    // 1. Background photorealistic scene (or gradient fallback while loading)
    const imgEntry = getSceneImage(currentSceneId);
    if (imgEntry.ready && imgEntry.img.naturalWidth > 0) {
      ctx.drawImage(imgEntry.img, proj.offsetX, proj.offsetY, proj.drawW, proj.drawH);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, viewHeight);
      bg.addColorStop(0, scene.lighting?.haze || '#201a14');
      bg.addColorStop(1, '#0e0c09');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, viewWidth, viewHeight);
    }

    // Subtle bell shock ring
    if (bellShockTimer > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(246, 212, 134, ${(bellShockTimer / 1.6) * 0.35})`;
      ctx.lineWidth = 3;
      const rad = (1.6 - bellShockTimer) * 260;
      ctx.beginPath();
      ctx.arc(viewWidth * 0.5, viewHeight * 0.34, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Ambient floating candlelight/moonlight motes
    ctx.save();
    for (const m of ambientMotes) {
      const pulse = 0.25 + 0.2 * Math.sin(totalTimeSec * 2 + m.phase);
      ctx.fillStyle = scene.id === 'night' || scene.id === 'snow-temple'
        ? `rgba(218, 236, 255, ${pulse.toFixed(2)})`
        : `rgba(252, 224, 158, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(m.x * viewWidth, m.y * viewHeight, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Floating night pond lanterns
    if (currentSceneId === 'night') {
      for (const lt of worldLanterns) {
        const { sx, sy } = worldToScreen(lt.wx, lt.wy, proj);
        const bob = Math.sin(totalTimeSec * 1.8 + lt.phase) * 2.5;
        ctx.save();
        const g = ctx.createRadialGradient(sx, sy + bob, 2, sx, sy + bob, 20);
        g.addColorStop(0, '#ffe8a8');
        g.addColorStop(0.5, 'rgba(242, 178, 72, 0.45)');
        g.addColorStop(1, 'rgba(242, 178, 72, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy + bob, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd57e';
        ctx.beginPath();
        ctx.ellipse(sx, sy + bob, 6, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 3. Floor ripples (footsteps, click targets, breath waves)
    for (const rp of floorRipples) {
      const { sx, sy } = worldToScreen(rp.wx, rp.wy, proj);
      const r = (1 - rp.life) * rp.maxR + 10;
      ctx.save();
      ctx.globalAlpha = Math.max(0, rp.life * 0.72);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Doorway portal markers (glowing lantern step & warm plaque)
    const nearObj = findNearestInteractable();
    for (const pt of scene.portals || []) {
      const { sx, sy } = worldToScreen(pt.x, pt.y, proj);
      const isActive = nearObj?.kind === 'portal' && nearObj.item.id === pt.id || hoveredHit?.id === pt.id;
      const pulse = 0.55 + 0.3 * Math.sin(totalTimeSec * 2.4);

      ctx.save();
      const beacon = ctx.createRadialGradient(sx, sy, 2, sx, sy, 18);
      beacon.addColorStop(0, `rgba(248, 212, 134, ${(isActive ? 0.85 : pulse * 0.6).toFixed(2)})`);
      beacon.addColorStop(1, 'rgba(248, 212, 134, 0)');
      ctx.fillStyle = beacon;
      ctx.beginPath();
      ctx.arc(sx, sy, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '500 11px "Noto Serif SC", serif';
      const w = ctx.measureText(pt.label).width + 14;
      ctx.fillStyle = isActive ? 'rgba(42, 29, 16, 0.88)' : 'rgba(18, 14, 10, 0.72)';
      ctx.beginPath();
      ctx.roundRect(sx - w * 0.5, sy - 26, w, 20, 10);
      ctx.fill();
      ctx.strokeStyle = isActive ? '#e9c06e' : 'rgba(218, 182, 110, 0.38)';
      ctx.lineWidth = isActive ? 1.2 : 0.8;
      ctx.stroke();
      ctx.fillStyle = isActive ? '#ffebc0' : '#eadbc0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pt.label, sx, sy - 16);
      ctx.restore();
    }

    // 5. Y-Sorted Stations & Practitioner Rendering (accurate 2.5D depth layering)
    const drawList = [];
    for (const st of scene.stations || []) {
      const highlighted =
        (nearObj?.kind === 'station' && nearObj.item.id === st.id) || hoveredHit?.id === st.id;
      drawList.push({
        y: st.y - 0.004, // Cushion draws right underneath seated practitioner at same y
        render: () => drawStationProp(st, proj, highlighted),
      });
    }

    const sState = store.getState();
    const playerPos = worldToScreen(player.x, player.y, proj);
    const charScale =
      getDepthScale(scene, player.y) *
      (Math.min(viewWidth, viewHeight) / 480) *
      camera.zoom;

    drawList.push({
      y: player.y,
      render: () => {
        drawPractitioner(ctx, {
          x: playerPos.sx,
          y: playerPos.sy,
          scale: Math.max(0.62, Math.min(1.42, charScale)),
          style: sState.avatarStyle || 'scholar',
          name: sState.avatarName || '清风居士',
          facing: player.facing,
          dirX: player.dirX,
          dirY: player.dirY,
          state: player.state,
          walkPhase: player.walkPhase,
          moveSpeed: player.moveSpeed,
          sitProgress: player.sitProgress,
          bowProgress: player.bowProgress,
          actionPhase: player.actionPhase,
          breathScale,
          clothLagX: player.clothLagX,
          clothLagY: player.clothLagY,
          lighting: scene.lighting,
          timeSec: totalTimeSec,
        });
      },
    });

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.render();

    // Floating station labels above nearby stations (hidden while meditating so seated posture stays serene)
    if (player.state !== 'meditating' && player.state !== 'entering_sit') {
      for (const st of scene.stations || []) {
        const highlighted =
          (nearObj?.kind === 'station' && nearObj.item.id === st.id) || hoveredHit?.id === st.id;
        if (!highlighted) continue;
        const { sx, sy } = worldToScreen(st.x, st.y, proj);
        ctx.save();
        ctx.font = '500 11.5px "Noto Serif SC", serif';
        const labelTxt = `${st.label} · ${st.actionLabel}`;
        const w = ctx.measureText(labelTxt).width + 16;
        ctx.fillStyle = 'rgba(26, 18, 12, 0.86)';
        ctx.beginPath();
        ctx.roundRect(sx - w * 0.5, sy - 42, w, 22, 11);
        ctx.fill();
        ctx.strokeStyle = '#e7be6a';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffecc4';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelTxt, sx, sy - 31);
        ctx.restore();
      }
    }

    // 6. Meditation Ink Distraction Wisps (tappable during meditation)
    for (const wp of wisps) {
      const { sx, sy } = worldToScreen(wp.wx, wp.wy, proj);
      ctx.save();
      const g = ctx.createRadialGradient(sx, sy, 3, sx, sy, 22);
      g.addColorStop(0, 'rgba(62, 56, 52, 0.92)');
      g.addColorStop(0.7, 'rgba(28, 24, 22, 0.82)');
      g.addColorStop(1, 'rgba(28, 24, 22, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(218, 182, 112, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#efe5d2';
      ctx.font = '500 12px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(wp.word, sx, sy);
      ctx.restore();
    }

    // 7. Golden Sparkles & Floating Calligraphic Verses
    for (const sp of sparkles) {
      const { sx, sy } = worldToScreen(sp.wx, sp.wy, proj);
      ctx.save();
      ctx.globalAlpha = Math.max(0, sp.life);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sx, sy, sp.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const fw of floatingWords) {
      const { sx, sy } = worldToScreen(fw.wx, fw.wy, proj);
      ctx.save();
      ctx.globalAlpha = Math.max(0, fw.life);
      ctx.fillStyle = fw.color;
      ctx.font = '500 15px "Ma Shan Zheng", "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 8;
      ctx.fillText(fw.text, sx, sy);
      ctx.restore();
    }

    // 8. Smooth dark-ink doorway curtain overlay
    if (curtainAlpha > 0.01) {
      ctx.fillStyle = `rgba(14, 11, 8, ${Math.min(1, curtainAlpha).toFixed(2)})`;
      ctx.fillRect(0, 0, viewWidth, viewHeight);
    }
  }

  function loop(nowMs) {
    if (!isVisible) return;
    if (!lastFrameMs) lastFrameMs = nowMs;
    const dtSec = Math.min(0.05, Math.max(0.004, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    const breathScale = stepSimulation(dtSec, nowMs);
    renderFrame(breathScale);

    rafId = window.requestAnimationFrame(loop);
  }

  function startLoop() {
    stopLoop();
    lastFrameMs = 0;
    rafId = window.requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // Hit testing & Pointer click-to-walk on canvas
  function hitTestScene(wx, wy) {
    const scene = getWorldScene(currentSceneId);
    for (const st of scene.stations || []) {
      if (Math.hypot(wx - st.x, (wy - st.y) * 1.45) <= 0.068) {
        return { kind: 'station', item: st, id: st.id };
      }
    }
    for (const pt of scene.portals || []) {
      if (Math.hypot(wx - pt.x, (wy - pt.y) * 1.45) <= 0.072) {
        return { kind: 'portal', item: pt, id: pt.id };
      }
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    zenAudio.unlock();
    if (!avatarPopover.hidden) avatarPopover.hidden = true;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const proj = computeProjection();

    // First check tapping distraction ink wisps while meditating
    if (player.state === 'meditating' && wisps.length > 0) {
      for (let i = wisps.length - 1; i >= 0; i -= 1) {
        const wpos = worldToScreen(wisps[i].wx, wisps[i].wy, proj);
        if (Math.hypot(sx - wpos.sx, sy - wpos.sy) <= 28) {
          const popped = wisps.splice(i, 1)[0];
          zenAudio.playPentatonicNote(3, 0.8);
          spawnSparkBurst(popped.wx, popped.wy, '#f4d482', 14);
          spawnCalligraphy(popped.wx, popped.wy - 0.05, '一念释然');
          return;
        }
      }
    }

    const { wx, wy } = screenToWorld(sx, sy, proj);
    const hit = hitTestScene(wx, wy);

    if (player.state === 'meditating' || player.state === 'entering_sit') {
      exitSitting();
    }

    const scene = getWorldScene(currentSceneId);
    if (hit) {
      const clamped = clampToWalkArea(scene, hit.item.x, hit.item.y);
      player.targetX = clamped.x;
      player.targetY = clamped.y;
      player.pendingAction = { kind: hit.kind, item: hit.item };
      floorRipples.push({ wx: clamped.x, wy: clamped.y, life: 1, maxR: 36, color: '#f2ce78' });
    } else {
      const clamped = clampToWalkArea(scene, wx, wy);
      player.targetX = clamped.x;
      player.targetY = clamped.y;
      player.pendingAction = null;
      floorRipples.push({ wx: clamped.x, wy: clamped.y, life: 0.9, maxR: 28, color: 'rgba(232, 198, 128, 0.72)' });
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const proj = computeProjection();
    const { wx, wy } = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, proj);
    hoveredHit = hitTestScene(wx, wy);
  });

  // Virtual Joystick pointer interaction (Touch H5 & Mouse Desktop)
  function updateJoystickFromEvent(e) {
    const rect = joyEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    joystick.dx = dx / maxR;
    joystick.dy = dy / maxR;
    joyNubEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  }

  joyEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    zenAudio.unlock();
    joystick.active = true;
    joystick.pointerId = e.pointerId;
    joyEl.setPointerCapture?.(e.pointerId);
    updateJoystickFromEvent(e);
  });

  joyEl.addEventListener('pointermove', (e) => {
    if (!joystick.active || e.pointerId !== joystick.pointerId) return;
    updateJoystickFromEvent(e);
  });

  const resetJoystick = (e) => {
    if (e && joystick.pointerId !== null && e.pointerId !== joystick.pointerId) return;
    joystick.active = false;
    joystick.pointerId = null;
    joystick.dx = 0;
    joystick.dy = 0;
    joyNubEl.style.transform = 'translate(0px, 0px)';
  };
  joyEl.addEventListener('pointerup', resetJoystick);
  joyEl.addEventListener('pointercancel', resetJoystick);

  // Scene Map Bar clicks
  sceneBarEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-world-scene]');
    if (!btn) return;
    const targetId = btn.dataset.worldScene;
    if (targetId && targetId !== currentSceneId) {
      transitionToScene(targetId);
    }
  });

  // Action & Meditation HUD buttons
  actionBtn.addEventListener('click', triggerPrimaryAction);
  standBtn.addEventListener('click', exitSitting);
  worldMuyuBtn.addEventListener('click', () => {
    zenAudio.unlock();
    zenAudio.playWoodenFish(0.95);
    store.recordMuyu();
    onQuestProgress?.();
    spawnSparkBurst(player.x, player.y - 0.08, '#f0cd76', 10);
    spawnCalligraphy(player.x, player.y - 0.2, store.getState().meritText || '功德 +1');
  });

  breathModeBtn.addEventListener('click', () => {
    breathModeIdx = (breathModeIdx + 1) % BREATH_MODES.length;
    breathModeBtn.textContent = BREATH_MODES[breathModeIdx].label;
    breathClockMs = 0;
    lastBreathPhaseIdx = -1;
  });

  // Avatar customization popover
  avatarBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = avatarPopover.hidden;
    if (open) syncAvatarPopoverUI();
    avatarPopover.hidden = !open;
    avatarBtn.setAttribute('aria-expanded', String(open));
  });

  avatarCloseBtn.addEventListener('click', () => {
    avatarPopover.hidden = true;
    avatarBtn.setAttribute('aria-expanded', 'false');
  });

  avatarStyleCards.forEach((card) => {
    card.addEventListener('click', () => {
      draftStyle = card.dataset.avatarStyle;
      avatarStyleCards.forEach((c) => c.classList.toggle('is-active', c === card));
    });
  });

  avatarSaveBtn.addEventListener('click', () => {
    store.setAvatarProfile({
      name: avatarNameInput.value,
      style: draftStyle,
    });
    avatarPopover.hidden = true;
    avatarBtn.setAttribute('aria-expanded', 'false');
    showToast(`化身已更易为「${AVATAR_STYLES[draftStyle].name} · ${store.getState().avatarName}」`);
  });

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resizeCanvas()) : null;
  ro?.observe(stageEl);

  // Sync initial UI state
  syncScenePills();
  syncAvatarPopoverUI();
  updateContextActionButton();
  resizeCanvas();

  return {
    getCurrentSceneId() {
      return currentSceneId;
    },
    goToScene(sceneId, { walkToCushion = false, silent = false } = {}) {
      transitionToScene(sceneId, null, { walkToCushion, silent });
    },
    handleKey(e) {
      const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
      if (moveKeys.includes(e.code)) {
        e.preventDefault();
        zenAudio.unlock();
        keysDown.add(e.code);
        return true;
      }
      if (e.code === 'KeyE') {
        e.preventDefault();
        triggerPrimaryAction();
        return true;
      }
      return false;
    },
    handleKeyUp(e) {
      keysDown.delete(e.code);
    },
    handleSpace() {
      triggerPrimaryAction();
    },
    handleEscape() {
      if (!avatarPopover.hidden) {
        avatarPopover.hidden = true;
        avatarBtn.setAttribute('aria-expanded', 'false');
        return true;
      }
      if (player.state === 'meditating' || player.state === 'entering_sit') {
        exitSitting();
        return true;
      }
      return false;
    },
    clearKeys() {
      keysDown.clear();
      resetJoystick();
    },
    onShow() {
      isVisible = true;
      resizeCanvas();
      syncScenePills();
      startLoop();
    },
    onHide() {
      isVisible = false;
      keysDown.clear();
      resetJoystick();
      if (player.state === 'meditating' || player.state === 'entering_sit') {
        flushMeditationProgress();
      }
      stopLoop();
    },
  };
}
