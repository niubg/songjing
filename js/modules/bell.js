/**
 * Bell Sanctuary Module (撞钟法器: 古刹梵钟 · 静心木鱼 · 西藏颂钵)
 */

import { zenAudio } from '../audio.js';
import { store } from '../store.js';

const BELL_QUOTES = [
  '闻钟声 · 烦恼轻',
  '智慧长 · 菩提生',
  '一念清净 · 万象皆如',
  '风定花犹落 · 鸟鸣山更幽',
  '心安之处 · 即是归途',
  '晨钟暮鼓 · 醒梦惊尘',
];

const MERIT_PRESETS = ['功德 +1', '烦恼 -1', '心平气和', '福慧双增', '自在安然'];

export function initBellModule(container, opts = {}) {
  const { onContextChange, onSelectScene, onOpenGallery } = opts;
  let activeTool = 'bell'; // 'bell' | 'muyu' | 'bowl'
  let ripples = [];
  let rippleRaf = 0;
  let bellSwingAngle = 0;
  let bellSwingVel = 0;
  let bellSwingRaf = 0;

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

      <!-- 1. ANCIENT BRONZE TEMPLE BELL -->
      <div class="instrument-body" id="panel-bell">
        <div class="bell-assembly" id="bell-hit-area" role="button" tabindex="0" aria-label="撞击古刹梵钟，或向右拖拽撞木蓄力敲响">
          <svg class="bell-svg" viewBox="0 0 480 330" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="beamWood" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#3a281d" />
                <stop offset="50%" stop-color="#251811" />
                <stop offset="100%" stop-color="#170f0a" />
              </linearGradient>
              <linearGradient id="bronzeBody" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#3c3322" />
                <stop offset="22%" stop-color="#7c6844" />
                <stop offset="44%" stop-color="#b7995e" />
                <stop offset="68%" stop-color="#685738" />
                <stop offset="88%" stop-color="#453924" />
                <stop offset="100%" stop-color="#2d2518" />
              </linearGradient>
              <linearGradient id="bronzeRim" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#53462c" />
                <stop offset="45%" stop-color="#d4b371" />
                <stop offset="100%" stop-color="#443822" />
              </linearGradient>
              <radialGradient id="patinaGlow" cx="35%" cy="40%" r="60%">
                <stop offset="0%" stop-color="rgba(104, 152, 134, 0.25)" />
                <stop offset="100%" stop-color="rgba(104, 152, 134, 0)" />
              </radialGradient>
              <linearGradient id="ramWood" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#8b5a36" />
                <stop offset="55%" stop-color="#633c20" />
                <stop offset="100%" stop-color="#3d2312" />
              </linearGradient>
            </defs>

            <!-- Ornate Temple Timber Beam & Pillars -->
            <rect x="46" y="16" width="388" height="22" rx="4" fill="url(#beamWood)" stroke="#5b4330" stroke-width="1" />
            <rect x="74" y="38" width="16" height="278" rx="3" fill="url(#beamWood)" opacity="0.6" />
            <rect x="390" y="38" width="16" height="278" rx="3" fill="url(#beamWood)" opacity="0.6" />
            <circle cx="240" cy="27" r="7" fill="#a2834b" />

            <!-- Bell Suspension Chain -->
            <rect x="234" y="32" width="12" height="22" rx="4" fill="#6b5633" />

            <!-- Swinging Bronze Bell Group -->
            <g id="bell-body-group">
              <!-- Pu Lao Dragon Loop Crown -->
              <path d="M214 66 C214 44, 266 44, 266 66" fill="none" stroke="url(#bronzeRim)" stroke-width="9" stroke-linecap="round" />
              <circle cx="240" cy="54" r="6" fill="#9f8149" />

              <!-- Main Bell Silhouette -->
              <path d="M192 70 C172 78, 162 108, 158 158 C154 206, 134 252, 122 272 C118 279, 126 286, 140 286 L340 286 C354 286, 362 279, 358 272 C346 252, 326 206, 322 158 C318 108, 308 78, 288 70 Z"
                    fill="url(#bronzeBody)" stroke="#9a7d4a" stroke-width="1.5" />
              <path d="M192 70 C172 78, 162 108, 158 158 C154 206, 134 252, 122 272 L358 272 C346 252, 326 206, 322 158 C318 108, 308 78, 288 70 Z"
                    fill="url(#patinaGlow)" />

              <!-- Decorative Raised Horizontal Bands -->
              <path d="M167 118 Q240 124 313 118" fill="none" stroke="url(#bronzeRim)" stroke-width="3" opacity="0.85" />
              <path d="M156 174 Q240 182 324 174" fill="none" stroke="url(#bronzeRim)" stroke-width="3" opacity="0.85" />
              <path d="M134 246 Q240 256 346 246" fill="none" stroke="url(#bronzeRim)" stroke-width="3.5" opacity="0.9" />

              <!-- Bell Bosses (钟乳) -->
              <g fill="#c6a564" opacity="0.85">
                <circle cx="182" cy="94" r="3.5" /><circle cx="204" cy="96" r="3.5" /><circle cx="226" cy="97" r="3.5" />
                <circle cx="254" cy="97" r="3.5" /><circle cx="276" cy="96" r="3.5" /><circle cx="298" cy="94" r="3.5" />
                <circle cx="179" cy="107" r="3.5" /><circle cx="203" cy="109" r="3.5" /><circle cx="227" cy="110" r="3.5" />
                <circle cx="253" cy="110" r="3.5" /><circle cx="277" cy="109" r="3.5" /><circle cx="301" cy="107" r="3.5" />
              </g>

              <!-- Striking Lotus Medallion (撞钟点) -->
              <circle cx="290" cy="212" r="14" fill="none" stroke="#d4b371" stroke-width="2" opacity="0.8" />
              <circle cx="290" cy="212" r="6" fill="#d4b371" opacity="0.55" />

              <!-- Engraved Plaque -->
              <rect x="223" y="128" width="34" height="84" rx="4" fill="rgba(26, 20, 12, 0.42)" stroke="#b7995e" stroke-width="1" opacity="0.8" />
              <text x="240" y="152" text-anchor="middle" fill="#e5ca92" font-size="14" font-family="serif" opacity="0.9">清</text>
              <text x="240" y="172" text-anchor="middle" fill="#e5ca92" font-size="14" font-family="serif" opacity="0.9">境</text>
              <text x="240" y="192" text-anchor="middle" fill="#e5ca92" font-size="14" font-family="serif" opacity="0.9">梵</text>
              <text x="240" y="208" text-anchor="middle" fill="#e5ca92" font-size="14" font-family="serif" opacity="0.9">钟</text>

              <!-- Lower Rim Shadow -->
              <ellipse cx="240" cy="285" rx="116" ry="9" fill="#18120c" opacity="0.8" />
            </g>

            <!-- Suspended Wooden Ram (撞木) -->
            <g id="bell-ram-group">
              <!-- Twin Hemp Ropes -->
              <line x1="340" y1="38" x2="342" y2="202" stroke="#b69e74" stroke-width="2.2" />
              <line x1="398" y1="38" x2="404" y2="202" stroke="#b69e74" stroke-width="2.2" />
              <!-- Ram Timber Log -->
              <rect x="312" y="198" width="128" height="26" rx="12" fill="url(#ramWood)" stroke="#b3885a" stroke-width="1.2" />
              <ellipse cx="314" cy="211" rx="6" ry="12" fill="#cfa26e" />
              <!-- Metal Bands -->
              <rect x="336" y="197" width="8" height="28" rx="2" fill="#a88b53" />
              <rect x="396" y="197" width="8" height="28" rx="2" fill="#a88b53" />
              <!-- Pull Handle Ring -->
              <circle cx="440" cy="211" r="6" fill="none" stroke="#d4b371" stroke-width="2.2" />
            </g>
          </svg>
          <div class="ram-tension-bar" id="ram-tension-bar" aria-hidden="true">
            <div class="ram-tension-fill" id="ram-tension-fill"></div>
          </div>
        </div>

        <div class="instrument-controls">
          <div class="counter-badge">今日撞钟 <strong id="bell-count-num">0</strong> 声</div>
          <button type="button" class="pill-btn is-primary" id="bell-strike-btn">敲响梵钟</button>
        </div>
        <p class="instrument-hint">轻触钟身即刻敲响 · 也可向右拖拽撞木蓄力后松手</p>
      </div>

      <!-- 2. WOODEN FISH (静心木鱼) -->
      <div class="instrument-body" id="panel-muyu" hidden>
        <div class="muyu-assembly" id="muyu-hit-area" role="button" tabindex="0" aria-label="敲击静心木鱼">
          <svg class="muyu-svg" viewBox="0 0 360 300" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <radialGradient id="camphorWood" cx="42%" cy="35%" r="65%">
                <stop offset="0%" stop-color="#c98549" />
                <stop offset="52%" stop-color="#8b4d23" />
                <stop offset="100%" stop-color="#45210c" />
              </radialGradient>
              <linearGradient id="cushionSilk" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#a83929" />
                <stop offset="55%" stop-color="#7c2317" />
                <stop offset="100%" stop-color="#4e130c" />
              </linearGradient>
            </defs>

            <!-- Embroidered Cinnabar Cushion -->
            <ellipse cx="170" cy="242" rx="116" ry="28" fill="url(#cushionSilk)" stroke="#d19d56" stroke-width="2" />
            <ellipse cx="170" cy="236" rx="92" ry="17" fill="none" stroke="#e4b76e" stroke-width="1" stroke-dasharray="4 4" opacity="0.7" />

            <!-- Carved Camphor-Wood Fish -->
            <g id="muyu-fish-group">
              <path d="M68 176 C62 112, 114 78, 174 82 C232 85, 276 120, 272 174 C269 214, 234 234, 172 234 C110 234, 72 214, 68 176 Z"
                    fill="url(#camphorWood)" stroke="#d99d5e" stroke-width="1.4" />
              <!-- Acoustic Slit & Carved Dragon-Scale Mouth -->
              <path d="M84 186 Q150 198 206 184" fill="none" stroke="#240e04" stroke-width="11" stroke-linecap="round" />
              <circle cx="212" cy="182" r="11" fill="#240e04" />
              <!-- Carved Eye & Scales -->
              <path d="M116 130 Q132 120 148 132" fill="none" stroke="#e2aa6b" stroke-width="2.4" stroke-linecap="round" opacity="0.75" />
              <path d="M196 124 C216 128, 232 142, 238 158" fill="none" stroke="#e2aa6b" stroke-width="2" opacity="0.55" />
              <path d="M210 144 C226 150, 236 164, 240 176" fill="none" stroke="#e2aa6b" stroke-width="2" opacity="0.45" />
              <!-- Highlight -->
              <ellipse cx="152" cy="112" rx="46" ry="15" fill="rgba(255, 226, 178, 0.16)" />
            </g>

            <!-- Wooden Mallet -->
            <g id="muyu-mallet-group">
              <line x1="252" y1="112" x2="338" y2="54" stroke="#8f5b34" stroke-width="9" stroke-linecap="round" />
              <circle cx="246" cy="116" r="16" fill="#d9c6a3" stroke="#9e8259" stroke-width="1.5" />
            </g>
          </svg>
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

            <!-- Linen Ring Cushion -->
            <ellipse cx="180" cy="236" rx="84" ry="18" fill="#5e2a23" stroke="#a67c46" stroke-width="1.5" />

            <!-- Singing Bowl Body -->
            <g id="bowl-body-group">
              <path d="M68 124 C70 202, 114 238, 180 238 C246 238, 290 202, 292 124 Z"
                    fill="url(#hammeredBrass)" stroke="#dfc07c" stroke-width="1.4" />
              <ellipse cx="180" cy="124" rx="112" ry="26" fill="url(#bowlInside)" stroke="#eccd86" stroke-width="2.5" />
              <!-- Inner Hammered Rim Ring -->
              <ellipse cx="180" cy="124" rx="94" ry="18" fill="none" stroke="rgba(255, 232, 184, 0.3)" stroke-width="1" />
              <path d="M96 168 Q180 184 264 168" fill="none" stroke="rgba(255, 234, 185, 0.25)" stroke-width="1.5" />
            </g>

            <!-- Leather-Wrapped Wooden Striker -->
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
        <p class="instrument-hint">点击颂钵轻敲鸣响 · 长按颂钵或“磨钵泛音”可听持续共鸣</p>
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

  // Bell elements
  const bellHitArea = container.querySelector('#bell-hit-area');
  const bellBodyGroup = container.querySelector('#bell-body-group');
  const bellRamGroup = container.querySelector('#bell-ram-group');
  const tensionBar = container.querySelector('#ram-tension-bar');
  const tensionFill = container.querySelector('#ram-tension-fill');
  const bellCountEl = container.querySelector('#bell-count-num');
  const bellStrikeBtn = container.querySelector('#bell-strike-btn');

  // Muyu elements
  const muyuHitArea = container.querySelector('#muyu-hit-area');
  const muyuFishGroup = container.querySelector('#muyu-fish-group');
  const muyuMalletGroup = container.querySelector('#muyu-mallet-group');
  const muyuCountEl = container.querySelector('#muyu-count-num');
  const muyuTextCycleBtn = container.querySelector('#muyu-text-cycle');
  const muyuTextLabel = container.querySelector('#muyu-text-label');
  const muyuCustomInput = container.querySelector('#muyu-custom-input');
  const muyuAutoBtn = container.querySelector('#muyu-auto-btn');
  const muyuBpmRange = container.querySelector('#muyu-bpm-range');
  const muyuBpmVal = container.querySelector('#muyu-bpm-val');

  // Bowl elements
  const bowlHitArea = container.querySelector('#bowl-hit-area');
  const bowlBodyGroup = container.querySelector('#bowl-body-group');
  const bowlCountEl = container.querySelector('#bowl-count-num');
  const bowlStrikeBtn = container.querySelector('#bowl-strike-btn');
  const bowlRubBtn = container.querySelector('#bowl-rub-btn');

  // Resize ripple canvas cleanly
  function resizeRippleCanvas() {
    const rect = stagePanel.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    rippleCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    rippleCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    rippleCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeRippleCanvas);
  resizeRippleCanvas();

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

  function spawnFloatingText(text, normX = 0.5, normY = 0.36) {
    const el = document.createElement('span');
    el.className = 'floating-merit';
    el.textContent = text;
    const jitterX = (Math.random() - 0.5) * 14;
    el.style.left = `${normX * 100 + jitterX}%`;
    el.style.top = `${normY * 100}%`;
    floatLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 1600);
  }

  // Damped pendulum swing for temple bell
  function kickBellSwing(impulse) {
    bellSwingVel -= impulse;
    if (!bellSwingRaf) {
      const stepSwing = () => {
        const spring = -0.055 * bellSwingAngle;
        bellSwingVel = (bellSwingVel + spring) * 0.965;
        bellSwingAngle += bellSwingVel;
        bellBodyGroup.style.transform = `rotate(${bellSwingAngle.toFixed(2)}deg)`;
        if (Math.abs(bellSwingAngle) > 0.05 || Math.abs(bellSwingVel) > 0.03) {
          bellSwingRaf = requestAnimationFrame(stepSwing);
        } else {
          bellBodyGroup.style.transform = 'rotate(0deg)';
          bellSwingRaf = 0;
        }
      };
      bellSwingRaf = requestAnimationFrame(stepSwing);
    }
  }

  // Strike Temple Bell
  function strikeBell(power = 0.95) {
    zenAudio.unlock();
    zenAudio.playTempleBell(power);

    // Quick ram swing animation if not dragged
    bellRamGroup.style.transition = 'transform 110ms cubic-bezier(0.22, 1, 0.36, 1)';
    bellRamGroup.style.transform = 'translateX(-20px) rotate(4deg)';
    window.setTimeout(() => {
      bellRamGroup.style.transition = 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)';
      bellRamGroup.style.transform = 'translateX(0px) rotate(0deg)';
    }, 115);

    kickBellSwing(5.5 * power);
    addRipple(0.5, 0.44, 4, '216, 178, 102');

    const quote = BELL_QUOTES[Math.floor(Math.random() * BELL_QUOTES.length)];
    quoteEl.textContent = quote;
    spawnFloatingText(quote.split('·')[0].trim(), 0.5, 0.34);

    const logNote = store.getState().bellCount === 0 ? '初闻古刹梵钟清音' : null;
    store.recordBell(logNote);
  }

  // Drag-pull physics on wooden ram
  let ramDragging = false;
  let ramStartX = 0;
  let ramPullPx = 0;

  bellRamGroup.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    zenAudio.unlock();
    ramDragging = true;
    ramStartX = e.clientX;
    ramPullPx = 0;
    bellRamGroup.style.transition = 'none';
    tensionBar.classList.add('is-visible');
    bellRamGroup.setPointerCapture?.(e.pointerId);
  });

  window.addEventListener('pointermove', (e) => {
    if (!ramDragging) return;
    const dx = Math.max(0, Math.min(72, e.clientX - ramStartX));
    ramPullPx = dx;
    bellRamGroup.style.transform = `translateX(${dx}px) rotate(${(-dx * 0.14).toFixed(2)}deg)`;
    tensionFill.style.width = `${Math.round((dx / 72) * 100)}%`;
  });

  window.addEventListener('pointerup', () => {
    if (!ramDragging) return;
    ramDragging = false;
    tensionBar.classList.remove('is-visible');
    tensionFill.style.width = '0%';
    const power = ramPullPx > 8 ? 0.55 + (ramPullPx / 72) * 0.7 : 0.9;
    strikeBell(power);
  });

  bellHitArea.addEventListener('click', () => {
    if (ramPullPx > 5) {
      ramPullPx = 0;
      return;
    }
    strikeBell(0.95);
  });
  bellStrikeBtn.addEventListener('click', () => strikeBell(1.05));

  // Strike Wooden Fish
  function strikeMuyu() {
    zenAudio.unlock();
    zenAudio.playWoodenFish(1);

    muyuFishGroup.classList.remove('is-struck');
    muyuMalletGroup.classList.remove('is-struck');
    void muyuFishGroup.offsetWidth;
    muyuFishGroup.classList.add('is-struck');
    muyuMalletGroup.classList.add('is-struck');

    window.setTimeout(() => {
      muyuFishGroup.classList.remove('is-struck');
      muyuMalletGroup.classList.remove('is-struck');
    }, 115);

    addRipple(0.5, 0.5, 2, '220, 174, 114');
    spawnFloatingText(store.getState().meritText, 0.5, 0.36);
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
      if (activeTool === 'bell') strikeBell(1);
      else if (activeTool === 'muyu') strikeMuyu();
      else strikeBowl();
    },
    onShow() {
      resizeRippleCanvas();
    },
    onHide() {
      endBowlRub();
    },
  };
}
