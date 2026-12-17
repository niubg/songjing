/**
 * Game 2: 破妄消烦 · 拂尘净心 (Worry Purifier Bubble & Swipe Slicer)
 * Tap or swipe-slice drifting Worry Bubbles into golden lotus petals;
 * tap Golden Lotuses for area shockwave; spare Peaceful White Lanterns.
 */

import { zenAudio } from '../audio.js';
import { store } from '../store.js';

const WORRY_WORDS = [
  '焦虑',
  '内耗',
  '失眠',
  '拖延',
  '急躁',
  '执念',
  '懊悔',
  '攀比',
  '浮躁',
  '忧虑',
  '疲惫',
  '疑心',
];

function distPointToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function createWorryGame(containerEl, showToast, onQuestProgress) {
  let mode = 'timed'; // 'timed' (60s) | 'endless'
  let status = 'idle'; // 'idle' | 'playing' | 'paused' | 'finished'
  let rafId = null;
  let lastFrameMs = 0;
  let spawnTimerMs = 0;
  let timeLeftMs = 60000;

  let score = 0;
  let cleared = 0;
  let combo = 0;
  let maxCombo = 0;

  let bubbles = [];
  const petals = [];
  const shockwaves = [];
  const trail = [];
  const floatTexts = [];
  let isPointerDown = false;
  let lastPointer = null;

  containerEl.innerHTML = `
    <div class="game-top-bar">
      <div class="segmented-control" role="tablist" aria-label="净心模式切换">
        <button type="button" class="seg-btn is-active" data-worry-mode="timed">限时净心 · 60秒</button>
        <button type="button" class="seg-btn" data-worry-mode="endless">无尽清修</button>
      </div>
      <div class="game-actions-row">
        <button type="button" class="pill-btn" id="worry-settle-btn" hidden>结缘收束</button>
        <button type="button" class="pill-btn is-primary" id="worry-start-btn">拂尘开始</button>
      </div>
    </div>

    <div class="game-hud" aria-live="polite">
      <div class="hud-cell"><span>净心得分</span><strong id="worry-score">0</strong></div>
      <div class="hud-cell"><span>化解烦恼</span><strong id="worry-cleared">0</strong></div>
      <div class="hud-cell"><span>连消数</span><strong id="worry-combo">0</strong></div>
      <div class="hud-cell"><span id="worry-time-label">剩余禅时</span><strong id="worry-time">60s</strong></div>
    </div>

    <div class="game-canvas-stage worry-stage">
      <canvas id="worry-canvas" aria-label="破妄消烦互动画布"></canvas>
      <div class="game-overlay" id="worry-idle-overlay">
        <div class="overlay-card">
          <div class="overlay-kicker">拂尘净心 · 化妄为莲</div>
          <h3>轻点或滑斩烦恼墨泡</h3>
          <p class="overlay-hint">点划玄色「烦恼泡」可化作金色莲瓣并奏五音；<br>点破「金莲」震散方圆二百步杂念；勿扰洁白「静心灯」。</p>
          <button type="button" class="pill-btn is-primary" id="worry-overlay-start">挥拂净心</button>
        </div>
      </div>
      <div class="game-overlay" id="worry-result-overlay" hidden>
        <div class="overlay-card">
          <div class="result-seal">净心</div>
          <h3 id="worry-result-title">一局妄念已涤</h3>
          <div class="result-metrics" id="worry-result-metrics"></div>
          <div class="overlay-actions">
            <button type="button" class="pill-btn is-primary" id="worry-replay-btn">再修一局</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const canvas = containerEl.querySelector('#worry-canvas');
  const ctx = canvas.getContext('2d');
  const modeBtns = Array.from(containerEl.querySelectorAll('[data-worry-mode]'));
  const startBtn = containerEl.querySelector('#worry-start-btn');
  const settleBtn = containerEl.querySelector('#worry-settle-btn');
  const overlayStartBtn = containerEl.querySelector('#worry-overlay-start');
  const replayBtn = containerEl.querySelector('#worry-replay-btn');
  const idleOverlay = containerEl.querySelector('#worry-idle-overlay');
  const resultOverlay = containerEl.querySelector('#worry-result-overlay');

  const scoreEl = containerEl.querySelector('#worry-score');
  const clearedEl = containerEl.querySelector('#worry-cleared');
  const comboEl = containerEl.querySelector('#worry-combo');
  const timeLabelEl = containerEl.querySelector('#worry-time-label');
  const timeEl = containerEl.querySelector('#worry-time');
  const resultTitleEl = containerEl.querySelector('#worry-result-title');
  const resultMetricsEl = containerEl.querySelector('#worry-result-metrics');

  let viewWidth = 600;
  let viewHeight = 380;

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewWidth = rect.width;
    viewHeight = rect.height;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    clearedEl.textContent = String(cleared);
    comboEl.textContent = String(combo);
    if (mode === 'timed') {
      timeLabelEl.textContent = '剩余禅时';
      timeEl.textContent = `${Math.max(0, Math.ceil(timeLeftMs / 1000))}s`;
    } else {
      timeLabelEl.textContent = '累计已化';
      timeEl.textContent = `${store.getState().worriesCleared + cleared}`;
    }
  }

  function spawnBubble() {
    const roll = Math.random();
    const kind = roll < 0.78 ? 'worry' : roll < 0.9 ? 'lotus' : 'lantern';
    const r =
      kind === 'lotus'
        ? 28 + Math.random() * 6
        : kind === 'lantern'
          ? 24 + Math.random() * 5
          : 27 + Math.random() * 11;
    const padX = r + 14;
    const x = padX + Math.random() * Math.max(40, viewWidth - padX * 2);
    const speedBase = mode === 'timed' ? 52 + (60000 - timeLeftMs) * 0.0007 : 56;
    const vy = -(speedBase + Math.random() * 44);
    const word =
      kind === 'lotus'
        ? '金莲'
        : kind === 'lantern'
          ? '静心'
          : WORRY_WORDS[Math.floor(Math.random() * WORRY_WORDS.length)];

    bubbles.push({
      id: Math.random(),
      kind,
      word,
      x,
      baseX: x,
      y: viewHeight + r + 8,
      r,
      vy,
      swayAmp: 12 + Math.random() * 18,
      swayFreq: 1.1 + Math.random() * 1.3,
      phase: Math.random() * Math.PI * 2,
      age: 0,
    });
  }

  function spawnPetalsAndGlow(x, y, color, count = 12) {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.2 + Math.random() * 3.1;
      petals.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.5,
        rot: ang,
        vRot: (Math.random() - 0.5) * 0.16,
        size: 5 + Math.random() * 5,
        color,
        life: 1,
      });
    }
  }

  function purifyBubble(b, fromShockwave = false) {
    if (b.kind === 'lantern') {
      if (fromShockwave) return; // Peaceful lanterns are untouched by golden lotus shockwave!
      combo = 0;
      score = Math.max(0, score - 15);
      zenAudio.playMissSoft();
      floatTexts.push({ x: b.x, y: b.y, text: '不扰清净', color: '#dfd6c4', life: 1 });
      updateHud();
      return;
    }

    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    cleared += 1;
    const mult = 1 + Math.min(1.5, Math.floor(combo / 6) * 0.25);

    if (b.kind === 'lotus') {
      zenAudio.playPerfectBloom();
      zenAudio.haptic(18);
      shockwaves.push({ x: b.x, y: b.y, r: b.r, maxR: 210, life: 1 });
      spawnPetalsAndGlow(b.x, b.y, '#f5d27a', 20);

      let extraCleared = 0;
      const remaining = [];
      for (const other of bubbles) {
        if (other === b) continue;
        if (other.kind === 'worry' && Math.hypot(other.x - b.x, other.y - b.y) <= 210) {
          extraCleared += 1;
          cleared += 1;
          spawnPetalsAndGlow(other.x, other.y, '#e8bc62', 8);
          floatTexts.push({ x: other.x, y: other.y, text: '化莲 +12', color: '#f3d37e', life: 0.9 });
        } else {
          remaining.push(other);
        }
      }
      bubbles = remaining;
      const pts = Math.round((35 + extraCleared * 14) * mult);
      score += pts;
      floatTexts.push({ x: b.x, y: b.y - 12, text: `金莲破妄 +${pts}`, color: '#ffe599', life: 1.15 });
    } else {
      if (!fromShockwave) {
        zenAudio.playPentatonicNote((combo - 1) % 8, 0.85);
        zenAudio.haptic(9);
      }
      const pts = Math.round(10 * mult);
      score += pts;
      spawnPetalsAndGlow(b.x, b.y, '#eac46e', 11);
      floatTexts.push({ x: b.x, y: b.y - 8, text: `化莲 +${pts}`, color: '#f3d37e', life: 0.95 });
    }
    updateHud();
  }

  function hitTestSegment(x1, y1, x2, y2) {
    if (status !== 'playing') return;
    const toProcess = [];
    bubbles = bubbles.filter((b) => {
      const hitDist = distPointToSeg(b.x, b.y, x1, y1, x2, y2);
      if (hitDist <= b.r + 10) {
        toProcess.push(b);
        return false;
      }
      return true;
    });
    for (const b of toProcess) {
      purifyBubble(b, false);
    }
  }

  function startSession() {
    zenAudio.unlock();
    bubbles = [];
    petals.length = 0;
    shockwaves.length = 0;
    floatTexts.length = 0;
    trail.length = 0;
    score = 0;
    cleared = 0;
    combo = 0;
    maxCombo = 0;
    timeLeftMs = 60000;
    spawnTimerMs = 200;
    status = 'playing';
    lastFrameMs = performance.now();
    idleOverlay.hidden = true;
    resultOverlay.hidden = true;
    startBtn.textContent = '重新起局';
    settleBtn.hidden = mode !== 'endless';
    updateHud();
    resizeCanvas();
    for (let i = 0; i < 4; i += 1) spawnBubble();
    startLoop();
  }

  function finishSession(manualSettle = false) {
    stopLoop();
    status = 'finished';
    settleBtn.hidden = true;
    const modeLabel = mode === 'timed' ? '限时净心' : '无尽清修';
    store.recordWorrySession({ cleared, score, modeLabel });
    if (onQuestProgress) onQuestProgress();

    resultTitleEl.textContent =
      manualSettle ? '清修收束，妄念渐寂' : '六十秒净心圆满';
    resultMetricsEl.innerHTML = `
      <div><span>本局得分</span><strong>${score}</strong></div>
      <div><span>化解烦恼</span><strong>${cleared} 念</strong></div>
      <div><span>最高连消</span><strong>${maxCombo}</strong></div>
      <div><span>累计已化</span><strong>${store.getState().worriesCleared} 念</strong></div>
    `;
    resultOverlay.hidden = false;
    zenAudio.playYinqing();
    showToast(`破妄消烦：化解 ${cleared} 念，得分 ${score}`);
  }

  function drawSceneBackdrop(w, h) {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.25, 20, w * 0.5, h * 0.55, Math.max(w, h) * 0.75);
    grad.addColorStop(0, 'rgba(34, 30, 26, 0.88)');
    grad.addColorStop(1, 'rgba(13, 12, 11, 0.96)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Delicate lotus pond water rings at bottom
    ctx.save();
    ctx.strokeStyle = 'rgba(218, 182, 108, 0.08)';
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.94, w * 0.16 * i, 14 * i, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function tick(nowMs) {
    if (status !== 'playing') return;
    const dtMs = Math.min(48, Math.max(4, nowMs - lastFrameMs));
    const dtSec = dtMs / 1000;
    lastFrameMs = nowMs;

    if (mode === 'timed') {
      timeLeftMs -= dtMs;
      if (timeLeftMs <= 0) {
        timeLeftMs = 0;
        updateHud();
        finishSession(false);
        return;
      }
    }

    spawnTimerMs -= dtMs;
    const spawnInterval = mode === 'timed' ? Math.max(360, 760 - (60000 - timeLeftMs) * 0.0055) : 640;
    if (spawnTimerMs <= 0 && bubbles.length < 18) {
      spawnBubble();
      spawnTimerMs = spawnInterval;
    }

    // Update bubbles
    for (let i = bubbles.length - 1; i >= 0; i -= 1) {
      const b = bubbles[i];
      b.age += dtSec;
      b.y += b.vy * dtSec;
      b.x = b.baseX + Math.sin(b.age * b.swayFreq + b.phase) * b.swayAmp;
      b.x = Math.max(b.r + 8, Math.min(viewWidth - b.r - 8, b.x));
      if (b.y < -b.r - 18) {
        bubbles.splice(i, 1);
      }
    }

    drawSceneBackdrop(viewWidth, viewHeight);

    // Shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
      const sw = shockwaves[i];
      sw.r += (sw.maxR - sw.r) * 0.16;
      sw.life -= 0.036;
      if (sw.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.life);
      ctx.strokeStyle = '#f3d17a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Render bubbles
    for (const b of bubbles) {
      ctx.save();
      if (b.kind === 'lotus') {
        const g = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.r + 8);
        g.addColorStop(0, 'rgba(255, 240, 178, 0.96)');
        g.addColorStop(0.6, 'rgba(216, 166, 66, 0.85)');
        g.addColorStop(1, 'rgba(216, 166, 66, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.strokeStyle = '#fff3c4';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#3a2408';
        ctx.font = '600 14px "Noto Serif SC", serif';
      } else if (b.kind === 'lantern') {
        const g = ctx.createRadialGradient(b.x, b.y, 3, b.x, b.y, b.r + 5);
        g.addColorStop(0, 'rgba(252, 249, 242, 0.92)');
        g.addColorStop(0.75, 'rgba(218, 212, 198, 0.45)');
        g.addColorStop(1, 'rgba(218, 212, 198, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        ctx.fillStyle = '#2d2820';
        ctx.font = '500 12.5px "Noto Serif SC", serif';
      } else {
        // Ink worry bubble
        const g = ctx.createRadialGradient(b.x - b.r * 0.25, b.y - b.r * 0.25, 3, b.x, b.y, b.r);
        g.addColorStop(0, 'rgba(84, 74, 68, 0.92)');
        g.addColorStop(0.78, 'rgba(34, 28, 25, 0.94)');
        g.addColorStop(1, 'rgba(18, 15, 13, 0.98)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(196, 168, 118, 0.36)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = '#efe5d0';
        ctx.font = '500 13.5px "Noto Serif SC", serif';
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.word, b.x, b.y + 0.5);
      ctx.restore();
    }

    // Golden lotus petals
    for (let i = petals.length - 1; i >= 0; i -= 1) {
      const p = petals[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.045;
      p.rot += p.vRot;
      p.life -= 0.024;
      if (p.life <= 0) {
        petals.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Brush swipe trail
    for (let i = trail.length - 1; i >= 0; i -= 1) {
      trail[i].life -= 0.08;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }
    if (trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i += 1) {
        const a = trail[i - 1];
        const b = trail[i];
        ctx.strokeStyle = `rgba(242, 206, 124, ${Math.min(0.85, b.life)})`;
        ctx.lineWidth = Math.max(1.5, 7 * b.life);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Floating score callouts
    for (let i = floatTexts.length - 1; i >= 0; i -= 1) {
      const ft = floatTexts[i];
      ft.y -= 0.75;
      ft.life -= 0.026;
      if (ft.life <= 0) {
        floatTexts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.fillStyle = ft.color;
      ctx.font = '600 13px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    updateHud();
    rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    stopLoop();
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    zenAudio.unlock();
    if (status !== 'playing') return;
    isPointerDown = true;
    const pos = getCanvasCoords(e);
    lastPointer = pos;
    trail.push({ ...pos, life: 1 });
    hitTestSegment(pos.x, pos.y, pos.x, pos.y);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isPointerDown || status !== 'playing') return;
    const pos = getCanvasCoords(e);
    trail.push({ ...pos, life: 1 });
    if (lastPointer) {
      hitTestSegment(lastPointer.x, lastPointer.y, pos.x, pos.y);
    }
    lastPointer = pos;
  });

  const endDrag = () => {
    isPointerDown = false;
    lastPointer = null;
  };
  window.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.worryMode;
      modeBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      stopLoop();
      status = 'idle';
      score = 0;
      cleared = 0;
      combo = 0;
      timeLeftMs = 60000;
      bubbles = [];
      settleBtn.hidden = true;
      idleOverlay.hidden = false;
      resultOverlay.hidden = true;
      startBtn.textContent = '拂尘开始';
      updateHud();
      resizeCanvas();
      drawSceneBackdrop(viewWidth, viewHeight);
    });
  });

  startBtn.addEventListener('click', startSession);
  overlayStartBtn.addEventListener('click', startSession);
  replayBtn.addEventListener('click', startSession);
  settleBtn.addEventListener('click', () => {
    if (status === 'playing' && mode === 'endless') {
      finishSession(true);
    }
  });

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    resizeCanvas();
    if (status !== 'playing') drawSceneBackdrop(viewWidth, viewHeight);
  }) : null;
  if (ro) ro.observe(canvas.parentElement);

  resizeCanvas();
  drawSceneBackdrop(viewWidth, viewHeight);

  return {
    handleSpace() {
      if (status !== 'playing') startSession();
    },
    onShow() {
      resizeCanvas();
      if (status === 'paused') {
        lastFrameMs = performance.now();
        status = 'playing';
        startLoop();
      } else if (status !== 'playing') {
        drawSceneBackdrop(viewWidth, viewHeight);
      }
      updateHud();
    },
    onHide() {
      if (status === 'playing') {
        if (mode === 'endless' && cleared > 0) {
          finishSession(true);
          return;
        }
        status = 'paused';
      }
      stopLoop();
    },
  };
}
