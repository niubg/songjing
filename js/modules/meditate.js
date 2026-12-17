/**
 * Meditation Sanctuary Module (打坐 · 一炷香 · 调息)
 */

import { zenAudio } from '../audio.js';
import { store } from '../store.js';

const DURATIONS = [
  { mins: 1, label: '一分体验' },
  { mins: 5, label: '半炷香 (5分)' },
  { mins: 15, label: '一炷香 (15分)' },
  { mins: 30, label: '半时辰 (30分)' },
  { mins: 60, label: '一时辰 (60分)' },
];

const PATTERNS = [
  { id: 'box', name: '安般箱式调息', desc: '吸 4 · 屏 4 · 呼 4 · 止 4', phases: [4, 4, 4, 4] },
  { id: 'sleep', name: '静心安眠吐纳', desc: '吸 4 · 屏 7 · 呼 8', phases: [4, 7, 8, 0] },
  { id: 'calm', name: '自然深长呼吸', desc: '吸 4 · 屏 2 · 呼 6', phases: [4, 2, 6, 0] },
  { id: 'free', name: '自由默坐观心', desc: '无节律提示，随息自然', phases: null },
];

export function initMeditateModule(container, showToast, setZenFocus, opts = {}) {
  const { onSelectScene, onOpenGallery, onEnterWorld } = opts;
  let durationSec = 15 * 60;
  let remainingSec = durationSec;
  let patternId = 'box';
  let running = false;
  let breathCueAudio = true;
  let lastTickMs = 0;
  let elapsedBreathMs = 0;
  let lastPhaseIdx = -1;
  let rafId = 0;
  let smokeParticles = [];

  container.innerHTML = `
    <div id="meditate-scene-strip"></div>

    <div class="meditate-layout">
      <div class="zen-panel is-scenic meditate-arena" id="meditate-arena">
        <canvas id="incense-smoke-canvas"></canvas>

        <div class="meditate-top-readout">
          <div class="meditate-timer" id="med-timer-display">15:00</div>
          <div class="meditate-phase-label" id="med-phase-label">整衣端坐 · 心安自定</div>
        </div>

        <div class="breath-stage" aria-hidden="true">
          <div class="breath-halo-outer" id="breath-halo-outer"></div>
          <div class="breath-halo-inner" id="breath-halo-inner"></div>
          <svg class="breath-lotus-svg" id="breath-lotus-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <g fill="none" stroke="var(--accent-gold)" stroke-width="1.8" stroke-linejoin="round">
              <path d="M50 18 C58 34, 62 48, 50 66 C38 48, 42 34, 50 18 Z" fill="rgba(212, 174, 102, 0.14)" />
              <path d="M50 66 C36 56, 26 42, 24 28 C36 32, 44 44, 50 66 Z" fill="rgba(212, 174, 102, 0.08)" />
              <path d="M50 66 C64 56, 74 42, 76 28 C64 32, 56 44, 50 66 Z" fill="rgba(212, 174, 102, 0.08)" />
              <path d="M50 68 C32 64, 16 54, 12 42 C24 44, 38 52, 50 68 Z" />
              <path d="M50 68 C68 64, 84 54, 88 42 C76 44, 62 52, 50 68 Z" />
              <path d="M26 76 Q50 84 74 76" stroke-linecap="round" />
            </g>
          </svg>
        </div>

        <!-- Bronze Incense Burner + Burning Stick (一炷香) -->
        <div class="incense-altar">
          <svg class="incense-svg" viewBox="0 0 160 140" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="burnerBronze" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#3c2f1d" />
                <stop offset="42%" stop-color="#9e8048" />
                <stop offset="72%" stop-color="#5c492a" />
                <stop offset="100%" stop-color="#2c2214" />
              </linearGradient>
            </defs>

            <!-- Burning Incense Stick (height updates smoothly from y=14 down to y=82) -->
            <line id="incense-bamboo-stem" x1="80" y1="84" x2="80" y2="96" stroke="#7d4a26" stroke-width="2" />
            <line id="incense-stick-body" x1="80" y1="16" x2="80" y2="85" stroke="#b98e54" stroke-width="3.2" stroke-linecap="round" />
            <circle id="incense-ember" cx="80" cy="16" r="2.8" fill="#e85c35" />

            <!-- Xuande Bronze Tripod Burner (宣德铜炉) -->
            <path d="M44 92 C44 114, 58 126, 80 126 C102 126, 116 114, 116 92 Z" fill="url(#burnerBronze)" stroke="#b39255" stroke-width="1.2" />
            <ellipse cx="80" cy="92" rx="36" ry="7" fill="#2e2418" stroke="#c8a869" stroke-width="1.4" />
            <!-- Incense Ash Mound -->
            <ellipse cx="80" cy="92" rx="26" ry="4" fill="#6f6a63" opacity="0.7" />
            <!-- Loop Ears -->
            <path d="M44 96 C34 94, 34 106, 46 106" fill="none" stroke="#9e8048" stroke-width="3.2" stroke-linecap="round" />
            <path d="M116 96 C126 94, 126 106, 114 106" fill="none" stroke="#9e8048" stroke-width="3.2" stroke-linecap="round" />
            <!-- Tripod Legs -->
            <path d="M58 122 L54 134 M102 122 L106 134 M80 125 L80 135" stroke="#6b5531" stroke-width="4" stroke-linecap="round" />
          </svg>
        </div>

        <div class="instrument-controls">
          <button type="button" class="pill-btn is-primary" id="med-start-btn">燃香起坐</button>
          <button type="button" class="pill-btn" id="med-reset-btn">重设</button>
          <button type="button" class="pill-btn is-active" id="med-cue-btn">换气轻磬：开</button>
          <button type="button" class="pill-btn" id="med-focus-btn">沉浸禅定</button>
          <button type="button" class="pill-btn" id="med-enter-world-btn">化身入堂打坐</button>
          <button type="button" class="pill-btn" id="med-scenic-btn" title="隐藏导航栏静静赏景">净屏赏景</button>
        </div>
      </div>

      <aside class="zen-panel meditate-sidebar">
        <div>
          <h3 class="side-section-title">香时择定</h3>
          <div class="preset-grid" id="med-duration-grid">
            ${DURATIONS.map(
              (d) =>
                `<button type="button" class="pill-btn ${d.mins === 15 ? 'is-active' : ''}" data-mins="${d.mins}">${d.label}</button>`
            ).join('')}
          </div>
        </div>

        <div>
          <h3 class="side-section-title">调息法门</h3>
          <div class="pattern-list" id="med-pattern-list">
            ${PATTERNS.map(
              (p) => `
              <button type="button" class="pattern-btn ${p.id === 'box' ? 'is-active' : ''}" data-pattern="${p.id}">
                <strong>${p.name}</strong>
                <span>${p.desc}</span>
              </button>
            `
            ).join('')}
          </div>
        </div>

        <div class="counter-badge" style="justify-content:center;">
          累计静坐 <strong id="med-total-mins">0</strong> 分钟 · 燃香 <strong id="med-total-incense">0</strong> 炷
        </div>
      </aside>
    </div>
  `;

  const arena = container.querySelector('#meditate-arena');
  const smokeCanvas = container.querySelector('#incense-smoke-canvas');
  const smokeCtx = smokeCanvas.getContext('2d');

  const timerDisplay = container.querySelector('#med-timer-display');
  const phaseLabel = container.querySelector('#med-phase-label');
  const haloOuter = container.querySelector('#breath-halo-outer');
  const haloInner = container.querySelector('#breath-halo-inner');
  const lotusSvg = container.querySelector('#breath-lotus-svg');

  const incenseStick = container.querySelector('#incense-stick-body');
  const incenseEmber = container.querySelector('#incense-ember');

  const startBtn = container.querySelector('#med-start-btn');
  const resetBtn = container.querySelector('#med-reset-btn');
  const cueBtn = container.querySelector('#med-cue-btn');
  const focusBtn = container.querySelector('#med-focus-btn');
  const scenicBtn = container.querySelector('#med-scenic-btn');
  const totalMinsEl = container.querySelector('#med-total-mins');
  const totalIncenseEl = container.querySelector('#med-total-incense');

  if (onSelectScene) {
    import('./scenes.js').then(({ mountSceneStrip }) => {
      mountSceneStrip(
        container.querySelector('#meditate-scene-strip'),
        onSelectScene,
        onOpenGallery,
        false
      );
    });
  }

  function resizeSmokeCanvas() {
    const rect = arena.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    smokeCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    smokeCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    smokeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeSmokeCanvas);
  resizeSmokeCanvas();

  function formatMMSS(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function updateIncenseVisual() {
    const ratio = durationSec > 0 ? Math.max(0, Math.min(1, remainingSec / durationSec)) : 1;
    // Tip travels from y=16 (full) down to y=82 (burned)
    const tipY = 82 - ratio * 66;
    incenseStick.setAttribute('y1', tipY.toFixed(1));
    incenseEmber.setAttribute('cy', tipY.toFixed(1));
    incenseEmber.setAttribute('opacity', running ? '1' : '0.35');
  }

  function stepSmoke(time) {
    const rect = arena.getBoundingClientRect();
    smokeCtx.clearRect(0, 0, rect.width, rect.height);

    // Emit gentle curling smoke particles from incense tip
    if (running || smokeParticles.length > 0) {
      if (running && Math.random() < 0.45) {
        const emberRect = incenseEmber.getBoundingClientRect();
        const arenaRect = arena.getBoundingClientRect();
        const sx = emberRect.left - arenaRect.left + emberRect.width / 2;
        const sy = emberRect.top - arenaRect.top + emberRect.height / 2;
        smokeParticles.push({
          x: sx || rect.width / 2,
          y: sy || rect.height * 0.65,
          vx: (Math.random() - 0.5) * 0.25,
          vy: -0.65 - Math.random() * 0.4,
          r: 2.5 + Math.random() * 2.5,
          alpha: 0.28,
          phase: Math.random() * Math.PI * 2,
        });
      }

      for (let i = smokeParticles.length - 1; i >= 0; i--) {
        const p = smokeParticles[i];
        p.x += p.vx + Math.sin(time * 0.002 + p.phase + p.y * 0.025) * 0.36;
        p.y += p.vy;
        p.r += 0.14;
        p.alpha -= 0.0014;
        if (p.alpha <= 0 || p.y < 10) {
          smokeParticles.splice(i, 1);
          continue;
        }
        smokeCtx.fillStyle = `rgba(226, 218, 206, ${p.alpha.toFixed(3)})`;
        smokeCtx.beginPath();
        smokeCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        smokeCtx.fill();
      }
    }
  }

  function updateBreathVisual(dtMs) {
    const pattern = PATTERNS.find((p) => p.id === patternId);
    if (!pattern || !pattern.phases) {
      phaseLabel.textContent = running ? '随息观心 · 安住当下' : '整衣端坐 · 心安自定';
      const gentle = 1 + 0.08 * Math.sin(performance.now() * 0.0012);
      haloOuter.style.transform = `scale(${gentle.toFixed(3)})`;
      haloInner.style.transform = `scale(${gentle.toFixed(3)})`;
      lotusSvg.style.transform = `scale(${gentle.toFixed(3)})`;
      return;
    }

    const [inhale, hold1, exhale, hold2] = pattern.phases;
    const totalCycle = (inhale + hold1 + exhale + hold2) * 1000;
    elapsedBreathMs = (elapsedBreathMs + dtMs) % totalCycle;

    const tSec = elapsedBreathMs / 1000;
    let phaseIdx = 0;
    let label = '吸气';
    let scale = 1;

    if (tSec < inhale) {
      phaseIdx = 0;
      const p = tSec / inhale;
      const eased = 0.5 - 0.5 * Math.cos(p * Math.PI);
      scale = 0.78 + eased * 0.44;
      label = `缓慢吸气 · ${Math.ceil(inhale - tSec)}`;
    } else if (tSec < inhale + hold1) {
      phaseIdx = 1;
      scale = 1.22;
      label = `轻柔屏息 · ${Math.ceil(inhale + hold1 - tSec)}`;
    } else if (tSec < inhale + hold1 + exhale) {
      phaseIdx = 2;
      const p = (tSec - inhale - hold1) / exhale;
      const eased = 0.5 - 0.5 * Math.cos(p * Math.PI);
      scale = 1.22 - eased * 0.44;
      label = `悠长呼气 · ${Math.ceil(inhale + hold1 + exhale - tSec)}`;
    } else {
      phaseIdx = 3;
      scale = 0.78;
      label = `止息片刻 · ${Math.ceil(inhale + hold1 + exhale + hold2 - tSec)}`;
    }

    if (phaseIdx !== lastPhaseIdx && running) {
      lastPhaseIdx = phaseIdx;
      if (breathCueAudio && (phaseIdx === 0 || phaseIdx === 2)) {
        zenAudio.playBeadClick();
      }
    }

    phaseLabel.textContent = label;
    haloOuter.style.transform = `scale(${scale.toFixed(3)})`;
    haloInner.style.transform = `scale(${(0.86 + (scale - 0.78) * 0.75).toFixed(3)})`;
    lotusSvg.style.transform = `scale(${(0.92 + (scale - 0.78) * 0.35).toFixed(3)})`;
  }

  function loop(now) {
    if (!lastTickMs) lastTickMs = now;
    const dtMs = Math.min(120, now - lastTickMs);
    lastTickMs = now;

    if (running) {
      remainingSec = Math.max(0, remainingSec - dtMs / 1000);
      timerDisplay.textContent = formatMMSS(remainingSec);
      updateIncenseVisual();
      updateBreathVisual(dtMs);

      if (remainingSec <= 0) {
        completeMeditation();
      }
    }

    stepSmoke(now);
    if (running || smokeParticles.length > 0) {
      rafId = requestAnimationFrame(loop);
    } else {
      rafId = 0;
    }
  }

  function completeMeditation() {
    running = false;
    setZenFocus(false);
    startBtn.textContent = '燃香起坐';
    startBtn.classList.add('is-primary');
    phaseLabel.textContent = '香消定圆 · 身心清朗';
    zenAudio.playTempleBell(0.95);
    const mins = Math.max(1, Math.round(durationSec / 60));
    store.recordMeditation(mins, true);
    showToast(`一炷香静坐圆满（${mins} 分钟）`);
    remainingSec = durationSec;
    timerDisplay.textContent = formatMMSS(remainingSec);
    updateIncenseVisual();
  }

  function startOrPause() {
    zenAudio.unlock();
    if (!running) {
      if (remainingSec <= 0) remainingSec = durationSec;
      running = true;
      lastTickMs = 0;
      elapsedBreathMs = 0;
      lastPhaseIdx = -1;
      zenAudio.playYinqing();
      startBtn.textContent = '暂止调息';
      startBtn.classList.remove('is-primary');
      if (!rafId) rafId = requestAnimationFrame(loop);
    } else {
      running = false;
      startBtn.textContent = '继续静坐';
      startBtn.classList.add('is-primary');
      phaseLabel.textContent = '静坐暂歇 · 心意仍澄';
    }
  }

  startBtn.addEventListener('click', startOrPause);

  resetBtn.addEventListener('click', () => {
    running = false;
    setZenFocus(false);
    remainingSec = durationSec;
    elapsedBreathMs = 0;
    lastPhaseIdx = -1;
    timerDisplay.textContent = formatMMSS(remainingSec);
    startBtn.textContent = '燃香起坐';
    startBtn.classList.add('is-primary');
    phaseLabel.textContent = '整衣端坐 · 心安自定';
    haloOuter.style.transform = 'scale(1)';
    haloInner.style.transform = 'scale(1)';
    lotusSvg.style.transform = 'scale(1)';
    updateIncenseVisual();
  });

  cueBtn.addEventListener('click', () => {
    breathCueAudio = !breathCueAudio;
    cueBtn.textContent = `换气轻磬：${breathCueAudio ? '开' : '关'}`;
    cueBtn.classList.toggle('is-active', breathCueAudio);
  });

  focusBtn.addEventListener('click', () => {
    const next = document.body.dataset.zenFocus !== 'true';
    setZenFocus(next);
    if (next && !running) startOrPause();
  });

  scenicBtn.addEventListener('click', () => {
    const next = document.body.dataset.zenFocus !== 'true';
    setZenFocus(next);
  });

  container.querySelector('#med-enter-world-btn')?.addEventListener('click', () => {
    if (running) {
      running = false;
      setZenFocus(false);
      startBtn.textContent = '继续静坐';
      startBtn.classList.add('is-primary');
    }
    onEnterWorld?.(store.getState().scene);
  });

  // Duration presets
  container.querySelectorAll('[data-mins]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (running) return showToast('请先暂止当前静坐再更换香时');
      const mins = Number(btn.dataset.mins);
      durationSec = mins * 60;
      remainingSec = durationSec;
      timerDisplay.textContent = formatMMSS(remainingSec);
      container.querySelectorAll('[data-mins]').forEach((b) =>
        b.classList.toggle('is-active', Number(b.dataset.mins) === mins)
      );
      updateIncenseVisual();
    });
  });

  // Breathing patterns
  container.querySelectorAll('[data-pattern]').forEach((btn) => {
    btn.addEventListener('click', () => {
      patternId = btn.dataset.pattern;
      elapsedBreathMs = 0;
      lastPhaseIdx = -1;
      container.querySelectorAll('[data-pattern]').forEach((b) =>
        b.classList.toggle('is-active', b.dataset.pattern === patternId)
      );
      if (!running) {
        const p = PATTERNS.find((x) => x.id === patternId);
        phaseLabel.textContent = p ? p.name : '整衣端坐';
      }
    });
  });

  function syncFromStore(s) {
    totalMinsEl.textContent = String(s.meditateMinutes);
    totalIncenseEl.textContent = String(s.incenseBurned);
  }

  store.subscribe(syncFromStore);
  syncFromStore(store.getState());
  updateIncenseVisual();

  return {
    handleSpace() {
      startOrPause();
    },
    onShow() {
      resizeSmokeCanvas();
    },
  };
}
