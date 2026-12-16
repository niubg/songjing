/**
 * Qingjing Zen Sanctuary Main Entry Controller (清境 · 禅修诵经)
 */

import { store } from './store.js';
import { zenAudio } from './audio.js';
import { initAtmosphereCanvas } from './canvas/atmosphere.js';
import { initBellModule } from './modules/bell.js';
import { initSutraModule } from './modules/sutra.js';
import { initMeditateModule } from './modules/meditate.js';
import { initBlessingModule } from './modules/blessing.js';
import { initMixerPopover } from './modules/mixer.js';
import { initJournalModal } from './modules/journal.js';

const SCENES = [
  { id: 'night', label: '夜月', src: './assets/scene-night.webp', fallback: './assets/scene-night.jpg' },
  { id: 'dawn', label: '晨山', src: './assets/scene-dawn.webp', fallback: './assets/scene-dawn.jpg' },
  { id: 'bamboo', label: '竹雨', src: './assets/scene-bamboo.webp', fallback: './assets/scene-bamboo.jpg' },
];

const VIEW_ORDER = ['bell', 'sutra', 'meditate', 'blessing'];

function createToastManager(rootEl) {
  return function showToast(message) {
    if (!rootEl || !message) return;
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = message;
    rootEl.appendChild(item);
    window.setTimeout(() => {
      item.style.opacity = '0';
      item.style.transition = 'opacity 0.25s ease';
      window.setTimeout(() => item.remove(), 260);
    }, 2400);
  };
}

function bootstrap() {
  const showToast = createToastManager(document.getElementById('toast-root'));

  // Crossfade backdrop images (with .jpg fallback if browser doesn't decode WebP)
  const imgA = document.getElementById('scene-img-a');
  const imgB = document.getElementById('scene-img-b');
  let frontImg = imgA;
  let backImg = imgB;

  const sceneCycleBtn = document.getElementById('scene-cycle-btn');
  const sceneLabelEl = document.getElementById('scene-label');
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const themeLabelEl = document.getElementById('theme-label');
  const zenExitBtn = document.getElementById('zen-exit-btn');

  const atmosphere = initAtmosphereCanvas(document.getElementById('atmosphere-canvas'));

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeLabelEl.textContent = theme === 'night' ? '夜' : '昼';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'night' ? '#181512' : '#efe7d8');
    }
  }

  function applyScene(sceneId, immediate = false) {
    const info = SCENES.find((s) => s.id === sceneId) || SCENES[0];
    document.documentElement.dataset.scene = info.id;
    sceneLabelEl.textContent = info.label;
    atmosphere.setScene(info.id);

    if (immediate) {
      frontImg.src = info.src;
      frontImg.onerror = () => {
        frontImg.onerror = null;
        frontImg.src = info.fallback;
      };
      frontImg.classList.add('is-visible');
      backImg.classList.remove('is-visible');
      return;
    }

    backImg.onerror = () => {
      backImg.onerror = null;
      backImg.src = info.fallback;
    };
    backImg.src = info.src;
    backImg.classList.add('is-visible');
    frontImg.classList.remove('is-visible');
    const prevFront = frontImg;
    frontImg = backImg;
    backImg = prevFront;
  }

  function setZenFocus(enabled) {
    document.body.dataset.zenFocus = enabled ? 'true' : 'false';
    zenExitBtn.hidden = !enabled;
  }

  zenExitBtn.addEventListener('click', () => setZenFocus(false));

  // Initialize Popover & Modal
  const mixer = initMixerPopover(
    document.getElementById('mixer-popover'),
    document.getElementById('mixer-toggle-btn'),
    document.getElementById('sound-status-dot')
  );
  const journal = initJournalModal(
    document.getElementById('journal-modal'),
    document.getElementById('journal-open-btn'),
    showToast
  );

  // Initialize 4 Sanctuary Views
  const viewControllers = {
    bell: initBellModule(document.getElementById('view-bell')),
    sutra: initSutraModule(document.getElementById('view-sutra'), showToast),
    meditate: initMeditateModule(document.getElementById('view-meditate'), showToast, setZenFocus),
    blessing: initBlessingModule(document.getElementById('view-blessing'), showToast),
  };

  let activeView = 'bell';

  function switchView(nextView) {
    if (!VIEW_ORDER.includes(nextView)) return;
    if (nextView === activeView) return;

    viewControllers[activeView]?.onHide?.();
    activeView = nextView;

    VIEW_ORDER.forEach((v) => {
      const el = document.getElementById(`view-${v}`);
      const isCur = v === nextView;
      el.hidden = !isCur;
      el.classList.toggle('is-active', isCur);
    });

    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === nextView);
    });

    if (nextView !== 'meditate') setZenFocus(false);
    viewControllers[nextView]?.onShow?.();
    history.replaceState(null, '', `#${nextView}`);
  }

  // Bind Desktop & Mobile H5 Nav Tabs + Brand link
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  document.getElementById('brand-home').addEventListener('click', (e) => {
    e.preventDefault();
    switchView('bell');
  });

  // Scene Switcher
  sceneCycleBtn.addEventListener('click', () => {
    const cur = store.getState().scene;
    const idx = SCENES.findIndex((s) => s.id === cur);
    const next = SCENES[(idx + 1) % SCENES.length];
    store.setScene(next.id);
    applyScene(next.id, false);
    showToast(`禅院境象已切换为「${next.label}」`);
  });

  // Theme Switcher
  themeToggleBtn.addEventListener('click', () => {
    const next = store.getState().theme === 'night' ? 'day' : 'night';
    store.setTheme(next);
    applyTheme(next);
    showToast(next === 'night' ? '已切换至夜禅幽境' : '已切换至宣纸素雅');
  });

  // Global Keyboard Shortcuts (ignored while typing inside inputs)
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) {
      return;
    }

    if (e.key === 'Escape') {
      mixer.close();
      journal.close();
      setZenFocus(false);
      return;
    }

    if (e.key === '1') switchView('bell');
    else if (e.key === '2') switchView('sutra');
    else if (e.key === '3') switchView('meditate');
    else if (e.key === '4') switchView('blessing');
    else if (e.key === 'm' || e.key === 'M') {
      const muted = mixer.toggleMute();
      showToast(muted ? '禅院已全部静音' : '声音已恢复');
    } else if (e.code === 'Space') {
      e.preventDefault();
      viewControllers[activeView]?.handleSpace?.();
    }
  });

  // Global first-gesture audio unlock for iOS Safari & Chrome Mobile
  const unlockOnce = () => {
    zenAudio.unlock();
  };
  window.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
  window.addEventListener('keydown', unlockOnce, { once: true, passive: true });

  // Initial State Hydration
  const initialState = store.getState();
  applyTheme(initialState.theme || 'night');
  applyScene(initialState.scene || 'night', true);

  const hashView = window.location.hash.replace('#', '');
  if (VIEW_ORDER.includes(hashView) && hashView !== 'bell') {
    switchView(hashView);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
