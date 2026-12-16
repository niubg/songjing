/**
 * Blessing Sanctuary Module (祈福禅签 · 莲灯祈愿池)
 */

import { FORTUNES } from '../data/fortunes.js';
import { zenAudio } from '../audio.js';
import { store, getTodayKey } from '../store.js';

const QUICK_WISHES = [
  '平安喜乐，顺遂无忧',
  '父母安康，岁岁常欢',
  '心境澄明，学业事业皆顺',
  '少些焦虑，多些从容',
];

const LANTERN_COLORS = {
  lotus: { petal: '#f2a7b4', core: '#ffe8cc', glow: 'rgba(244, 168, 182, 0.55)' },
  gold: { petal: '#ecc472', core: '#fff2cf', glow: 'rgba(238, 194, 108, 0.55)' },
  jade: { petal: '#eef4ef', core: '#fff9e6', glow: 'rgba(218, 236, 224, 0.52)' },
};

export function initBlessingModule(container, showToast, opts = {}) {
  const { onContextChange } = opts;
  let subTab = 'fortune'; // 'fortune' | 'pond'
  let isShaking = false;
  let currentFortune = null;
  let selectedColor = 'lotus';
  let ripples = [];
  let lanternPositions = [];
  let pondRaf = 0;

  container.innerHTML = `
    <div class="sanctuary-header">
      <div class="segmented-control" role="tablist" aria-label="祈福殿堂">
        <button type="button" class="seg-btn is-active" data-btab="fortune" id="btab-fortune">每日禅签</button>
        <button type="button" class="seg-btn" data-btab="pond" id="btab-pond">莲灯祈愿池</button>
      </div>
      <p class="sanctuary-quote">诚心一念，福慧自生</p>
    </div>

    <div class="blessing-body">
      <!-- 1. DAILY ZEN FORTUNE (每日禅签) -->
      <div class="fortune-stage" id="panel-fortune">
        <div class="zen-panel is-scenic tube-panel">
          <svg class="tube-svg" id="fortune-tube-svg" viewBox="0 0 220 270" xmlns="http://www.w3.org/2000/svg" role="button" tabindex="0" aria-label="点击或摇晃竹签筒求今日禅签">
            <defs>
              <linearGradient id="bambooCyl" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#4e351e" />
                <stop offset="32%" stop-color="#9e7242" />
                <stop offset="65%" stop-color="#7c552d" />
                <stop offset="100%" stop-color="#3c2815" />
              </linearGradient>
              <linearGradient id="slipWood" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#c9a56f" />
                <stop offset="100%" stop-color="#eed5a3" />
              </linearGradient>
            </defs>

            <!-- Background Bamboo Slips -->
            <g>
              <rect x="78" y="34" width="9" height="90" rx="2" fill="url(#slipWood)" transform="rotate(-10 82 90)" />
              <rect x="92" y="28" width="9" height="95" rx="2" fill="url(#slipWood)" transform="rotate(-4 96 90)" />
              <rect x="119" y="30" width="9" height="95" rx="2" fill="url(#slipWood)" transform="rotate(5 123 90)" />
              <rect x="132" y="36" width="9" height="90" rx="2" fill="url(#slipWood)" transform="rotate(11 136 90)" />
            </g>

            <!-- Highlighted Rising Fortune Stick -->
            <g id="rising-stick">
              <rect x="105" y="22" width="11" height="106" rx="2" fill="#f3dcb0" stroke="#a63c2c" stroke-width="1" />
              <rect x="105" y="22" width="11" height="16" rx="2" fill="#b53b2a" />
            </g>

            <!-- Bamboo Cylinder -->
            <path d="M68 92 L74 236 C74 246, 146 246, 146 236 L152 92 Z" fill="url(#bambooCyl)" stroke="#b38a56" stroke-width="1.4" />
            <ellipse cx="110" cy="92" rx="42" ry="10" fill="#2b1c0e" stroke="#caa36d" stroke-width="1.6" />
            <!-- Bamboo Joint Ring -->
            <path d="M72 164 Q110 174 148 164" fill="none" stroke="#472f19" stroke-width="4" />
            <path d="M72 162 Q110 172 148 162" fill="none" stroke="#c79e65" stroke-width="1.2" opacity="0.6" />

            <!-- Carved Seal Badge on Cylinder -->
            <rect x="95" y="114" width="30" height="42" rx="3" fill="#8b281c" stroke="#e4c382" stroke-width="1" />
            <text x="110" y="132" text-anchor="middle" fill="#f5e7c8" font-size="14" font-family="serif">清</text>
            <text x="110" y="149" text-anchor="middle" fill="#f5e7c8" font-size="14" font-family="serif">签</text>
          </svg>

          <button type="button" class="pill-btn is-primary" id="draw-fortune-btn">诚心摇签</button>
          <p class="instrument-hint" style="margin:0;">点击签筒求得今日指引 · 手机端摇一摇亦可</p>
        </div>

        <div class="fortune-card" id="fortune-card-area">
          <!-- Populated dynamically -->
        </div>
      </div>

      <!-- 2. MOONLIT LOTUS WISH POND (莲灯祈愿池) -->
      <div class="zen-panel pond-panel" id="panel-pond" hidden>
        <div class="pond-canvas-wrap" id="pond-canvas-wrap">
          <canvas id="pond-canvas"></canvas>
          <div class="pond-wish-tooltip" id="pond-wish-tooltip" hidden></div>
        </div>

        <div class="pond-composer">
          <div class="wish-quick-tags">
            ${QUICK_WISHES.map((w) => `<button type="button" class="wish-chip" data-quick="${w}">${w}</button>`).join('')}
          </div>
          <div class="wish-input-row">
            <input type="text" class="wish-input" id="wish-text-input" maxlength="36" placeholder="写下一句真诚心愿，随莲灯缓缓入池…" aria-label="输入祈愿心语" />
            <div class="lantern-color-picker" aria-label="莲灯颜色">
              <button type="button" class="color-dot is-active" data-lcolor="lotus" style="background:#f2a7b4;" title="莲粉色"></button>
              <button type="button" class="color-dot" data-lcolor="gold" style="background:#ecc472;" title="琥珀金"></button>
              <button type="button" class="color-dot" data-lcolor="jade" style="background:#eef4ef;" title="玉白色"></button>
            </div>
            <button type="button" class="pill-btn is-primary" id="launch-lantern-btn">放一盏莲灯</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const panelFortune = container.querySelector('#panel-fortune');
  const panelPond = container.querySelector('#panel-pond');
  const tubeSvg = container.querySelector('#fortune-tube-svg');
  const drawBtn = container.querySelector('#draw-fortune-btn');
  const cardArea = container.querySelector('#fortune-card-area');

  const pondWrap = container.querySelector('#pond-canvas-wrap');
  const pondCanvas = container.querySelector('#pond-canvas');
  const pondCtx = pondCanvas.getContext('2d');
  const pondTooltip = container.querySelector('#pond-wish-tooltip');
  const wishInput = container.querySelector('#wish-text-input');
  const launchBtn = container.querySelector('#launch-lantern-btn');

  // Fortune Card Rendering
  function renderFortuneCard(f) {
    if (!f) {
      cardArea.innerHTML = `
        <div style="margin:auto; text-align:center; padding:24px 12px;">
          <p style="font-family:var(--font-calligraphy); font-size:28px; color:hsl(6,62%,44%); margin:0 0 10px;">一念澄心，静候佳音</p>
          <p style="margin:0; font-size:15px; opacity:0.75; line-height:1.8;">点击左侧竹签筒或「诚心摇签」，为今日求一支温和明朗的禅意指引。</p>
        </div>
      `;
      return;
    }

    currentFortune = f;
    cardArea.innerHTML = `
      <div>
        <div class="fortune-card-top">
          <div>
            <div class="fortune-number">${f.number} · 清境禅签</div>
            <h3 class="fortune-title">${f.title}</h3>
          </div>
          <span class="fortune-rank-seal">${f.rank}</span>
        </div>

        <blockquote class="fortune-poem" style="margin-top:16px;">
          ${f.poem.join('<br />')}
        </blockquote>

        <p class="fortune-meaning" style="margin-top:16px;">${f.meaning}</p>
      </div>

      <div>
        <div class="fortune-yiji">
          <div class="yiji-item"><span class="yiji-tag is-yi">宜</span><span>${f.yi}</span></div>
          <div class="yiji-item"><span class="yiji-tag is-ji">忌</span><span>${f.ji}</span></div>
        </div>
        <div class="fortune-actions">
          <button type="button" class="pill-btn is-primary" id="save-fortune-card-btn" style="color:var(--text-on-gold);">保存禅签卡片</button>
          <button type="button" class="pill-btn" id="redraw-fortune-btn" style="color:hsl(28,18%,20%); border-color:rgba(40,30,20,0.22);">另求一签</button>
        </div>
      </div>
    `;

    cardArea.querySelector('#save-fortune-card-btn').addEventListener('click', downloadFortunePoster);
    cardArea.querySelector('#redraw-fortune-btn').addEventListener('click', () => shakeAndDraw(true));
  }

  function shakeAndDraw(forceNew = false) {
    if (isShaking) return;
    zenAudio.unlock();

    // If user already drew today and didn't request redraw, remind gently
    const saved = store.getState().dailyFortune;
    if (!forceNew && saved && saved.date === getTodayKey()) {
      const f = FORTUNES.find((item) => item.id === saved.id);
      if (f) {
        renderFortuneCard(f);
        tubeSvg.classList.add('is-drawn');
        showToast('今日已请得禅签（可点“另求一签”重摇）');
        return;
      }
    }

    isShaking = true;
    tubeSvg.classList.remove('is-drawn');
    tubeSvg.classList.add('is-shaking');
    zenAudio.playBambooRattle();

    window.setTimeout(() => {
      tubeSvg.classList.remove('is-shaking');
      tubeSvg.classList.add('is-drawn');
      const picked = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
      store.setDailyFortune(picked.id, `${picked.number} · ${picked.title}`);
      renderFortuneCard(picked);
      zenAudio.playYinqing();
      isShaking = false;
    }, 680);
  }

  function downloadFortunePoster() {
    if (!currentFortune) return;
    const f = currentFortune;
    const canvas = document.createElement('canvas');
    canvas.width = 750;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');

    // Warm Xuan paper background
    ctx.fillStyle = '#f3ebda';
    ctx.fillRect(0, 0, 750, 1080);

    // Traditional vermilion double border (朱丝栏)
    ctx.strokeStyle = 'rgba(181, 59, 42, 0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, 678, 1008);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(48, 48, 654, 984);

    // Header
    ctx.fillStyle = '#6e5c48';
    ctx.font = '24px "Noto Serif SC", serif';
    ctx.fillText(`${f.number} · 清境禅院`, 84, 118);

    ctx.fillStyle = '#221c16';
    ctx.font = 'bold 54px "Noto Serif SC", serif';
    ctx.fillText(f.title, 84, 186);

    // Rank Seal Stamp
    ctx.strokeStyle = '#b53b2a';
    ctx.lineWidth = 3;
    ctx.strokeRect(540, 104, 126, 56);
    ctx.fillStyle = '#b53b2a';
    ctx.font = 'bold 30px "Noto Serif SC", serif';
    ctx.fillText(f.rank, 558, 143);

    // Poem
    ctx.fillStyle = 'rgba(181, 59, 42, 0.06)';
    ctx.fillRect(84, 244, 582, 270);
    ctx.fillStyle = '#b53b2a';
    ctx.fillRect(84, 244, 6, 270);

    ctx.fillStyle = '#241c15';
    ctx.font = '34px "Noto Serif SC", serif';
    f.poem.forEach((line, i) => {
      ctx.fillText(line, 118, 306 + i * 58);
    });

    // Meaning wrapped cleanly
    ctx.fillStyle = '#3a2e23';
    ctx.font = '26px "Noto Serif SC", serif';
    let y = 588;
    let line = '';
    for (const ch of f.meaning) {
      if (ctx.measureText(line + ch).width > 576) {
        ctx.fillText(line, 84, y);
        line = ch;
        y += 44;
      } else {
        line += ch;
      }
    }
    if (line) ctx.fillText(line, 84, y);

    // Yi / Ji
    ctx.fillStyle = '#2c5b46';
    ctx.font = '24px "Noto Serif SC", serif';
    ctx.fillText(`宜：${f.yi}`, 84, 860);
    ctx.fillStyle = '#a03628';
    ctx.fillText(`忌：${f.ji}`, 84, 904);

    // Footer Seal
    ctx.fillStyle = '#b53b2a';
    ctx.fillRect(580, 934, 82, 52);
    ctx.fillStyle = '#f8efe0';
    ctx.font = '24px serif';
    ctx.fillText('清境印', 586, 969);

    ctx.fillStyle = '#8b7a68';
    ctx.font = '20px serif';
    ctx.fillText(`求签日期：${getTodayKey()}`, 84, 970);

    const link = document.createElement('a');
    link.download = `清境禅签-${f.title}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('已保存今日禅签图文卡片');
  }

  tubeSvg.addEventListener('click', () => shakeAndDraw(false));
  drawBtn.addEventListener('click', () => shakeAndDraw(false));

  // Optional mobile accelerometer shake detection
  let lastShakeTime = 0;
  window.addEventListener('devicemotion', (e) => {
    if (subTab !== 'fortune' || container.hidden || isShaking) return;
    const acc = e.accelerationIncludingGravity;
    if (!acc) return;
    const mag = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);
    const now = Date.now();
    if (mag > 34 && now - lastShakeTime > 1800) {
      lastShakeTime = now;
      shakeAndDraw(true);
    }
  });

  // =========================================================================
  // Moonlit Lotus Wish Pond Canvas (莲灯祈愿池)
  // =========================================================================

  function syncLanternPositions() {
    const wishes = store.getState().wishes;
    const existingMap = new Map(lanternPositions.map((l) => [l.id, l]));
    lanternPositions = wishes.map((w, idx) => {
      const prev = existingMap.get(w.id);
      if (prev) return prev;
      return {
        id: w.id,
        text: w.text,
        color: w.color || 'lotus',
        nx: w.x ?? 0.2 + ((idx * 0.23) % 0.6),
        ny: w.y ?? 0.35 + ((idx * 0.17) % 0.45),
        vx: (Math.random() - 0.5) * 0.00018,
        vy: (Math.random() - 0.5) * 0.0001,
        phase: Math.random() * Math.PI * 2,
      };
    });
  }

  function resizePondCanvas() {
    const rect = pondWrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    pondCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    pondCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    pondCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizePondCanvas);

  function renderPond(time) {
    if (subTab !== 'pond' || container.hidden) {
      pondRaf = 0;
      return;
    }

    const rect = pondWrap.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w < 10 || h < 10) {
      pondRaf = requestAnimationFrame(renderPond);
      return;
    }

    pondCtx.clearRect(0, 0, w, h);

    // Moonlit shimmer bands on pond water
    const moonX = w * 0.5;
    const moonGrad = pondCtx.createRadialGradient(moonX, h * 0.18, 4, moonX, h * 0.22, h * 0.72);
    moonGrad.addColorStop(0, 'rgba(232, 224, 198, 0.16)');
    moonGrad.addColorStop(0.45, 'rgba(128, 152, 168, 0.07)');
    moonGrad.addColorStop(1, 'rgba(10, 14, 18, 0)');
    pondCtx.fillStyle = moonGrad;
    pondCtx.fillRect(0, 0, w, h);

    // Expanding water ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += 0.9;
      rp.alpha -= 0.01;
      if (rp.alpha <= 0) {
        ripples.splice(i, 1);
        continue;
      }
      pondCtx.strokeStyle = `rgba(218, 228, 232, ${rp.alpha.toFixed(3)})`;
      pondCtx.lineWidth = 1.2;
      pondCtx.beginPath();
      pondCtx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.42, 0, 0, Math.PI * 2);
      pondCtx.stroke();
    }

    // Drifting glowing paper Lotus Lanterns
    for (const l of lanternPositions) {
      l.nx += l.vx;
      l.ny += l.vy;
      if (l.nx < 0.12 || l.nx > 0.88) l.vx *= -1;
      if (l.ny < 0.28 || l.ny > 0.84) l.vy *= -1;

      const lx = l.nx * w;
      const ly = l.ny * h + Math.sin(time * 0.0016 + l.phase) * 3;
      const pal = LANTERN_COLORS[l.color] || LANTERN_COLORS.lotus;

      // Water reflection glow beneath lantern
      const glow = pondCtx.createRadialGradient(lx, ly + 8, 2, lx, ly + 8, 42);
      glow.addColorStop(0, pal.glow);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      pondCtx.fillStyle = glow;
      pondCtx.beginPath();
      pondCtx.ellipse(lx, ly + 10, 42, 18, 0, 0, Math.PI * 2);
      pondCtx.fill();

      // Lilypad base
      pondCtx.fillStyle = 'rgba(54, 88, 66, 0.88)';
      pondCtx.beginPath();
      pondCtx.ellipse(lx, ly + 6, 20, 7, 0, 0, Math.PI * 2);
      pondCtx.fill();

      // Layered Lotus Petals
      pondCtx.fillStyle = pal.petal;
      for (let p = -2; p <= 2; p++) {
        pondCtx.save();
        pondCtx.translate(lx + p * 4.2, ly + 1);
        pondCtx.rotate(p * 0.26);
        pondCtx.beginPath();
        pondCtx.ellipse(0, -6, 5.5, 11, 0, 0, Math.PI * 2);
        pondCtx.fill();
        pondCtx.restore();
      }

      // Inner Warm Candle Flame
      const flicker = 0.85 + 0.15 * Math.sin(time * 0.008 + l.phase);
      pondCtx.fillStyle = pal.core;
      pondCtx.beginPath();
      pondCtx.arc(lx, ly - 5, 4.5 * flicker, 0, Math.PI * 2);
      pondCtx.fill();

      // Subtle floating label underneath
      pondCtx.fillStyle = 'rgba(244, 236, 222, 0.78)';
      pondCtx.font = '12px "Noto Serif SC", serif';
      pondCtx.textAlign = 'center';
      const shortText = l.text.length > 9 ? `${l.text.slice(0, 9)}…` : l.text;
      pondCtx.fillText(shortText, lx, ly + 26);
    }

    pondRaf = requestAnimationFrame(renderPond);
  }

  pondWrap.addEventListener('click', (e) => {
    const rect = pondWrap.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    zenAudio.unlock();
    zenAudio.playWaterDrop();
    ripples.push({ x: cx, y: cy, r: 6, alpha: 0.58 });

    // Check if clicked near a lantern
    const hit = lanternPositions.find((l) => {
      const lx = l.nx * rect.width;
      const ly = l.ny * rect.height;
      return Math.hypot(cx - lx, cy - ly) < 34;
    });

    if (hit) {
      pondTooltip.textContent = `心愿莲灯：「${hit.text}」`;
      pondTooltip.hidden = false;
      window.clearTimeout(pondTooltip._hideTimer);
      pondTooltip._hideTimer = window.setTimeout(() => {
        pondTooltip.hidden = true;
      }, 3600);
    }
  });

  function launchWishLantern() {
    const text = wishInput.value.trim();
    if (!text) {
      showToast('请先写下一句祈愿心语');
      wishInput.focus();
      return;
    }
    zenAudio.unlock();
    zenAudio.playWaterDrop();
    const wish = store.addWish(text, selectedColor);
    wishInput.value = '';
    syncLanternPositions();
    if (wish) {
      const rect = pondWrap.getBoundingClientRect();
      ripples.push({ x: wish.x * rect.width, y: wish.y * rect.height, r: 8, alpha: 0.75 });
    }
    showToast('莲灯已入清池，愿心顺遂');
  }

  launchBtn.addEventListener('click', launchWishLantern);
  wishInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') launchWishLantern();
  });

  container.querySelectorAll('[data-quick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      wishInput.value = btn.dataset.quick;
      wishInput.focus();
    });
  });

  container.querySelectorAll('[data-lcolor]').forEach((dot) => {
    dot.addEventListener('click', () => {
      selectedColor = dot.dataset.lcolor;
      container.querySelectorAll('[data-lcolor]').forEach((d) =>
        d.classList.toggle('is-active', d.dataset.lcolor === selectedColor)
      );
    });
  });

  // Sub-tab switch (Fortune vs Pond)
  container.querySelectorAll('[data-btab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      subTab = btn.dataset.btab;
      container.querySelectorAll('[data-btab]').forEach((b) =>
        b.classList.toggle('is-active', b.dataset.btab === subTab)
      );
      panelFortune.hidden = subTab !== 'fortune';
      panelPond.hidden = subTab !== 'pond';
      if (subTab === 'pond') {
        resizePondCanvas();
        syncLanternPositions();
        if (!pondRaf) pondRaf = requestAnimationFrame(renderPond);
      }
      onContextChange?.(subTab === 'pond' ? 'blessing:pond' : 'blessing');
    });
  });

  // Restore today's fortune if already drawn
  const saved = store.getState().dailyFortune;
  if (saved && saved.date === getTodayKey()) {
    const f = FORTUNES.find((item) => item.id === saved.id);
    if (f) {
      renderFortuneCard(f);
      tubeSvg.classList.add('is-drawn');
    } else {
      renderFortuneCard(null);
    }
  } else {
    renderFortuneCard(null);
  }

  syncLanternPositions();

  return {
    getContext() {
      return subTab === 'pond' ? 'blessing:pond' : 'blessing';
    },
    handleSpace() {
      if (subTab === 'fortune') shakeAndDraw(false);
    },
    onShow() {
      if (subTab === 'pond') {
        resizePondCanvas();
        if (!pondRaf) pondRaf = requestAnimationFrame(renderPond);
      }
    },
  };
}
