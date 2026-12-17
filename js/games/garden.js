/**
 * Game 3: 枯山水 · 禅庭造景 (Interactive Zen Sand Garden)
 * Tactile sand raking (3-prong, 5-prong, wooden smoother), draggable Song-Zen props,
 * preset landmark ("一池三山"), undo history, and PNG snapshot export.
 */

import { zenAudio } from '../audio.js';
import { store } from '../store.js';

const PROP_CATALOG = [
  { type: 'rock', label: '太湖石', badge: '石' },
  { type: 'lantern', label: '石灯笼', badge: '灯' },
  { type: 'pine', label: '禅庭松', badge: '松' },
  { type: 'basin', label: '莲水钵', badge: '钵' },
];

export function createGardenGame(containerEl, showToast, onQuestProgress) {
  let tool = 'rake3'; // 'rake3' | 'rake5' | 'smooth' | 'move'
  let props = [];
  let selectedPropId = null;
  let draggingProp = null;
  let dragOffset = { x: 0, y: 0 };
  let isPointerDown = false;
  let lastRakePos = null;
  let strokeCountThisSession = 0;
  let questCountedSession = false;

  const history = [];

  containerEl.innerHTML = `
    <div class="garden-toolbar" aria-label="枯山水工具栏">
      <div class="tool-group" role="group" aria-label="耙沙工具">
        <button type="button" class="pill-btn is-active" data-garden-tool="rake3">三齿细耙</button>
        <button type="button" class="pill-btn" data-garden-tool="rake5">五齿宽耙</button>
        <button type="button" class="pill-btn" data-garden-tool="smooth">抚平木板</button>
        <button type="button" class="pill-btn" data-garden-tool="move">移石摆件</button>
      </div>
      <div class="tool-group" role="group" aria-label="置景摆件">
        ${PROP_CATALOG.map(
          (p) => `<button type="button" class="pill-btn" data-add-prop="${p.type}">+ ${p.label}</button>`
        ).join('')}
      </div>
      <div class="tool-group" role="group" aria-label="画庭操作">
        <button type="button" class="pill-btn" id="garden-preset-btn">一池三山</button>
        <button type="button" class="pill-btn" id="garden-undo-btn">撤销</button>
        <button type="button" class="pill-btn" id="garden-remove-prop-btn" hidden>移走选中</button>
        <button type="button" class="pill-btn" id="garden-clear-btn">重置平沙</button>
        <button type="button" class="pill-btn is-primary" id="garden-export-btn">留影保存</button>
      </div>
    </div>

    <div class="game-canvas-stage garden-stage">
      <canvas id="garden-canvas" aria-label="枯山水禅庭画布"></canvas>
      <div class="garden-status-pill" id="garden-status-pill">当前工具：三齿细耙 · 拖拽绘沙波</div>
    </div>
  `;

  const canvas = containerEl.querySelector('#garden-canvas');
  const ctx = canvas.getContext('2d');
  const sandCanvas = document.createElement('canvas');
  const sandCtx = sandCanvas.getContext('2d', { willReadFrequently: true });

  const toolBtns = Array.from(containerEl.querySelectorAll('[data-garden-tool]'));
  const addPropBtns = Array.from(containerEl.querySelectorAll('[data-add-prop]'));
  const presetBtn = containerEl.querySelector('#garden-preset-btn');
  const undoBtn = containerEl.querySelector('#garden-undo-btn');
  const removePropBtn = containerEl.querySelector('#garden-remove-prop-btn');
  const clearBtn = containerEl.querySelector('#garden-clear-btn');
  const exportBtn = containerEl.querySelector('#garden-export-btn');
  const statusPillEl = containerEl.querySelector('#garden-status-pill');

  let viewWidth = 680;
  let viewHeight = 400;
  let sandReady = false;

  function updateStatusPill() {
    const map = {
      rake3: '当前工具：三齿细耙 · 在白砂拖拽绘波纹',
      rake5: '当前工具：五齿宽耙 · 绘大开大合水浪',
      smooth: '当前工具：抚平木板 · 轻抹复归平沙',
      move: '当前工具：移石摆件 · 拖拽石松灯钵调位',
    };
    statusPillEl.textContent = map[tool] || map.rake3;
    removePropBtn.hidden = !selectedPropId;
  }

  function fillFlatSand(targetCtx, w, h) {
    const baseGrad = targetCtx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, '#ddd2be');
    baseGrad.addColorStop(0.5, '#d7cbb5');
    baseGrad.addColorStop(1, '#cfc2aa');
    targetCtx.fillStyle = baseGrad;
    targetCtx.fillRect(0, 0, w, h);

    // Fine mineral quartz/sand speckle
    const step = 4;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const n = ((x * 37 + y * 91) % 23) / 23;
        if (n > 0.72) {
          targetCtx.fillStyle = 'rgba(255, 250, 240, 0.24)';
          targetCtx.fillRect(x, y, 2, 2);
        } else if (n < 0.22) {
          targetCtx.fillStyle = 'rgba(118, 102, 82, 0.14)';
          targetCtx.fillRect(x, y, 2, 2);
        }
      }
    }

    // Subtle timber border moss vignette around garden perimeter
    targetCtx.strokeStyle = 'rgba(72, 62, 48, 0.32)';
    targetCtx.lineWidth = 10;
    targetCtx.strokeRect(5, 5, Math.max(0, w - 10), Math.max(0, h - 10));
  }

  function pushHistory() {
    if (!sandCanvas.width || !sandCanvas.height) return;
    try {
      const snap = sandCtx.getImageData(0, 0, sandCanvas.width, sandCanvas.height);
      history.push({
        sandData: snap,
        props: props.map((p) => ({ ...p })),
      });
      if (history.length > 8) history.shift();
    } catch {
      // Ignore memory constraint errors
    }
  }

  function undo() {
    if (history.length === 0) {
      showToast('已至最初画境');
      return;
    }
    const prev = history.pop();
    if (prev.sandData && prev.sandData.width === sandCanvas.width && prev.sandData.height === sandCanvas.height) {
      sandCtx.putImageData(prev.sandData, 0, 0);
    }
    props = prev.props || [];
    selectedPropId = null;
    updateStatusPill();
    renderMain();
  }

  function drawRakeSegment(x1, y1, x2, y2, modeTool) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return;

    const nx = -dy / len;
    const ny = dx / len;

    if (modeTool === 'smooth') {
      sandCtx.save();
      sandCtx.lineCap = 'round';
      sandCtx.lineJoin = 'round';
      sandCtx.strokeStyle = '#d6cab4';
      sandCtx.lineWidth = 46;
      sandCtx.beginPath();
      sandCtx.moveTo(x1, y1);
      sandCtx.lineTo(x2, y2);
      sandCtx.stroke();

      // Re-grain gently
      const grains = Math.max(3, Math.floor(len * 0.4));
      for (let i = 0; i < grains; i += 1) {
        const t = i / grains;
        const gx = x1 + dx * t + (Math.random() - 0.5) * 34;
        const gy = y1 + dy * t + (Math.random() - 0.5) * 34;
        sandCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,250,240,0.22)' : 'rgba(116,100,80,0.12)';
        sandCtx.fillRect(gx, gy, 2, 2);
      }
      sandCtx.restore();
      return;
    }

    const prongs = modeTool === 'rake5' ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
    const spacing = modeTool === 'rake5' ? 11 : 10;

    sandCtx.save();
    sandCtx.lineCap = 'round';
    sandCtx.lineJoin = 'round';

    prongs.forEach((slot) => {
      const ox = nx * slot * spacing;
      const oy = ny * slot * spacing;

      // Dark trough
      sandCtx.strokeStyle = 'rgba(128, 112, 90, 0.34)';
      sandCtx.lineWidth = 4.2;
      sandCtx.beginPath();
      sandCtx.moveTo(x1 + ox, y1 + oy);
      sandCtx.lineTo(x2 + ox, y2 + oy);
      sandCtx.stroke();

      // Sunlit crest next to trough
      sandCtx.strokeStyle = 'rgba(255, 250, 238, 0.46)';
      sandCtx.lineWidth = 2.1;
      sandCtx.beginPath();
      sandCtx.moveTo(x1 + ox + nx * 2.2, y1 + oy + ny * 2.2);
      sandCtx.lineTo(x2 + ox + nx * 2.2, y2 + oy + ny * 2.2);
      sandCtx.stroke();
    });

    sandCtx.restore();
  }

  function applyLandmarkPreset() {
    pushHistory();
    fillFlatSand(sandCtx, viewWidth, viewHeight);

    // Classic horizontal Zen waves across garden
    for (let y = 26; y < viewHeight - 24; y += 30) {
      for (let x = 18; x < viewWidth - 18; x += 24) {
        const waveY1 = y + Math.sin(x * 0.018) * 3;
        const waveY2 = y + Math.sin((x + 24) * 0.018) * 3;
        drawRakeSegment(x, waveY1, x + 24, waveY2, 'rake3');
      }
    }

    const p1 = { id: 'p-1', type: 'rock', x: viewWidth * 0.33, y: viewHeight * 0.56, scale: 1.15 };
    const p2 = { id: 'p-2', type: 'rock', x: viewWidth * 0.65, y: viewHeight * 0.38, scale: 0.92 };
    const p3 = { id: 'p-3', type: 'rock', x: viewWidth * 0.72, y: viewHeight * 0.45, scale: 0.7 };
    const p4 = { id: 'p-4', type: 'lantern', x: viewWidth * 0.16, y: viewHeight * 0.24, scale: 0.92 };
    const p5 = { id: 'p-5', type: 'pine', x: viewWidth * 0.85, y: viewHeight * 0.72, scale: 1 };

    // Concentric rings around primary stones
    [
      { cx: p1.x, cy: p1.y, radii: [46, 58, 70] },
      { cx: (p2.x + p3.x) * 0.5, cy: (p2.y + p3.y) * 0.5, radii: [48, 60] },
    ].forEach((island) => {
      island.radii.forEach((rad) => {
        const segs = 36;
        for (let i = 0; i < segs; i += 1) {
          const a1 = (Math.PI * 2 * i) / segs;
          const a2 = (Math.PI * 2 * (i + 1)) / segs;
          sandCtx.save();
          sandCtx.strokeStyle = 'rgba(128, 112, 90, 0.36)';
          sandCtx.lineWidth = 3.2;
          sandCtx.beginPath();
          sandCtx.arc(island.cx, island.cy, rad, a1, a2);
          sandCtx.stroke();
          sandCtx.strokeStyle = 'rgba(255, 250, 238, 0.45)';
          sandCtx.lineWidth = 1.6;
          sandCtx.beginPath();
          sandCtx.arc(island.cx, island.cy, rad + 2.5, a1, a2);
          sandCtx.stroke();
          sandCtx.restore();
        }
      });
    });

    props = [p1, p2, p3, p4, p5];
    selectedPropId = null;
    updateStatusPill();
    renderMain();
    store.recordGardenAction('枯山水造景：铺陈「一池三山」名庭范式', true);
    questCountedSession = true;
    if (onQuestProgress) onQuestProgress();
    showToast('已铺陈「一池三山」禅庭格局');
  }

  function drawProp(targetCtx, prop, isSelected = false) {
    targetCtx.save();
    targetCtx.translate(prop.x, prop.y);
    const sc = prop.scale || 1;
    targetCtx.scale(sc, sc);

    // Soft cast shadow on sand
    targetCtx.fillStyle = 'rgba(54, 44, 34, 0.28)';
    targetCtx.beginPath();
    targetCtx.ellipse(4, 14, 24, 11, 0, 0, Math.PI * 2);
    targetCtx.fill();

    if (prop.type === 'rock') {
      // Scholar Taihu rock + mossy base
      targetCtx.fillStyle = '#4e5b3f';
      targetCtx.beginPath();
      targetCtx.ellipse(0, 11, 23, 9, 0, 0, Math.PI * 2);
      targetCtx.fill();

      const stoneGrad = targetCtx.createLinearGradient(-16, -24, 18, 12);
      stoneGrad.addColorStop(0, '#8b8a82');
      stoneGrad.addColorStop(0.55, '#595852');
      stoneGrad.addColorStop(1, '#32312e');
      targetCtx.fillStyle = stoneGrad;
      targetCtx.beginPath();
      targetCtx.moveTo(-20, 10);
      targetCtx.lineTo(-14, -14);
      targetCtx.lineTo(-2, -24);
      targetCtx.lineTo(13, -15);
      targetCtx.lineTo(20, 8);
      targetCtx.quadraticCurveTo(0, 15, -20, 10);
      targetCtx.closePath();
      targetCtx.fill();

      targetCtx.strokeStyle = 'rgba(236, 230, 214, 0.35)';
      targetCtx.lineWidth = 1.2;
      targetCtx.beginPath();
      targetCtx.moveTo(-11, -10);
      targetCtx.lineTo(-1, -20);
      targetCtx.lineTo(10, -12);
      targetCtx.stroke();
    } else if (prop.type === 'lantern') {
      // Stone lantern (石灯笼)
      targetCtx.fillStyle = '#6f6c64';
      targetCtx.fillRect(-6, -4, 12, 16);
      targetCtx.fillStyle = '#8b877d';
      targetCtx.beginPath();
      targetCtx.roundRect(-10, -18, 20, 14, 2);
      targetCtx.fill();
      // Warm glowing paper window
      const glow = targetCtx.createRadialGradient(0, -11, 1, 0, -11, 18);
      glow.addColorStop(0, '#ffe39a');
      glow.addColorStop(0.5, 'rgba(240, 178, 72, 0.45)');
      glow.addColorStop(1, 'rgba(240, 178, 72, 0)');
      targetCtx.fillStyle = glow;
      targetCtx.beginPath();
      targetCtx.arc(0, -11, 18, 0, Math.PI * 2);
      targetCtx.fill();

      targetCtx.fillStyle = '#fff0b8';
      targetCtx.fillRect(-4.5, -14.5, 9, 7);
      // Pagoda roof
      targetCtx.fillStyle = '#5a5750';
      targetCtx.beginPath();
      targetCtx.moveTo(-17, -17);
      targetCtx.lineTo(0, -29);
      targetCtx.lineTo(17, -17);
      targetCtx.closePath();
      targetCtx.fill();
    } else if (prop.type === 'pine') {
      // Zen bonsai pine
      targetCtx.strokeStyle = '#4e3b2b';
      targetCtx.lineWidth = 5;
      targetCtx.lineCap = 'round';
      targetCtx.beginPath();
      targetCtx.moveTo(-4, 12);
      targetCtx.quadraticCurveTo(4, -2, -6, -12);
      targetCtx.stroke();

      const puffs = [
        { x: -10, y: -15, r: 13, c: '#354f3c' },
        { x: 4, y: -20, r: 14, c: '#3e5e46' },
        { x: 11, y: -11, r: 11, c: '#2e4635' },
      ];
      puffs.forEach((pf) => {
        targetCtx.fillStyle = pf.c;
        targetCtx.beginPath();
        targetCtx.ellipse(pf.x, pf.y, pf.r, pf.r * 0.68, 0, 0, Math.PI * 2);
        targetCtx.fill();
      });
    } else if (prop.type === 'basin') {
      // Stone water basin with miniature lotus leaf
      targetCtx.fillStyle = '#6c6a63';
      targetCtx.beginPath();
      targetCtx.ellipse(0, 2, 20, 14, 0, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.fillStyle = '#253438';
      targetCtx.beginPath();
      targetCtx.ellipse(0, 1, 14, 9.5, 0, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.fillStyle = '#4a6b4e';
      targetCtx.beginPath();
      targetCtx.ellipse(-4, 2, 5, 3.5, 0.2, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.fillStyle = '#e7989c';
      targetCtx.beginPath();
      targetCtx.arc(4, 0, 3.2, 0, Math.PI * 2);
      targetCtx.fill();
    }

    if (isSelected) {
      targetCtx.strokeStyle = '#c84b36';
      targetCtx.lineWidth = 1.6;
      targetCtx.setLineDash([4, 3]);
      targetCtx.beginPath();
      targetCtx.arc(0, -2, 28, 0, Math.PI * 2);
      targetCtx.stroke();
    }

    targetCtx.restore();
  }

  function renderMain() {
    if (!canvas.width || !canvas.height) return;
    ctx.clearRect(0, 0, viewWidth, viewHeight);
    ctx.drawImage(sandCanvas, 0, 0, viewWidth, viewHeight);

    const sortedProps = [...props].sort((a, b) => a.y - b.y);
    for (const p of sortedProps) {
      drawProp(ctx, p, p.id === selectedPropId);
    }
  }

  function resizeAll(preserveContent = true) {
    const rect = canvas.parentElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const nextW = rect.width;
    const nextH = rect.height;
    const oldW = viewWidth;
    const oldH = viewHeight;

    let backup = null;
    if (preserveContent && sandReady && sandCanvas.width > 0 && oldW > 0 && oldH > 0) {
      backup = document.createElement('canvas');
      backup.width = sandCanvas.width;
      backup.height = sandCanvas.height;
      backup.getContext('2d').drawImage(sandCanvas, 0, 0);
    }

    viewWidth = nextW;
    viewHeight = nextH;
    canvas.width = Math.round(nextW * dpr);
    canvas.height = Math.round(nextH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    sandCanvas.width = Math.round(nextW * dpr);
    sandCanvas.height = Math.round(nextH * dpr);
    sandCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (backup) {
      fillFlatSand(sandCtx, nextW, nextH);
      const uScale = Math.min(nextW / oldW, nextH / oldH);
      const drawW = oldW * uScale;
      const drawH = oldH * uScale;
      const offsetX = (nextW - drawW) * 0.5;
      const offsetY = (nextH - drawH) * 0.5;
      sandCtx.drawImage(backup, offsetX, offsetY, drawW, drawH);

      props = props.map((p) => ({
        ...p,
        x: Math.max(24, Math.min(nextW - 24, offsetX + p.x * uScale)),
        y: Math.max(24, Math.min(nextH - 24, offsetY + p.y * uScale)),
        scale: Math.max(0.65, Math.min(1.35, (p.scale || 1) * Math.max(0.72, uScale))),
      }));
    } else {
      fillFlatSand(sandCtx, nextW, nextH);
      props = [
        { id: 'init-1', type: 'rock', x: nextW * 0.36, y: nextH * 0.54, scale: 1.08 },
        { id: 'init-2', type: 'pine', x: nextW * 0.78, y: nextH * 0.34, scale: 1 },
      ];
      sandReady = true;
    }
    renderMain();
  }

  function selectTool(nextTool) {
    tool = nextTool;
    toolBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.gardenTool === nextTool));
    if (nextTool !== 'move') selectedPropId = null;
    updateStatusPill();
    renderMain();
  }

  function addProp(type) {
    pushHistory();
    const id = `prop-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newProp = {
      id,
      type,
      x: viewWidth * (0.35 + Math.random() * 0.3),
      y: viewHeight * (0.35 + Math.random() * 0.3),
      scale: 1,
    };
    props.push(newProp);
    selectedPropId = id;
    selectTool('move');
    zenAudio.playSandRake();
    if (!questCountedSession) {
      store.recordGardenAction('枯山水造景：置入禅庭山石摆件', true);
      questCountedSession = true;
      if (onQuestProgress) onQuestProgress();
    } else {
      store.recordGardenAction(null, false);
    }
    const label = PROP_CATALOG.find((p) => p.type === type)?.label || '摆件';
    showToast(`已置入「${label}」，可直接在沙庭拖拽摆放`);
    renderMain();
  }

  function getCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(8, Math.min(viewWidth - 8, e.clientX - rect.left)),
      y: Math.max(8, Math.min(viewHeight - 8, e.clientY - rect.top)),
    };
  }

  function findPropAt(x, y) {
    for (let i = props.length - 1; i >= 0; i -= 1) {
      const p = props[i];
      if (Math.hypot(x - p.x, y - p.y) <= 28 * (p.scale || 1)) {
        return p;
      }
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    zenAudio.unlock();
    const pos = getCoords(e);
    isPointerDown = true;

    if (tool === 'move') {
      const hit = findPropAt(pos.x, pos.y);
      if (hit) {
        pushHistory();
        selectedPropId = hit.id;
        draggingProp = hit;
        dragOffset = { x: pos.x - hit.x, y: pos.y - hit.y };
        updateStatusPill();
        renderMain();
        return;
      }
      selectedPropId = null;
      updateStatusPill();
      renderMain();
      return;
    }

    pushHistory();
    lastRakePos = pos;
    strokeCountThisSession += 1;
    zenAudio.playSandRake();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isPointerDown) return;
    const pos = getCoords(e);

    if (tool === 'move' && draggingProp) {
      draggingProp.x = pos.x - dragOffset.x;
      draggingProp.y = pos.y - dragOffset.y;
      renderMain();
      return;
    }

    if (tool !== 'move' && lastRakePos) {
      const d = Math.hypot(pos.x - lastRakePos.x, pos.y - lastRakePos.y);
      if (d >= 2.2) {
        drawRakeSegment(lastRakePos.x, lastRakePos.y, pos.x, pos.y, tool);
        lastRakePos = pos;
        zenAudio.playSandRake();
        renderMain();
      }
    }
  });

  const endPointer = () => {
    if (isPointerDown && tool !== 'move' && strokeCountThisSession === 1 && !questCountedSession) {
      store.recordGardenAction('枯山水造景：静心耙沙绘禅波', true);
      questCountedSession = true;
      if (onQuestProgress) onQuestProgress();
    }
    isPointerDown = false;
    draggingProp = null;
    lastRakePos = null;
  };
  window.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  toolBtns.forEach((btn) => {
    btn.addEventListener('click', () => selectTool(btn.dataset.gardenTool));
  });
  addPropBtns.forEach((btn) => {
    btn.addEventListener('click', () => addProp(btn.dataset.addProp));
  });
  presetBtn.addEventListener('click', applyLandmarkPreset);
  undoBtn.addEventListener('click', undo);

  removePropBtn.addEventListener('click', () => {
    if (!selectedPropId) return;
    pushHistory();
    props = props.filter((p) => p.id !== selectedPropId);
    selectedPropId = null;
    updateStatusPill();
    renderMain();
  });

  clearBtn.addEventListener('click', () => {
    pushHistory();
    fillFlatSand(sandCtx, viewWidth, viewHeight);
    props = [];
    selectedPropId = null;
    updateStatusPill();
    renderMain();
    showToast('禅庭白沙已归平净');
  });

  exportBtn.addEventListener('click', () => {
    try {
      const link = document.createElement('a');
      link.download = `清境枯山水-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      store.recordGardenAction('枯山水造景：留影珍藏禅庭画境', !questCountedSession);
      questCountedSession = true;
      if (onQuestProgress) onQuestProgress();
      showToast('已保存当前禅庭 PNG 留影');
    } catch {
      showToast('留影导出受限，请重试');
    }
  });

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resizeAll(true)) : null;
  if (ro) ro.observe(canvas.parentElement);

  updateStatusPill();
  resizeAll(false);

  return {
    handleSpace() {},
    onShow() {
      resizeAll(true);
    },
    onHide() {},
  };
}
