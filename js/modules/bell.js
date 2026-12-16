/**
 * Bell Sanctuary Module (撞钟法器: 实景物理古刹梵钟 · 文物木鱼 · 西藏颂钵)
 */

import { zenAudio } from '../audio.js';
import { store } from '../store.js';

const BELL_QUOTES = [
  '闻钟声 · 烦恼轻',
  '智慧长 · 菩提生',
  '一念清净 · 万象皆如',
  '姑苏城外 · 夜半钟声',
  '心安之处 · 即是归途',
  '晨钟暮鼓 · 醒梦惊尘',
];

const MERIT_PRESETS = ['功德 +1', '烦恼 -1', '心平气和', '福慧双增', '自在安然'];

// Exact measured proportions of cleaned assets/prop-bell.webp (540x967)
const BELL_ASPECT = 540 / 967;
const BELL_PIVOT_X_NORM = 0.548;
const BELL_PIVOT_Y_NORM = 0.038;
const BELL_STRIKE_X_NORM = 0.911;
const BELL_STRIKE_Y_NORM = 0.740;

// Exact measured proportions of assets/prop-ram.webp (560x132)
const RAM_ASPECT = 560 / 132;
const RAM_TIP_X_NORM = 0.0375;
const RAM_CENTER_Y_NORM = 0.5758;
const RAM_RING_L_X = 0.2589;
const RAM_RING_L_Y = 0.2697;
const RAM_RING_R_X = 0.7589;
const RAM_RING_R_Y = 0.2902;
const RAM_PULL_X = 0.973;

export function initBellModule(container, opts = {}) {
  const { onContextChange, onSelectScene, onOpenGallery } = opts;
  let activeTool = 'bell'; // 'bell' | 'muyu' | 'bowl'

  // Shared ripple canvas for Muyu & Singing Bowl
  let ripples = [];
  let rippleRaf = 0;

  // Auto-tap wooden fish timer
  let autoTapOn = false;
  let autoBpm = 72;
  let autoTapTimer = null;

  // Singing bowl rub state
  let isRubbing = false;

  container.innerHTML = `
    <div class="sanctuary-header">
      <div class="segmented-control" role="tablist" aria-label="法器切换">
        <button type="button" class="seg-btn is-active" data-tool="bell" id="tool-tab-bell">古刹梵钟</button>
        <button type="button" class="seg-btn" data-tool="muyu" id="tool-tab-muyu">静心木鱼</button>
        <button type="button" class="seg-btn" data-tool="bowl" id="tool-tab-bowl">西藏颂钵</button>
      </div>
      <p class="sanctuary-quote" id="bell-sanctuary-quote">闻钟声，烦恼轻，智慧长，菩提生</p>
    </div>

    <div class="zen-panel is-scenic instrument-stage" id="bell-stage-panel">
      <canvas class="instrument-canvas" id="instrument-ripple-canvas"></canvas>
      <div class="float-layer" id="instrument-float-layer"></div>

      <!-- 1. PHOTOREALISTIC 1664 BRONZE TEMPLE BELL + PENDULUM STRIKER -->
      <div class="instrument-body" id="panel-bell">
        <div class="bell-assembly" id="bell-hit-area">
          <canvas class="bell-physics-canvas" id="bell-physics-canvas" role="button" tabindex="0" aria-label="古刹梵钟：轻触敲钟，或向右拖拽撞木蓄力敲响"></canvas>
          <div class="ram-tension-bar" id="ram-tension-bar" aria-hidden="true">
            <div class="ram-tension-fill" id="ram-tension-fill"></div>
          </div>
        </div>

        <div class="instrument-controls">
          <div class="counter-badge">今日撞钟 <strong id="bell-count-num">0</strong> 声</div>
          <button type="button" class="pill-btn is-primary" id="bell-strike-btn">敲响梵钟</button>
        </div>
        <p class="instrument-hint">轻触钟身或撞木即可敲钟 · 也可向右拖拽撞木蓄力后松手</p>
      </div>

      <!-- 2. REAL MUSEUM ANTIQUE WOODEN FISH (静心木鱼) -->
      <div class="instrument-body" id="panel-muyu" hidden>
        <div class="muyu-assembly" id="muyu-hit-area" role="button" tabindex="0" aria-label="敲击静心木鱼">
          <div class="muyu-real-stage">
            <div class="muyu-velvet-cushion" aria-hidden="true"></div>
            <img src="./assets/prop-muyu.webp" id="muyu-real-img" class="muyu-real-img" alt="古雕樟木木鱼" draggable="false" />
            <svg class="muyu-mallet-svg" viewBox="0 0 120 110" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <defs>
                <linearGradient id="malletStick" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#a56e40" />
                  <stop offset="100%" stop-color="#532d14" />
                </linearGradient>
                <radialGradient id="malletHead" cx="35%" cy="35%" r="65%">
                  <stop offset="0%" stop-color="#eddcc0" />
                  <stop offset="70%" stop-color="#bfa378" />
                  <stop offset="100%" stop-color="#7c6340" />
                </radialGradient>
              </defs>
              <g id="muyu-mallet-group">
                <line x1="28" y1="86" x2="108" y2="18" stroke="url(#malletStick)" stroke-width="8" stroke-linecap="round" />
                <circle cx="24" cy="90" r="14" fill="url(#malletHead)" stroke="#8b7049" stroke-width="1.2" />
              </g>
            </svg>
          </div>
        </div>

        <div class="instrument-controls">
          <div class="counter-badge">木鱼功德 <strong id="muyu-count-num">0</strong> 声</div>
          <button type="button" class="pill-btn" id="muyu-text-cycle">飘字：<span id="muyu-text-label">功德 +1</span></button>
          <input type="text" class="merit-input-chip" id="muyu-custom-input" maxlength="10" placeholder="自定义飘字" aria-label="自定义木鱼飘字" />
          <button type="button" class="pill-btn" id="muyu-auto-btn">自动敲击：关</button>
          <div class="bpm-slider-wrap">
            <span>节奏</span>
            <input type="range" class="zen-range" id="muyu-bpm-range" min="40" max="140" value="72" aria-label="自动敲击速度" />
            <span id="muyu-bpm-val">72</span>
          </div>
        </div>
        <p class="instrument-hint">轻触木鱼修行 · 可自定义祈愿飘字与自动定速跟诵</p>
      </div>

      <!-- 3. TIBETAN SINGING BOWL (西藏颂钵) -->
      <div class="instrument-body" id="panel-bowl" hidden>
        <div class="bowl-assembly" id="bowl-hit-area" role="button" tabindex="0" aria-label="轻敲西藏颂钵，或长按钵沿持续磨钵泛音">
          <svg class="bowl-svg" viewBox="0 0 360 290" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="hammeredBrass" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#4e3d21" />
                <stop offset="28%" stop-color="#b9934f" />
                <stop offset="52%" stop-color="#ebca84" />
                <stop offset="76%" stop-color="#9e7b3f" />
                <stop offset="100%" stop-color="#423319" />
              </linearGradient>
              <radialGradient id="bowlInside" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stop-color="#2c2112" />
                <stop offset="72%" stop-color="#70572c" />
                <stop offset="100%" stop-color="#d4b16b" />
              </radialGradient>
            </defs>

            <ellipse cx="180" cy="242" rx="92" ry="20" fill="rgba(0,0,0,0.42)" />
            <ellipse cx="180" cy="236" rx="84" ry="18" fill="#5e2a23" stroke="#a67c46" stroke-width="1.5" />

            <g id="bowl-body-group">
              <path d="M68 124 C70 202, 114 238, 180 238 C246 238, 290 202, 292 124 Z"
                    fill="url(#hammeredBrass)" stroke="#dfc07c" stroke-width="1.4" />
              <ellipse cx="180" cy="124" rx="112" ry="26" fill="url(#bowlInside)" stroke="#eccd86" stroke-width="2.5" />
              <ellipse cx="180" cy="124" rx="94" ry="18" fill="none" stroke="rgba(255, 232, 184, 0.3)" stroke-width="1" />
              <ellipse cx="180" cy="124" rx="68" ry="11" fill="none" stroke="rgba(255, 232, 184, 0.16)" stroke-width="1" />
              <path d="M96 168 Q180 184 264 168" fill="none" stroke="rgba(255, 234, 185, 0.25)" stroke-width="1.5" />
            </g>

            <g transform="translate(274, 84) rotate(24)">
              <rect x="-8" y="0" width="16" height="88" rx="6" fill="#4f3320" stroke="#9e7b52" stroke-width="1" />
              <rect x="-9" y="0" width="18" height="34" rx="6" fill="#2d1e15" />
            </g>
          </svg>
        </div>

        <div class="instrument-controls">
          <div class="counter-badge">敲钵聆音 <strong id="bowl-count-num">0</strong> 声</div>
          <button type="button" class="pill-btn is-primary" id="bowl-strike-btn">轻敲颂钵</button>
          <button type="button" class="pill-btn" id="bowl-rub-btn">长按磨钵泛音</button>
        </div>
        <p class="instrument-hint">轻触颂钵鸣响 · 长按颂钵或“磨钵泛音”可听持续共鸣</p>
      </div>

      <div id="bell-scene-strip"></div>
    </div>
  `;

  // DOM References
  const quoteEl = container.querySelector('#bell-sanctuary-quote');
  const stagePanel = container.querySelector('#bell-stage-panel');
  const rippleCanvas = container.querySelector('#instrument-ripple-canvas');
  const floatLayer = container.querySelector('#instrument-float-layer');
  const rippleCtx = rippleCanvas.getContext('2d');

  const panels = {
    bell: container.querySelector('#panel-bell'),
    muyu: container.querySelector('#panel-muyu'),
    bowl: container.querySelector('#panel-bowl'),
  };
  const toolTabs = container.querySelectorAll('[data-tool]');

  // Bell Physics Canvas Elements
  const bellCanvas = container.querySelector('#bell-physics-canvas');
  const bellCtx = bellCanvas.getContext('2d');
  const tensionBar = container.querySelector('#ram-tension-bar');
  const tensionFill = container.querySelector('#ram-tension-fill');
  const bellCountEl = container.querySelector('#bell-count-num');
  const bellStrikeBtn = container.querySelector('#bell-strike-btn');

  // Muyu Elements
  const muyuHitArea = container.querySelector('#muyu-hit-area');
  const muyuRealImg = container.querySelector('#muyu-real-img');
  const muyuMalletGroup = container.querySelector('#muyu-mallet-group');
  const muyuCountEl = container.querySelector('#muyu-count-num');
  const muyuTextCycleBtn = container.querySelector('#muyu-text-cycle');
  const muyuTextLabel = container.querySelector('#muyu-text-label');
  const muyuCustomInput = container.querySelector('#muyu-custom-input');
  const muyuAutoBtn = container.querySelector('#muyu-auto-btn');
  const muyuBpmRange = container.querySelector('#muyu-bpm-range');
  const muyuBpmVal = container.querySelector('#muyu-bpm-val');

  // Bowl Elements
  const bowlHitArea = container.querySelector('#bowl-hit-area');
  const bowlBodyGroup = container.querySelector('#bowl-body-group');
  const bowlCountEl = container.querySelector('#bowl-count-num');
  const bowlStrikeBtn = container.querySelector('#bowl-strike-btn');
  const bowlRubBtn = container.querySelector('#bowl-rub-btn');

  // =========================================================================
  // Shared Ripple & Floating Merit Helpers
  // =========================================================================

  function resizeRippleCanvas() {
    const rect = stagePanel.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    rippleCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    rippleCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    rippleCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function addRipple(normX = 0.5, normY = 0.44, count = 3, color = '214, 174, 102') {
    const rect = stagePanel.getBoundingClientRect();
    const cx = rect.width * normX;
    const cy = rect.height * normY;
    for (let i = 0; i < count; i++) {
      ripples.push({
        x: cx,
        y: cy,
        r: 18 + i * 16,
        speed: 2.2 - i * 0.25,
        alpha: 0.65 - i * 0.14,
        color,
      });
    }
    if (!rippleRaf) {
      rippleRaf = requestAnimationFrame(renderRipples);
    }
  }

  function renderRipples() {
    const rect = stagePanel.getBoundingClientRect();
    rippleCtx.clearRect(0, 0, rect.width, rect.height);
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += rp.speed;
      rp.alpha -= 0.009;
      if (rp.alpha <= 0) {
        ripples.splice(i, 1);
        continue;
      }
      rippleCtx.strokeStyle = `rgba(${rp.color}, ${rp.alpha.toFixed(3)})`;
      rippleCtx.lineWidth = 1.6;
      rippleCtx.beginPath();
      rippleCtx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      rippleCtx.stroke();
    }
    if (ripples.length > 0) {
      rippleRaf = requestAnimationFrame(renderRipples);
    } else {
      rippleRaf = 0;
    }
  }

  function spawnFloatingText(text, normX = 0.5, normY = 0.34) {
    const el = document.createElement('span');
    el.className = 'floating-merit';
    el.textContent = text;
    const jitterX = (Math.random() - 0.5) * 10;
    el.style.left = `${normX * 100 + jitterX}%`;
    el.style.top = `${normY * 100}%`;
    floatLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 1600);
  }

  // =========================================================================
  // Photorealistic 60fps Canvas Temple Bell + Four-Bar Pendulum Striker Engine
  // =========================================================================

  const bellImg = new Image();
  const ramImg = new Image();
  const beamImg = new Image();

  const REST_ANGLE = 0.075;
  const MAX_PULL_ANGLE = 0.58;

  let bellAngle = 0;
  let bellVel = 0;
  let ramAngle = REST_ANGLE;
  let ramVel = 0;

  // Strike state machine: 'idle' | 'windup' | 'swing' | 'dragging' | 'rebound'
  let phase = 'idle';
  let windupTarget = 0.36;
  let pendingPower = 0.92;
  let impactGlow = 0;
  let tremorAmp = 0;

  let bellWaves = [];
  let dustMotes = [];
  let bellRaf = 0;
  let lastFrameTime = 0;

  // Drag tracking
  let activePointerId = null;
  let dragStartX = 0;
  let dragMoved = false;
  let dragHandPt = null;
  let creakPlayed = false;

  function loadBellProp(img, src) {
    img.onload = () => scheduleBellFrame();
    img.src = src;
  }
  loadBellProp(bellImg, './assets/prop-bell.webp');
  loadBellProp(ramImg, './assets/prop-ram.webp');
  loadBellProp(beamImg, './assets/prop-beam.webp');

  let canvasW = 720;
  let canvasH = 410;

  function resizeBellCanvas() {
    const rect = bellCanvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    canvasW = rect.width;
    canvasH = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    bellCanvas.width = Math.floor(canvasW * dpr);
    bellCanvas.height = Math.floor(canvasH * dpr);
    bellCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scheduleBellFrame();
  }

  function getLayout() {
    const cw = canvasW;
    const ch = canvasH;
    const beamH = Math.min(54, ch * 0.13);
    const beamY = 4;
    const anchorY = beamY + beamH * 0.78;

    const bellH = Math.min(ch * 0.75, (cw * 0.42) / BELL_ASPECT);
    const bellW = bellH * BELL_ASPECT;
    const bellPivotX = cw * (cw < 480 ? 0.34 : 0.36);
    const bellPivotY = beamY + beamH * 0.80;

    const strikeX = bellPivotX + (BELL_STRIKE_X_NORM - BELL_PIVOT_X_NORM) * bellW;
    const strikeY = bellPivotY + (BELL_STRIKE_Y_NORM - BELL_PIVOT_Y_NORM) * bellH;

    const availRight = cw - strikeX;
    const ramW = Math.min(260, Math.max(124, availRight * 0.64));
    const ramH = ramW / RAM_ASPECT;

    const ramOriginX0 = strikeX - RAM_TIP_X_NORM * ramW;
    const ramOriginY0 = strikeY - RAM_CENTER_Y_NORM * ramH;

    const lx0 = ramOriginX0 + RAM_RING_L_X * ramW;
    const ly0 = ramOriginY0 + RAM_RING_L_Y * ramH;
    const rx0 = ramOriginX0 + RAM_RING_R_X * ramW;
    const ry0 = ramOriginY0 + RAM_RING_R_Y * ramH;

    const ropeLen = Math.max(80, ly0 - anchorY);

    return {
      cw, ch,
      beamH, beamY, anchorY,
      bellW, bellH, bellPivotX, bellPivotY,
      strikeX, strikeY,
      ramW, ramH, ramOriginX0, ramOriginY0,
      lx0, ly0, rx0, ry0,
      ropeLen,
    };
  }

  function drawBraidedRope(ctx, x1, y1, x2, y2, width = 4.2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return;
    const angle = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(angle);

    // Base hemp cord
    const grad = ctx.createLinearGradient(0, -width / 2, 0, width / 2);
    grad.addColorStop(0, '#78603f');
    grad.addColorStop(0.45, '#ccb387');
    grad.addColorStop(1, '#5d492f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, -width / 2, len, width);

    // Diagonal twisted fiber hatch
    ctx.strokeStyle = 'rgba(54, 40, 22, 0.55)';
    ctx.lineWidth = 1;
    for (let s = 4; s < len - 2; s += 6.5) {
      ctx.beginPath();
      ctx.moveTo(s, -width / 2);
      ctx.lineTo(s + 3.5, width / 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPullRopeAndTassel(ctx, rx, ry, L, angle) {
    // Hanging pull-rope from rear iron ring + crimson silk knot
    const hangLen = Math.min(72, Math.max(40, L.ch * 0.17));
    const endX = phase === 'dragging' && dragHandPt
      ? Math.min(L.cw - 14, Math.max(rx + 8, dragHandPt.x))
      : rx + Math.sin(angle) * 28 + 14;
    const endY = phase === 'dragging' && dragHandPt
      ? Math.min(L.ch - 14, Math.max(ry + 18, dragHandPt.y))
      : ry + hangLen;

    const midX = (rx + endX) * 0.5 - (phase === 'dragging' ? 2 : 12);
    const midY = (ry + endY) * 0.5 + (phase === 'dragging' ? 4 : 18);

    ctx.save();
    ctx.strokeStyle = 'rgba(182, 146, 98, 0.92)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.quadraticCurveTo(midX, midY, endX, endY);
    ctx.stroke();

    // Crimson silk knot & short tassel
    ctx.fillStyle = '#a83426';
    ctx.beginPath();
    ctx.arc(endX, endY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d69f54';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.strokeStyle = '#992c20';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(endX - 1.5, endY + 5);
    ctx.lineTo(endX - 3, endY + 17);
    ctx.moveTo(endX + 1.5, endY + 5);
    ctx.lineTo(endX + 3, endY + 17);
    ctx.stroke();

    // Subtle traditional charge badge cleanly above striker log while pulling
    if (phase === 'dragging' && angle > 0.12) {
      const pct = Math.min(100, Math.round((angle / MAX_PULL_ANGLE) * 100));
      const tag = pct > 75 ? '洪钟大吕' : pct > 38 ? '沉稳撞钟' : '轻叩清音';
      const label = `${tag} · ${pct}%`;
      const lx = Math.min(L.cw - 64, Math.max(L.strikeX + 60, rx - L.ramW * 0.42));
      const ly = Math.max(L.beamY + L.beamH + 20, ry - L.ramH * 0.86);
      ctx.font = '12.5px "Noto Serif SC", serif';
      const tw = ctx.measureText(label).width;
      const pw = tw + 18;
      const ph = 24;
      ctx.fillStyle = 'rgba(22, 17, 13, 0.76)';
      ctx.beginPath();
      ctx.roundRect(lx - pw / 2, ly - ph / 2, pw, ph, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(214, 174, 102, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(246, 228, 188, 0.96)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx, ly + 0.5);
    }
    ctx.restore();
  }

  function emitImpactEffects(L, power) {
    const sx = L.strikeX + Math.sin(bellAngle) * (L.strikeY - L.bellPivotY);
    const sy = L.strikeY;

    impactGlow = Math.min(1.2, 0.7 + power * 0.4);
    tremorAmp = 2.4 * power;

    for (let i = 0; i < 4; i++) {
      bellWaves.push({
        x: sx,
        y: sy,
        r: 12 + i * 14,
        speed: (2.6 - i * 0.3) * (0.85 + power * 0.25),
        alpha: (0.72 - i * 0.14) * Math.min(1.1, power),
      });
    }

    const dustCount = Math.round(20 + power * 14);
    for (let i = 0; i < dustCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.4 + Math.random() * 1.9 * power;
      dustMotes.push({
        x: sx + (Math.random() - 0.5) * 44,
        y: sy + (Math.random() - 0.5) * 60,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 0.35,
        r: 0.9 + Math.random() * 1.8,
        alpha: 0.55 + Math.random() * 0.4,
      });
    }
  }

  function triggerBellCollision(L, power) {
    zenAudio.unlock();
    zenAudio.playTempleBell(power);

    // Transfer heavy bronze inertia impulse (2-ton solemn swing)
    bellVel -= 0.015 * power;
    // Striker rebounds back along arc
    ramVel = 0.032 * power;
    phase = 'rebound';

    emitImpactEffects(L, power);

    const quote = BELL_QUOTES[Math.floor(Math.random() * BELL_QUOTES.length)];
    quoteEl.textContent = quote;
    spawnFloatingText(quote.split('·')[0].trim(), 0.38, 0.24);

    const logNote = store.getState().bellCount === 0 ? '初闻古刹梵钟清音' : null;
    store.recordBell(logNote);
  }

  function triggerBellStrike(power = 0.95) {
    zenAudio.unlock();
    pendingPower = Math.max(0.55, Math.min(1.25, power));
    windupTarget = 0.28 + pendingPower * 0.12;
    phase = 'windup';
    ramVel = 0;
    scheduleBellFrame();
  }

  function stepBellPhysics(dt) {
    const L = getLayout();
    const scale = Math.min(2.2, dt / 16.667);

    // 1. Heavy 2-ton bronze bell solemn pendulum (~0.42 Hz)
    const bellSpring = -0.0072 * bellAngle;
    bellVel = (bellVel + bellSpring * scale) * Math.pow(0.986, scale);
    bellAngle += bellVel * scale;

    // 2. Wooden Striker state machine
    if (phase === 'windup') {
      const diff = windupTarget - ramAngle;
      ramAngle += diff * 0.14 * scale;
      if (Math.abs(diff) < 0.015) {
        phase = 'swing';
        ramVel = -0.024 * (0.8 + pendingPower * 0.3);
      }
    } else if (phase === 'swing') {
      // Gravity accelerates striker into bronze bell
      ramVel -= 0.0052 * (0.85 + pendingPower * 0.35) * scale;
      ramAngle += ramVel * scale;
      if (ramAngle <= 0.002) {
        ramAngle = 0;
        triggerBellCollision(L, pendingPower);
      }
    } else if (phase === 'rebound') {
      const spring = -0.014 * (ramAngle - REST_ANGLE);
      ramVel = (ramVel + spring * scale) * Math.pow(0.91, scale);
      ramAngle += ramVel * scale;
      if (Math.abs(ramAngle - REST_ANGLE) < 0.002 && Math.abs(ramVel) < 0.001) {
        ramAngle = REST_ANGLE;
        ramVel = 0;
        phase = 'idle';
      }
    }

    // 3. Impact glow, micro-tremor, waves & dust
    if (impactGlow > 0) impactGlow = Math.max(0, impactGlow - 0.012 * scale);
    if (tremorAmp > 0.05) tremorAmp *= Math.pow(0.84, scale);
    else tremorAmp = 0;

    for (let i = bellWaves.length - 1; i >= 0; i--) {
      const wv = bellWaves[i];
      wv.r += wv.speed * scale;
      wv.alpha -= 0.009 * scale;
      if (wv.alpha <= 0) bellWaves.splice(i, 1);
    }

    for (let i = dustMotes.length - 1; i >= 0; i--) {
      const d = dustMotes[i];
      d.x += d.vx * scale;
      d.y += d.vy * scale;
      d.vy += 0.008 * scale;
      d.alpha -= 0.011 * scale;
      if (d.alpha <= 0) dustMotes.splice(i, 1);
    }

    const active =
      phase !== 'idle' ||
      Math.abs(bellAngle) > 0.0008 ||
      Math.abs(bellVel) > 0.0005 ||
      impactGlow > 0.01 ||
      tremorAmp > 0.05 ||
      bellWaves.length > 0 ||
      dustMotes.length > 0;

    return active;
  }

  function renderBellScene(time) {
    if (!lastFrameTime) lastFrameTime = time;
    const dt = Math.min(50, time - lastFrameTime);
    lastFrameTime = time;

    const stillActive = stepBellPhysics(dt);
    const L = getLayout();
    const ctx = bellCtx;

    ctx.clearRect(0, 0, L.cw, L.ch);
    ctx.save();

    // Subtle physical impact micro-tremor
    if (tremorAmp > 0.05) {
      const tx = (Math.random() - 0.5) * tremorAmp * 2;
      const ty = (Math.random() - 0.5) * tremorAmp * 1.4;
      ctx.translate(tx, ty);
    }

    // Layer 1: Volumetric Warm Temple Light Shaft on Bell
    const shaftGrad = ctx.createRadialGradient(
      L.bellPivotX + 20, L.ch * 0.42, 16,
      L.bellPivotX + 20, L.ch * 0.46, L.bellH * 0.95
    );
    shaftGrad.addColorStop(0, 'rgba(232, 188, 118, 0.14)');
    shaftGrad.addColorStop(0.55, 'rgba(204, 152, 86, 0.05)');
    shaftGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shaftGrad;
    ctx.fillRect(0, 0, L.cw, L.ch);

    // Layer 2: Forged Iron Suspension Hook + Real 1664 Bronze Bell
    ctx.save();
    ctx.translate(L.bellPivotX, L.bellPivotY);
    ctx.rotate(bellAngle);

    // Iron bracket connecting beam to bell shackle
    ctx.strokeStyle = '#332b24';
    ctx.lineWidth = Math.max(5, L.bellW * 0.036);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -L.beamH * 0.35);
    ctx.lineTo(0, L.bellH * 0.05);
    ctx.stroke();

    if (bellImg.complete && bellImg.naturalWidth > 0) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 12;
      ctx.drawImage(
        bellImg,
        -BELL_PIVOT_X_NORM * L.bellW,
        -BELL_PIVOT_Y_NORM * L.bellH,
        L.bellW,
        L.bellH
      );
      ctx.restore();
    }

    // Specular impact shimmer on bronze rim boss
    if (impactGlow > 0.01) {
      const bx = (BELL_STRIKE_X_NORM - BELL_PIVOT_X_NORM) * L.bellW;
      const by = (BELL_STRIKE_Y_NORM - BELL_PIVOT_Y_NORM) * L.bellH;
      const g = ctx.createRadialGradient(bx, by, 2, bx, by, L.bellW * 0.28);
      g.addColorStop(0, `rgba(255, 224, 148, ${(0.48 * impactGlow).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(220, 174, 96, ${(0.18 * impactGlow).toFixed(3)})`);
      g.addColorStop(1, 'rgba(220, 174, 96, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, L.bellW * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Layer 3: Four-Bar Pendulum Wooden Striker + Twin Braided Hemp Ropes + Pull Rope
    const dx = L.ropeLen * Math.sin(ramAngle);
    const dy = L.ropeLen * (1 - Math.cos(ramAngle));

    const lx = L.lx0 + dx;
    const ly = L.ly0 - dy;
    const rx = L.rx0 + dx;
    const ry = L.ry0 - dy;

    drawBraidedRope(ctx, L.lx0, L.anchorY, lx, ly, L.cw < 480 ? 3.2 : 4.2);
    drawBraidedRope(ctx, L.rx0, L.anchorY, rx, ry, L.cw < 480 ? 3.2 : 4.2);

    // Hanging pull-rope with crimson tassel from rear iron ring
    const pullX = L.ramOriginX0 + RAM_PULL_X * L.ramW + dx;
    const pullY = L.ramOriginY0 + RAM_CENTER_Y_NORM * L.ramH - dy;
    drawPullRopeAndTassel(ctx, pullX, pullY, L, ramAngle);

    if (ramImg.complete && ramImg.naturalWidth > 0) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.56)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 9;
      ctx.drawImage(
        ramImg,
        L.ramOriginX0 + dx,
        L.ramOriginY0 - dy,
        L.ramW,
        L.ramH
      );
      ctx.restore();
    }

    // Layer 4: Overhead Dark Temple Crossbeam & Forged Ceiling Eyebolts
    const beamPad = Math.max(16, L.cw * 0.04);
    const beamW = L.cw - beamPad * 2;
    if (beamImg.complete && beamImg.naturalWidth > 0) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.drawImage(beamImg, beamPad, L.beamY, beamW, L.beamH);
      ctx.restore();
    }
    // Iron rope eyebolts along underside of beam
    [L.bellPivotX, L.lx0, L.rx0].forEach((ax) => {
      ctx.fillStyle = '#3c332b';
      ctx.beginPath();
      ctx.arc(ax, L.anchorY, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8b734b';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Layer 5: Refractive Acoustic Waves & Sunlit Ancient Dust Motes
    for (const wv of bellWaves) {
      ctx.strokeStyle = `rgba(232, 198, 128, ${wv.alpha.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(wv.x, wv.y, wv.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const d of dustMotes) {
      ctx.fillStyle = `rgba(248, 224, 168, ${d.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    if (stillActive && activeTool === 'bell' && !container.hidden) {
      bellRaf = requestAnimationFrame(renderBellScene);
    } else {
      bellRaf = 0;
      lastFrameTime = 0;
    }
  }

  function scheduleBellFrame() {
    if (!bellRaf && activeTool === 'bell') {
      lastFrameTime = 0;
      bellRaf = requestAnimationFrame(renderBellScene);
    }
  }

  // Pointer Drag + Tap Handling on #bell-physics-canvas
  bellCanvas.addEventListener('pointerdown', (e) => {
    if (activeTool !== 'bell') return;
    zenAudio.unlock();
    const rect = bellCanvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const L = getLayout();

    // Grab wooden ram / right striker area for drag pullback
    const onStrikerSide = px >= L.strikeX - 24;
    if (onStrikerSide) {
      activePointerId = e.pointerId;
      dragStartX = e.clientX;
      dragMoved = false;
      creakPlayed = false;
      dragHandPt = { x: px, y: py };
      phase = 'dragging';
      tensionBar.classList.add('is-visible');
      bellCanvas.setPointerCapture?.(e.pointerId);
      scheduleBellFrame();
    } else {
      triggerBellStrike(0.95);
    }
  });

  bellCanvas.addEventListener('pointermove', (e) => {
    if (activePointerId !== e.pointerId || phase !== 'dragging') return;
    const rect = bellCanvas.getBoundingClientRect();
    const dx = Math.max(0, e.clientX - dragStartX);
    if (dx > 6) dragMoved = true;

    const maxDragPx = Math.max(68, rect.width * 0.22);
    const ratio = Math.min(1, dx / maxDragPx);
    ramAngle = REST_ANGLE + ratio * (MAX_PULL_ANGLE - REST_ANGLE);
    dragHandPt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    tensionFill.style.width = `${Math.round(ratio * 100)}%`;

    if (ratio > 0.52 && !creakPlayed) {
      creakPlayed = true;
      zenAudio.playRopeCreak();
    }
    scheduleBellFrame();
  });

  function finishDrag(e) {
    if (activePointerId !== e.pointerId) return;
    activePointerId = null;
    dragHandPt = null;
    tensionBar.classList.remove('is-visible');
    tensionFill.style.width = '0%';

    if (!dragMoved || ramAngle <= REST_ANGLE + 0.04) {
      triggerBellStrike(0.92);
    } else {
      const pullRatio = (ramAngle - REST_ANGLE) / (MAX_PULL_ANGLE - REST_ANGLE);
      pendingPower = 0.62 + pullRatio * 0.62;
      phase = 'swing';
      ramVel = -0.022 * (0.8 + pendingPower * 0.35);
      scheduleBellFrame();
    }
  }

  bellCanvas.addEventListener('pointerup', finishDrag);
  bellCanvas.addEventListener('pointercancel', finishDrag);

  bellStrikeBtn.addEventListener('click', () => triggerBellStrike(1.02));

  // =========================================================================
  // Wooden Fish (实景木鱼) & Tibetan Singing Bowl
  // =========================================================================

  function strikeMuyu() {
    zenAudio.unlock();
    zenAudio.playWoodenFish(1);

    muyuRealImg.classList.remove('is-struck');
    muyuMalletGroup.classList.remove('is-struck');
    void muyuRealImg.offsetWidth;
    muyuRealImg.classList.add('is-struck');
    muyuMalletGroup.classList.add('is-struck');

    window.setTimeout(() => {
      muyuRealImg.classList.remove('is-struck');
      muyuMalletGroup.classList.remove('is-struck');
    }, 115);

    addRipple(0.5, 0.48, 2, '220, 174, 114');
    spawnFloatingText(store.getState().meritText, 0.5, 0.32);
    store.recordMuyu();
  }

  muyuHitArea.addEventListener('click', strikeMuyu);

  muyuTextCycleBtn.addEventListener('click', () => {
    const cur = store.getState().meritText;
    const idx = MERIT_PRESETS.indexOf(cur);
    const next = MERIT_PRESETS[(idx + 1) % MERIT_PRESETS.length];
    store.setMeritText(next);
  });

  muyuCustomInput.addEventListener('change', (e) => {
    if (e.target.value.trim()) {
      store.setMeritText(e.target.value);
      e.target.value = '';
    }
  });

  function updateAutoTapTimer() {
    if (autoTapTimer) {
      window.clearInterval(autoTapTimer);
      autoTapTimer = null;
    }
    if (autoTapOn) {
      const intervalMs = Math.round(60000 / autoBpm);
      autoTapTimer = window.setInterval(() => {
        if (activeTool === 'muyu' && !container.hidden) {
          strikeMuyu();
        }
      }, intervalMs);
    }
  }

  muyuAutoBtn.addEventListener('click', () => {
    zenAudio.unlock();
    autoTapOn = !autoTapOn;
    muyuAutoBtn.textContent = autoTapOn ? '自动敲击：开' : '自动敲击：关';
    muyuAutoBtn.classList.toggle('is-active', autoTapOn);
    if (autoTapOn) strikeMuyu();
    updateAutoTapTimer();
  });

  muyuBpmRange.addEventListener('input', (e) => {
    autoBpm = Number(e.target.value);
    muyuBpmVal.textContent = String(autoBpm);
    if (autoTapOn) updateAutoTapTimer();
  });

  // Singing Bowl Strike & Hold-Rub
  function strikeBowl() {
    zenAudio.unlock();
    zenAudio.playSingingBowlStrike(1);
    bowlBodyGroup.classList.add('is-singing');
    addRipple(0.5, 0.44, 4, '232, 198, 122');
    spawnFloatingText('嗡 · 清净观照', 0.5, 0.34);
    store.recordBowl(store.getState().bowlCount === 0 ? '聆听西藏颂钵共鸣' : null);
    window.setTimeout(() => {
      if (!isRubbing) bowlBodyGroup.classList.remove('is-singing');
    }, 3200);
  }

  function beginBowlRub() {
    zenAudio.unlock();
    isRubbing = true;
    zenAudio.startBowlRub();
    bowlBodyGroup.classList.add('is-singing');
    bowlRubBtn.classList.add('is-active');
    bowlRubBtn.textContent = '磨钵泛音中…';
    addRipple(0.5, 0.44, 3, '232, 198, 122');
  }

  function endBowlRub() {
    if (!isRubbing) return;
    isRubbing = false;
    zenAudio.stopBowlRub();
    bowlBodyGroup.classList.remove('is-singing');
    bowlRubBtn.classList.remove('is-active');
    bowlRubBtn.textContent = '长按磨钵泛音';
  }

  bowlStrikeBtn.addEventListener('click', strikeBowl);
  bowlHitArea.addEventListener('click', () => {
    if (!isRubbing) strikeBowl();
  });

  bowlRubBtn.addEventListener('pointerdown', beginBowlRub);
  window.addEventListener('pointerup', endBowlRub);
  window.addEventListener('pointercancel', endBowlRub);

  // Switch between Bell / Muyu / Bowl
  function selectTool(tool) {
    activeTool = tool;
    toolTabs.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.tool === tool));
    Object.entries(panels).forEach(([key, el]) => {
      el.hidden = key !== tool;
    });
    if (tool !== 'muyu' && autoTapOn) {
      autoTapOn = false;
      muyuAutoBtn.textContent = '自动敲击：关';
      muyuAutoBtn.classList.remove('is-active');
      updateAutoTapTimer();
    }
    if (tool !== 'bowl') endBowlRub();
    resizeRippleCanvas();
    if (tool === 'bell') resizeBellCanvas();
    const ctxKey = tool === 'bell' ? 'bell' : `bell:${tool}`;
    onContextChange?.(ctxKey);
  }

  toolTabs.forEach((btn) => {
    btn.addEventListener('click', () => selectTool(btn.dataset.tool));
  });

  if (onSelectScene) {
    import('./scenes.js').then(({ mountSceneStrip }) => {
      mountSceneStrip(
        container.querySelector('#bell-scene-strip'),
        onSelectScene,
        onOpenGallery,
        true
      );
    });
  }

  window.addEventListener('resize', () => {
    resizeRippleCanvas();
    if (activeTool === 'bell' && !container.hidden) resizeBellCanvas();
  });
  resizeRippleCanvas();
  requestAnimationFrame(resizeBellCanvas);

  function syncFromStore(s) {
    bellCountEl.textContent = String(s.bellCount);
    muyuCountEl.textContent = String(s.muyuCount);
    bowlCountEl.textContent = String(s.bowlCount);
    muyuTextLabel.textContent = s.meritText;
  }

  store.subscribe(syncFromStore);
  syncFromStore(store.getState());

  return {
    getContext() {
      return activeTool === 'bell' ? 'bell' : `bell:${activeTool}`;
    },
    handleSpace() {
      if (activeTool === 'bell') triggerBellStrike(1);
      else if (activeTool === 'muyu') strikeMuyu();
      else strikeBowl();
    },
    onShow() {
      resizeRippleCanvas();
      if (activeTool === 'bell') resizeBellCanvas();
    },
    onHide() {
      endBowlRub();
    },
  };
}
