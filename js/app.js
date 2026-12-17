/**
 * Qingjing Zen Sanctuary Main Entry Controller (清境 · 禅修诵经)
 */

import { store } from './store.js';
import { zenAudio } from './audio.js';
import { SCENES, VIEW_DEFAULT_SCENE, getSceneById } from './data/scenes.js';
import { initAtmosphereCanvas } from './canvas/atmosphere.js';
import { initBellModule } from './modules/bell.js';
import { initSutraModule } from './modules/sutra.js';
import { initMeditateModule } from './modules/meditate.js';
import { initBlessingModule } from './modules/blessing.js';
import { initMixerPopover } from './modules/mixer.js';
import { initJournalModal } from './modules/journal.js';
import { initSceneGallery } from './modules/scenes.js';
import { initGamesModule } from './modules/games.js';

const VIEW_ORDER = ['bell', 'sutra', 'meditate', 'blessing', 'play'];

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

  // Initialize Popover & Modals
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

  function applyScene(sceneId, { immediate = false, syncAudio = false } = {}) {
    const info = getSceneById(sceneId);
    document.documentElement.dataset.scene = info.id;
    sceneLabelEl.textContent = info.name;
    atmosphere.setScene(info.id);

    if (immediate) {
      frontImg.onerror = () => {
        frontImg.onerror = null;
        frontImg.src = info.fallback;
      };
      frontImg.src = info.src;
      frontImg.classList.add('is-visible');
      backImg.classList.remove('is-visible');
    } else if (frontImg.getAttribute('data-scene-id') !== info.id) {
      backImg.onerror = () => {
        backImg.onerror = null;
        backImg.src = info.fallback;
      };
      backImg.src = info.src;
      backImg.setAttribute('data-scene-id', info.id);
      backImg.classList.add('is-visible');
      frontImg.classList.remove('is-visible');
      const prevFront = frontImg;
      frontImg = backImg;
      backImg = prevFront;
    }
    frontImg.setAttribute('data-scene-id', info.id);

    if (syncAudio && info.soundProfile && !zenAudio.muted) {
      const shouldPlay = store.getState().sceneAudioSync || zenAudio.isAnyPlaying();
      if (shouldPlay) {
        zenAudio.applyChannelMap(info.soundProfile);
        mixer.syncUI();
      }
    }
  }

  function handleSelectScene(sceneId, { userInitiated = false } = {}) {
    const info = getSceneById(sceneId);
    if (userInitiated) {
      store.setAutoScene(false);
    }
    store.setScene(info.id);
    applyScene(info.id, { immediate: false, syncAudio: true });
    if (userInitiated) {
      showToast(`已入驻「${info.name}」`);
    }
  }

  const sceneGallery = initSceneGallery(
    document.getElementById('scene-modal'),
    document.getElementById('scene-gallery-btn'),
    handleSelectScene,
    showToast
  );

  function setZenFocus(enabled) {
    document.body.dataset.zenFocus = enabled ? 'true' : 'false';
    zenExitBtn.hidden = !enabled;
  }

  zenExitBtn.addEventListener('click', () => setZenFocus(false));

  function handleContextChange(contextKey) {
    if (!store.getState().autoScene) return;
    const mappedScene = VIEW_DEFAULT_SCENE[contextKey];
    if (mappedScene && mappedScene !== store.getState().scene) {
      store.setScene(mappedScene);
      applyScene(mappedScene, { immediate: false, syncAudio: true });
    }
  }

  // Initialize 4 Sanctuary Views
  const viewControllers = {
    bell: initBellModule(document.getElementById('view-bell'), {
      onContextChange: handleContextChange,
      onSelectScene: handleSelectScene,
      onOpenGallery: () => sceneGallery.open(),
    }),
    sutra: initSutraModule(document.getElementById('view-sutra'), showToast),
    meditate: initMeditateModule(
      document.getElementById('view-meditate'),
      showToast,
      setZenFocus,
      {
        onSelectScene: handleSelectScene,
        onOpenGallery: () => sceneGallery.open(),
        onEnterWorld: (sceneId) => {
          switchView('play');
          viewControllers.play.enterWorldScene?.(sceneId, { walkToCushion: true });
        },
      }
    ),
    blessing: initBlessingModule(document.getElementById('view-blessing'), showToast, {
      onContextChange: handleContextChange,
    }),
    play: initGamesModule(document.getElementById('view-play'), showToast, {
      onContextChange: handleContextChange,
      onSelectScene: (sceneId) => handleSelectScene(sceneId, { userInitiated: false }),
      onOpenJournal: () => document.getElementById('journal-open-btn')?.click(),
    }),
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

    const ctxKey = viewControllers[nextView]?.getContext?.() || nextView;
    handleContextChange(ctxKey);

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
      sceneGallery.close();
      setZenFocus(false);
      viewControllers[activeView]?.handleEscape?.();
      return;
    }

    if (e.key === '1') switchView('bell');
    else if (e.key === '2') switchView('sutra');
    else if (e.key === '3') switchView('meditate');
    else if (e.key === '4') switchView('blessing');
    else if (e.key === '5') switchView('play');
    else if (e.key === 'm' || e.key === 'M') {
      const muted = mixer.toggleMute();
      showToast(muted ? '禅院已全部静音' : '声音已恢复');
    } else if (viewControllers[activeView]?.handleKey?.(e)) {
      return;
    } else if (e.code === 'Space') {
      e.preventDefault();
      viewControllers[activeView]?.handleSpace?.();
    }
  });

  document.addEventListener('keyup', (e) => {
    viewControllers[activeView]?.handleKeyUp?.(e);
  });

  window.addEventListener('blur', () => {
    viewControllers[activeView]?.clearKeys?.();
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

  // Ensure stored scene exists in 8-scene catalog
  const validInitialScene = SCENES.some((s) => s.id === initialState.scene)
    ? initialState.scene
    : 'bell-tower';
  applyScene(validInitialScene, { immediate: true, syncAudio: false });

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
