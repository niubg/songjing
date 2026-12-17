/**
 * Game 1: 梵音节奏 · 木鱼音游 (Zen Pentatonic Rhythm Game)
 * Supports Desktop (F / J / Space / Click) & H5 Mobile Dual Hit Pads (pointerdown).
 */

import { zenAudio } from '../audio.js';
import { store } from '../store.js';

const TRACKS = [
  {
    id: 'morning',
    name: '晨钟暮鼓',
    bpm: 78,
    desc: '稳缓悠长 · 适合初修入静',
    totalBeats: 44,
    pattern: [
      { lane: 0, pitch: 0 },
      { lane: 0, pitch: 2 },
      { lane: 1, pitch: 4 },
      { lane: 0, pitch: 2 },
      { lane: 0, pitch: 3 },
      { lane: 1, pitch: 5 },
      { lane: 0, pitch: 4 },
      { lane: 1, pitch: 0 },
    ],
  },
  {
    id: 'bamboo',
    name: '竹林听雨',
    bpm: 94,
    desc: '轻灵疏朗 · 清雨滴石清音',
    totalBeats: 56,
    subdivide: true,
    pattern: [
      { lane: 0, pitch: 2, step: 1 },
      { lane: 0, pitch: 3, step: 0.5 },
      { lane: 1, pitch: 4, step: 0.5 },
      { lane: 0, pitch: 5, step: 1 },
      { lane: 1, pitch: 3, step: 1 },
      { lane: 0, pitch: 4, step: 0.5 },
      { lane: 0, pitch: 2, step: 0.5 },
      { lane: 1, pitch: 0, step: 1 },
    ],
  },
  {
    id: 'heart',
    name: '般若心韵',
    bpm: 112,
    desc: '明快回响 · 破尘随拍应和',
    totalBeats: 68,
    subdivide: true,
    pattern: [
      { lane: 0, pitch: 4, step: 0.5 },
      { lane: 0, pitch: 4, step: 0.5 },
      { lane: 1, pitch: 5, step: 1 },
      { lane: 0, pitch: 3, step: 0.5 },
      { lane: 1, pitch: 4, step: 0.5 },
      { lane: 0, pitch: 2, step: 0.5 },
      { lane: 0, pitch: 3, step: 0.5 },
      { lane: 1, pitch: 7, step: 1 },
    ],
  },
];

function buildTrackNotes(track) {
  const beatMs = 60000 / track.bpm;
  const leadInMs = 1750;
  const notes = [];
  let cursorBeat = 0;
  let stepIdx = 0;

  while (cursorBeat < track.totalBeats - 1) {
    const item = track.pattern[stepIdx % track.pattern.length];
    const stepBeats = item.step || 1;
    notes.push({
      id: notes.length,
      timeMs: leadInMs + cursorBeat * beatMs,
      lane: item.lane,
      pitch: item.pitch,
      status: 'pending', // 'pending' | 'hit' | 'miss'
    });
    cursorBeat += stepBeats;
    stepIdx += 1;
  }
  const endTimeMs = leadInMs + cursorBeat * beatMs + 1400;
  return { notes, endTimeMs, leadInMs };
}

export function createRhythmGame(containerEl, showToast, onQuestProgress) {
  let activeTrackId = 'morning';
  let status = 'idle'; // 'idle' | 'playing' | 'paused' | 'finished'
  let notes = [];
  let endTimeMs = 0;
  let leadInMs = 1750;
  let startPerfMs = 0;
  let elapsedMs = 0;
  let rafId = null;

  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let perfectCount = 0;
  let goodCount = 0;
  let missCount = 0;

  const laneFlash = [0, 0];
  const floatingJudgments = [];
  const particles = [];
  const ripples = [];

  containerEl.innerHTML = `
    <div class="game-top-bar">
      <div class="track-selector" role="tablist" aria-label="选择音游曲目">
        ${TRACKS.map(
          (t, i) => `
          <button type="button" class="pill-btn ${i === 0 ? 'is-active' : ''}" data-track-id="${t.id}">
            <span>${t.name}</span>
            <small class="track-bpm">${t.bpm} BPM</small>
          </button>
        `
        ).join('')}
      </div>
      <div class="game-actions-row">
        <button type="button" class="pill-btn is-primary" id="rhythm-start-btn">起拍演奏</button>
      </div>
    </div>

    <div class="game-hud" aria-live="polite">
      <div class="hud-cell"><span>当前得分</span><strong id="rhythm-score">0</strong></div>
      <div class="hud-cell"><span>连击数</span><strong id="rhythm-combo">0</strong></div>
      <div class="hud-cell"><span>准度</span><strong id="rhythm-acc">100%</strong></div>
      <div class="hud-cell"><span>最高连击</span><strong id="rhythm-best">${store.getState().rhythmMaxCombo || 0}</strong></div>
    </div>

    <div class="game-canvas-stage rhythm-stage">
      <canvas id="rhythm-canvas" aria-label="梵音节奏下落轨道"></canvas>
      <div class="game-overlay" id="rhythm-idle-overlay">
        <div class="overlay-card">
          <div class="overlay-kicker">梵音节奏 · 五音随拍</div>
          <h3 id="rhythm-track-title">晨钟暮鼓</h3>
          <p id="rhythm-track-desc">稳缓悠长 · 适合初修入静</p>
          <p class="overlay-hint">电脑端按 <kbd>F</kbd> 叩木鱼 · <kbd>J</kbd> 撞梵钟 · <kbd>空格</kbd> 自在应拍<br>触屏可直接点击下方左右法器</p>
          <button type="button" class="pill-btn is-primary" id="rhythm-overlay-start">开始起拍</button>
        </div>
      </div>
      <div class="game-overlay" id="rhythm-result-overlay" hidden>
        <div class="overlay-card">
          <div class="result-seal" id="rhythm-rank-seal">圆融</div>
          <h3 id="rhythm-result-title">一曲梵音已圆</h3>
          <div class="result-metrics" id="rhythm-result-metrics"></div>
          <div class="overlay-actions">
            <button type="button" class="pill-btn is-primary" id="rhythm-replay-btn">再奏一遍</button>
          </div>
        </div>
      </div>
    </div>

    <div class="rhythm-pads">
      <button type="button" class="rhythm-pad is-muyu" data-lane="0" id="rhythm-pad-0">
        <span class="pad-icon" aria-hidden="true">叩</span>
        <span class="pad-label">
          <strong>木鱼 · 清音</strong>
          <small>快捷键 F / 左侧点击</small>
        </span>
      </button>
      <button type="button" class="rhythm-pad is-bell" data-lane="1" id="rhythm-pad-1">
        <span class="pad-icon" aria-hidden="true">钟</span>
        <span class="pad-label">
          <strong>梵钟 · 洪音</strong>
          <small>快捷键 J / 右侧点击</small>
        </span>
      </button>
    </div>
  `;

  const canvas = containerEl.querySelector('#rhythm-canvas');
  const ctx = canvas.getContext('2d');
  const trackBtns = Array.from(containerEl.querySelectorAll('[data-track-id]'));
  const startBtn = containerEl.querySelector('#rhythm-start-btn');
  const overlayStartBtn = containerEl.querySelector('#rhythm-overlay-start');
  const replayBtn = containerEl.querySelector('#rhythm-replay-btn');
  const idleOverlay = containerEl.querySelector('#rhythm-idle-overlay');
  const resultOverlay = containerEl.querySelector('#rhythm-result-overlay');
  const pad0 = containerEl.querySelector('#rhythm-pad-0');
  const pad1 = containerEl.querySelector('#rhythm-pad-1');

  const scoreEl = containerEl.querySelector('#rhythm-score');
  const comboEl = containerEl.querySelector('#rhythm-combo');
  const accEl = containerEl.querySelector('#rhythm-acc');
  const bestEl = containerEl.querySelector('#rhythm-best');
  const trackTitleEl = containerEl.querySelector('#rhythm-track-title');
  const trackDescEl = containerEl.querySelector('#rhythm-track-desc');
  const rankSealEl = containerEl.querySelector('#rhythm-rank-seal');
  const resultTitleEl = containerEl.querySelector('#rhythm-result-title');
  const resultMetricsEl = containerEl.querySelector('#rhythm-result-metrics');

  let viewWidth = 600;
  let viewHeight = 360;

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

  function currentTrack() {
    return TRACKS.find((t) => t.id === activeTrackId) || TRACKS[0];
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    comboEl.textContent = String(combo);
    const judged = perfectCount + goodCount + missCount;
    const acc = judged === 0 ? 100 : Math.round(((perfectCount + goodCount * 0.65) / judged) * 100);
    accEl.textContent = `${acc}%`;
    const bestCombo = Math.max(store.getState().rhythmMaxCombo || 0, maxCombo);
    bestEl.textContent = String(bestCombo);
  }

  function selectTrack(id) {
    activeTrackId = id;
    const t = currentTrack();
    trackBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.trackId === id));
    trackTitleEl.textContent = t.name;
    trackDescEl.textContent = `${t.desc} · ${t.bpm} BPM`;
    if (status === 'playing' || status === 'finished') {
      resetToIdle();
    } else {
      drawIdleScene();
    }
  }

  function resetToIdle() {
    stopLoop();
    status = 'idle';
    elapsedMs = 0;
    notes = [];
    particles.length = 0;
    ripples.length = 0;
    floatingJudgments.length = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    perfectCount = 0;
    goodCount = 0;
    missCount = 0;
    startBtn.textContent = '起拍演奏';
    idleOverlay.hidden = false;
    resultOverlay.hidden = true;
    updateHud();
    drawIdleScene();
  }

  function startSong() {
    zenAudio.unlock();
    const track = currentTrack();
    const chart = buildTrackNotes(track);
    notes = chart.notes;
    endTimeMs = chart.endTimeMs;
    leadInMs = chart.leadInMs;

    score = 0;
    combo = 0;
    maxCombo = 0;
    perfectCount = 0;
    goodCount = 0;
    missCount = 0;
    particles.length = 0;
    ripples.length = 0;
    floatingJudgments.length = 0;
    laneFlash[0] = 0;
    laneFlash[1] = 0;

    elapsedMs = 0;
    startPerfMs = performance.now();
    status = 'playing';
    idleOverlay.hidden = true;
    resultOverlay.hidden = true;
    startBtn.textContent = '重新起拍';
    updateHud();
    resizeCanvas();
    startLoop();
  }

  function laneGeometry() {
    const gap = Math.min(viewWidth * 0.24, 150);
    const cx = viewWidth * 0.5;
    const laneX = [cx - gap * 0.55, cx + gap * 0.55];
    const hitY = viewHeight - 54;
    return { laneX, hitY };
  }

  function spawnJudgment(x, y, text, color, burst = 12) {
    floatingJudgments.push({
      x,
      y: y - 24,
      text,
      color,
      life: 1,
    });
    ripples.push({
      x,
      y,
      r: 18,
      maxR: burst > 12 ? 78 : 54,
      color,
      life: 1,
    });
    for (let i = 0; i < burst; i += 1) {
      const ang = (Math.PI * 2 * i) / burst + Math.random() * 0.35;
      const spd = 1.4 + Math.random() * 2.8;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        size: 2.2 + Math.random() * 2.8,
        color,
        life: 1,
      });
    }
  }

  function triggerPadVisual(lane) {
    laneFlash[lane] = 1;
    const pad = lane === 0 ? pad0 : pad1;
    pad.classList.add('is-pressed');
    window.setTimeout(() => pad.classList.remove('is-pressed'), 120);
  }

  function strikeLane(lane) {
    zenAudio.unlock();
    triggerPadVisual(lane);
    const { laneX, hitY } = laneGeometry();
    const x = laneX[lane];

    if (status !== 'playing') {
      if (lane === 0) zenAudio.playWoodenFish(0.75);
      else zenAudio.playTempleBell(0.6);
      return;
    }

    const nowMs = performance.now() - startPerfMs;
    let candidate = null;
    let bestDelta = Infinity;
    for (const n of notes) {
      if (n.status !== 'pending' || n.lane !== lane) continue;
      const delta = Math.abs(nowMs - n.timeMs);
      if (delta < bestDelta) {
        bestDelta = delta;
        candidate = n;
      }
      if (n.timeMs > nowMs + 250) break;
    }

    if (!candidate || bestDelta > 220) {
      if (lane === 0) zenAudio.playWoodenFish(0.68);
      else zenAudio.playTempleBell(0.5);
      ripples.push({ x, y: hitY, r: 16, maxR: 40, color: 'rgba(218,176,96,0.55)', life: 0.7 });
      return;
    }

    if (bestDelta <= 82) {
      candidate.status = 'hit';
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      perfectCount += 1;
      const mult = 1 + Math.min(2, Math.floor(combo / 10) * 0.25);
      score += Math.round(100 * mult);
      if (lane === 0) zenAudio.playWoodenFish(1.0);
      else zenAudio.playTempleBell(0.85);
      zenAudio.playPentatonicNote(candidate.pitch, 0.9);
      zenAudio.playPerfectBloom();
      zenAudio.haptic(14);
      spawnJudgment(x, hitY, '澄净 · PERFECT', '#f2cf78', 18);
    } else if (bestDelta <= 165) {
      candidate.status = 'hit';
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      goodCount += 1;
      const mult = 1 + Math.min(2, Math.floor(combo / 10) * 0.25);
      score += Math.round(60 * mult);
      if (lane === 0) zenAudio.playWoodenFish(0.85);
      else zenAudio.playTempleBell(0.7);
      zenAudio.playPentatonicNote(candidate.pitch, 0.72);
      zenAudio.haptic(8);
      spawnJudgment(x, hitY, '合拍 · GOOD', '#b6ddb8', 10);
    } else {
      candidate.status = 'miss';
      combo = 0;
      missCount += 1;
      zenAudio.playMissSoft();
      spawnJudgment(x, hitY, '急躁 · MISS', '#df8576', 6);
    }
    updateHud();
  }

  function strikeNearestAnyLane() {
    if (status !== 'playing') {
      startSong();
      return;
    }
    const nowMs = performance.now() - startPerfMs;
    let bestNote = null;
    let bestDelta = Infinity;
    for (const n of notes) {
      if (n.status !== 'pending') continue;
      const d = Math.abs(nowMs - n.timeMs);
      if (d < bestDelta) {
        bestDelta = d;
        bestNote = n;
      }
      if (n.timeMs > nowMs + 280) break;
    }
    strikeLane(bestNote ? bestNote.lane : 0);
  }

  function finishSong() {
    stopLoop();
    status = 'finished';
    const total = Math.max(1, perfectCount + goodCount + missCount);
    const acc = Math.round(((perfectCount + goodCount * 0.65) / total) * 100);
    const rank =
      acc >= 92 ? '圆融' : acc >= 80 ? '澄明' : acc >= 65 ? '清净' : '初修';
    const track = currentTrack();

    store.recordRhythmResult({
      score,
      maxCombo,
      accuracy: acc,
      trackName: track.name,
      rank,
    });
    if (onQuestProgress) onQuestProgress();
    updateHud();

    rankSealEl.textContent = rank;
    resultTitleEl.textContent = `《${track.name}》圆满 · 得「${rank}」境`;
    resultMetricsEl.innerHTML = `
      <div><span>总得分</span><strong>${score}</strong></div>
      <div><span>最高连击</span><strong>${maxCombo}</strong></div>
      <div><span>准度</span><strong>${acc}%</strong></div>
      <div><span>澄净 / 合拍 / 散念</span><strong>${perfectCount} / ${goodCount} / ${missCount}</strong></div>
    `;
    resultOverlay.hidden = false;
    zenAudio.playTempleBell(0.75);
    showToast(`音游圆满：得「${rank}」境，得分 ${score}`);
  }

  function drawBackground(w, h, laneX, hitY) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(22, 18, 14, 0.86)');
    grad.addColorStop(1, 'rgba(12, 10, 8, 0.94)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Distant ink mountain wash silhouette
    ctx.save();
    ctx.fillStyle = 'rgba(218, 188, 132, 0.05)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.24, h * 0.44, w * 0.5, h * 0.62);
    ctx.quadraticCurveTo(w * 0.76, h * 0.4, w, h * 0.68);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Subtle track rails
    laneX.forEach((x, idx) => {
      const flash = laneFlash[idx];
      ctx.save();
      const railGrad = ctx.createLinearGradient(x, 0, x, hitY);
      railGrad.addColorStop(0, 'rgba(214, 174, 96, 0.04)');
      railGrad.addColorStop(1, idx === 0 ? 'rgba(214, 174, 96, 0.24)' : 'rgba(212, 92, 74, 0.26)');
      ctx.strokeStyle = railGrad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, hitY);
      ctx.stroke();

      if (flash > 0.02) {
        ctx.fillStyle = idx === 0 ? `rgba(226, 186, 106, ${flash * 0.14})` : `rgba(214, 88, 68, ${flash * 0.14})`;
        ctx.fillRect(x - 32, 0, 64, hitY + 20);
      }

      // Hit target ring
      ctx.beginPath();
      ctx.arc(x, hitY, 22 + flash * 4, 0, Math.PI * 2);
      ctx.strokeStyle = idx === 0 ? 'rgba(232, 194, 114, 0.85)' : 'rgba(224, 104, 84, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, hitY, 15, 0, Math.PI * 2);
      ctx.fillStyle = idx === 0 ? 'rgba(232, 194, 114, 0.12)' : 'rgba(224, 104, 84, 0.12)';
      ctx.fill();

      ctx.fillStyle = 'rgba(244, 232, 206, 0.72)';
      ctx.font = '500 13px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(idx === 0 ? '鱼' : '钟', x, hitY);
      ctx.restore();
    });

    // Horizontal judgment guideline
    ctx.strokeStyle = 'rgba(232, 196, 124, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.14, hitY);
    ctx.lineTo(w * 0.86, hitY);
    ctx.stroke();
  }

  function drawIdleScene() {
    resizeCanvas();
    const { laneX, hitY } = laneGeometry();
    drawBackground(viewWidth, viewHeight, laneX, hitY);
  }

  function tick() {
    if (status !== 'playing') return;
    const nowMs = performance.now() - startPerfMs;
    elapsedMs = nowMs;

    const { laneX, hitY } = laneGeometry();
    const travelMs = 2000;
    const startY = -20;

    // Auto-miss overdue notes
    let missedAny = false;
    for (const n of notes) {
      if (n.status === 'pending' && nowMs - n.timeMs > 175) {
        n.status = 'miss';
        combo = 0;
        missCount += 1;
        missedAny = true;
        floatingJudgments.push({
          x: laneX[n.lane],
          y: hitY - 18,
          text: '散念 · MISS',
          color: '#df8576',
          life: 0.9,
        });
      }
    }
    if (missedAny) updateHud();

    drawBackground(viewWidth, viewHeight, laneX, hitY);

    // Lead-in countdown text
    if (nowMs < leadInMs - 150) {
      const remain = Math.ceil((leadInMs - nowMs) / 550);
      const label = remain >= 3 ? '调心 · 三' : remain === 2 ? '入静 · 二' : '起拍 · 一';
      ctx.save();
      ctx.fillStyle = 'rgba(242, 212, 148, 0.82)';
      ctx.font = '500 22px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, viewWidth * 0.5, viewHeight * 0.36);
      ctx.restore();
    }

    // Draw approaching orbs
    for (const n of notes) {
      if (n.status !== 'pending') continue;
      const dt = n.timeMs - nowMs;
      if (dt > travelMs || dt < -200) continue;
      const progress = 1 - dt / travelMs;
      const y = startY + (hitY - startY) * progress;
      const x = laneX[n.lane];

      ctx.save();
      const glow = ctx.createRadialGradient(x, y, 2, x, y, 24);
      if (n.lane === 0) {
        glow.addColorStop(0, '#fae09c');
        glow.addColorStop(0.55, 'rgba(218, 174, 92, 0.88)');
        glow.addColorStop(1, 'rgba(218, 174, 92, 0)');
      } else {
        glow.addColorStop(0, '#f7b4a4');
        glow.addColorStop(0.55, 'rgba(208, 76, 56, 0.9)');
        glow.addColorStop(1, 'rgba(208, 76, 56, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.fillStyle = n.lane === 0 ? '#d8a650' : '#c84b36';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 246, 224, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#fff8ea';
      ctx.font = '600 12px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.lane === 0 ? '木' : '钟', x, y + 0.5);
      ctx.restore();
    }

    // Ripples
    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const rp = ripples[i];
      rp.life -= 0.045;
      rp.r += (rp.maxR - rp.r) * 0.14;
      if (rp.life <= 0) {
        ripples.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, rp.life);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.05;
      p.life -= 0.032;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating judgments
    for (let i = floatingJudgments.length - 1; i >= 0; i -= 1) {
      const fj = floatingJudgments[i];
      fj.y -= 0.85;
      fj.life -= 0.025;
      if (fj.life <= 0) {
        floatingJudgments.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, fj.life);
      ctx.fillStyle = fj.color;
      ctx.font = '600 13.5px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(fj.text, fj.x, fj.y);
      ctx.restore();
    }

    laneFlash[0] *= 0.84;
    laneFlash[1] *= 0.84;

    if (nowMs >= endTimeMs) {
      finishSong();
      return;
    }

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

  trackBtns.forEach((btn) => {
    btn.addEventListener('click', () => selectTrack(btn.dataset.trackId));
  });
  startBtn.addEventListener('click', startSong);
  overlayStartBtn.addEventListener('click', startSong);
  replayBtn.addEventListener('click', startSong);

  [pad0, pad1].forEach((pad) => {
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      strikeLane(Number(pad.dataset.lane));
    });
  });

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    strikeLane(relX < rect.width * 0.5 ? 0 : 1);
  });

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    if (status === 'idle' || status === 'paused' || status === 'finished') drawIdleScene();
    else resizeCanvas();
  }) : null;
  if (ro) ro.observe(canvas.parentElement);

  drawIdleScene();

  return {
    handleKey(e) {
      if (e.code === 'KeyF' || e.code === 'ArrowLeft') {
        e.preventDefault();
        strikeLane(0);
        return true;
      }
      if (e.code === 'KeyJ' || e.code === 'ArrowRight') {
        e.preventDefault();
        strikeLane(1);
        return true;
      }
      return false;
    },
    handleSpace() {
      strikeNearestAnyLane();
    },
    onShow() {
      resizeCanvas();
      if (status === 'paused') {
        startPerfMs = performance.now() - elapsedMs;
        status = 'playing';
        startLoop();
      } else if (status === 'idle' || status === 'finished') {
        drawIdleScene();
      }
      updateHud();
    },
    onHide() {
      if (status === 'playing') {
        elapsedMs = performance.now() - startPerfMs;
        status = 'paused';
      }
      stopLoop();
    },
  };
}
