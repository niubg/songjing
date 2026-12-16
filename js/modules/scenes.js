/**
 * Visual 8-Scene Gallery Modal & Inline Quick-Strip (禅院八境画廊与快捷选景)
 */

import { SCENES } from '../data/scenes.js';
import { store } from '../store.js';

export function initSceneGallery(modalEl, openBtn, onSelectScene, showToast) {
  function render() {
    const s = store.getState();

    modalEl.innerHTML = `
      <div class="scene-dialog" role="document">
        <div class="scene-modal-head">
          <div>
            <h2>禅院境象 · 八境任选</h2>
            <div style="font-size:12.5px; color:var(--text-muted); margin-top:2px;">点击任意实景即可入驻该殿堂或山水间修行</div>
          </div>

          <div class="scene-modal-toggles">
            <button type="button" class="pill-btn ${s.autoScene ? 'is-active' : ''}" id="toggle-auto-scene" title="切换殿堂或法器时自动匹配对应场景">
              随殿堂自动切景：${s.autoScene ? '开' : '关'}
            </button>
            <button type="button" class="pill-btn ${s.sceneAudioSync ? 'is-active' : ''}" id="toggle-audio-sync" title="切换场景时自动调整清音白噪音配乐">
              切景联动清音：${s.sceneAudioSync ? '开' : '关'}
            </button>
            <button type="button" class="pill-btn" id="scene-modal-close">收起</button>
          </div>
        </div>

        <div class="scene-grid">
          ${SCENES.map((sc) => {
            const active = sc.id === s.scene;
            return `
              <button type="button" class="scene-card ${active ? 'is-active' : ''}" data-pick-scene="${sc.id}" id="gallery-card-${sc.id}">
                <div class="scene-card-thumb">
                  <img src="${sc.thumb}" alt="${sc.name}" loading="lazy" decoding="async" />
                  <span class="scene-card-cat">${sc.category}</span>
                  ${active ? '<span class="scene-card-current">当前</span>' : ''}
                </div>
                <div class="scene-card-body">
                  <strong>${sc.name}</strong>
                  <span>${sc.desc}</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    modalEl.querySelector('#scene-modal-close').addEventListener('click', close);

    modalEl.querySelector('#toggle-auto-scene').addEventListener('click', () => {
      const next = !store.getState().autoScene;
      store.setAutoScene(next);
      showToast(next ? '已开启随殿堂自动切景' : '已固定当前所选场景');
      render();
    });

    modalEl.querySelector('#toggle-audio-sync').addEventListener('click', () => {
      const next = !store.getState().sceneAudioSync;
      store.setSceneAudioSync(next);
      showToast(next ? '切景时将自动匹配清音白噪音' : '已关闭切景清音联动');
      render();
    });

    modalEl.querySelectorAll('[data-pick-scene]').forEach((card) => {
      card.addEventListener('click', () => {
        const sceneId = card.dataset.pickScene;
        onSelectScene(sceneId, { userInitiated: true });
        close();
      });
    });
  }

  function open() {
    render();
    modalEl.hidden = false;
  }

  function close() {
    modalEl.hidden = true;
  }

  openBtn?.addEventListener('click', open);
  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) close();
  });

  store.subscribe(() => {
    if (!modalEl.hidden) render();
  });

  return { open, close };
}

export function mountSceneStrip(slotEl, onSelectScene, onOpenGallery, isBottom = false) {
  if (!slotEl) return;
  slotEl.classList.add('scene-strip-shell');
  if (isBottom) slotEl.classList.add('is-bottom');

  function renderChips(activeId) {
    slotEl.innerHTML = `
      <div class="scene-quick-strip" role="group" aria-label="快捷切换禅修场景">
        ${SCENES.map((sc) => {
          const active = sc.id === activeId;
          return `
            <button type="button" class="scene-chip ${active ? 'is-active' : ''}" data-strip-scene="${sc.id}" title="${sc.name} · ${sc.desc}">
              <img src="${sc.thumb}" alt="${sc.name}" loading="lazy" decoding="async" />
              <span class="scene-chip-label">${sc.name}</span>
            </button>
          `;
        }).join('')}
        <button type="button" class="scene-chip is-more" data-strip-gallery="true" title="打开八境场景画廊">
          <span>八境画廊</span>
        </button>
      </div>
    `;

    slotEl.querySelectorAll('[data-strip-scene]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectScene(btn.dataset.stripScene, { userInitiated: true });
      });
    });

    slotEl.querySelector('[data-strip-gallery]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      onOpenGallery?.();
    });
  }

  renderChips(store.getState().scene);

  store.subscribe((s) => {
    slotEl.querySelectorAll('[data-strip-scene]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.stripScene === s.scene);
    });
  });
}
