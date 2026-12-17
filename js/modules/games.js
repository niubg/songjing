/**
 * 游寺入禅 · 禅游雅趣 Module Hub (Embodied 2.5D Temple World + Zen Games Orchestrator)
 */

import { store, getDailyQuestStatus } from '../store.js';
import { createTempleWorld } from '../world/templeWorld.js';
import { createRhythmGame } from '../games/rhythm.js';
import { createWorryGame } from '../games/worry.js';
import { createGardenGame } from '../games/garden.js';

export function initGamesModule(rootEl, showToast, { onContextChange, onSelectScene, onOpenJournal } = {}) {
  let activeGame = 'world';
  let isViewVisible = false;

  rootEl.innerHTML = `
    <div class="play-shell">
      <div class="play-header-row">
        <div class="segmented-control play-sub-tabs" role="tablist" aria-label="游寺与禅游模式切换">
          <button type="button" class="seg-btn is-active" data-game-tab="world">化身游寺</button>
          <button type="button" class="seg-btn" data-game-tab="rhythm">梵音节奏</button>
          <button type="button" class="seg-btn" data-game-tab="worry">破妄消烦</button>
          <button type="button" class="seg-btn" data-game-tab="garden">枯山水</button>
        </div>

        <button type="button" class="pill-btn quest-summary-pill" id="play-quest-pill" title="查看今日禅课详情并领取回向功德">
          <span>今日禅课</span>
          <strong id="play-quest-progress">0/3</strong>
        </button>
      </div>

      <div class="zen-panel is-scenic play-stage-panel">
        <section class="game-panel" id="game-panel-world" aria-label="化身游寺入禅"></section>
        <section class="game-panel" id="game-panel-rhythm" aria-label="梵音节奏木鱼音游" hidden></section>
        <section class="game-panel" id="game-panel-worry" aria-label="破妄消烦拂尘净心" hidden></section>
        <section class="game-panel" id="game-panel-garden" aria-label="枯山水禅庭造景" hidden></section>
      </div>
    </div>
  `;

  const tabBtns = Array.from(rootEl.querySelectorAll('[data-game-tab]'));
  const questPillBtn = rootEl.querySelector('#play-quest-pill');
  const questProgressEl = rootEl.querySelector('#play-quest-progress');

  const panels = {
    world: rootEl.querySelector('#game-panel-world'),
    rhythm: rootEl.querySelector('#game-panel-rhythm'),
    worry: rootEl.querySelector('#game-panel-worry'),
    garden: rootEl.querySelector('#game-panel-garden'),
  };

  function refreshQuestPill(s = store.getState()) {
    const q = getDailyQuestStatus(s);
    if (q.bonusClaimed) {
      questProgressEl.textContent = '已回向 ✓';
      questPillBtn.classList.remove('is-claimable');
    } else if (q.canClaim) {
      questProgressEl.textContent = '圆满可领 +50';
      questPillBtn.classList.add('is-claimable');
    } else {
      questProgressEl.textContent = `${q.completedCount}/${q.totalCount}`;
      questPillBtn.classList.remove('is-claimable');
    }
  }

  const controllers = {
    world: createTempleWorld(panels.world, showToast, {
      onSelectScene,
      onQuestProgress: () => refreshQuestPill(),
    }),
    rhythm: createRhythmGame(panels.rhythm, showToast, () => refreshQuestPill()),
    worry: createWorryGame(panels.worry, showToast, () => refreshQuestPill()),
    garden: createGardenGame(panels.garden, showToast, () => refreshQuestPill()),
  };

  function getContext() {
    if (activeGame === 'world') return controllers.world.getCurrentSceneId();
    if (activeGame === 'rhythm') return 'play:rhythm';
    if (activeGame === 'worry') return 'play:worry';
    if (activeGame === 'garden') return 'play:garden';
    return 'play';
  }

  function switchGame(nextTab) {
    if (!panels[nextTab] || nextTab === activeGame) return;
    if (isViewVisible) {
      controllers[activeGame]?.onHide?.();
    }
    activeGame = nextTab;

    tabBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.gameTab === nextTab));
    Object.entries(panels).forEach(([id, el]) => {
      el.hidden = id !== nextTab;
    });

    if (nextTab === 'world') {
      onSelectScene?.(controllers.world.getCurrentSceneId());
    } else {
      onContextChange?.(getContext());
    }
    if (isViewVisible) {
      controllers[activeGame]?.onShow?.();
    }
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchGame(btn.dataset.gameTab));
  });

  questPillBtn.addEventListener('click', () => {
    if (onOpenJournal) onOpenJournal();
  });

  let lastStoreScene = store.getState().scene;
  store.subscribe((s) => {
    refreshQuestPill(s);
    const sceneChangedInStore = s.scene && s.scene !== lastStoreScene;
    lastStoreScene = s.scene;
    if (
      sceneChangedInStore &&
      isViewVisible &&
      activeGame === 'world' &&
      s.scene !== controllers.world.getCurrentSceneId()
    ) {
      controllers.world.goToScene(s.scene, { walkToCushion: false });
    }
  });
  refreshQuestPill();

  return {
    getContext,
    enterWorldScene(sceneId, { walkToCushion = true } = {}) {
      if (activeGame !== 'world') switchGame('world');
      controllers.world.goToScene(sceneId || 'buddha-hall', { walkToCushion, silent: true });
    },
    handleKey(e) {
      return controllers[activeGame]?.handleKey?.(e) || false;
    },
    handleKeyUp(e) {
      controllers[activeGame]?.handleKeyUp?.(e);
    },
    handleSpace() {
      controllers[activeGame]?.handleSpace?.();
    },
    handleEscape() {
      return controllers[activeGame]?.handleEscape?.() || false;
    },
    clearKeys() {
      controllers.world?.clearKeys?.();
    },
    onShow() {
      isViewVisible = true;
      refreshQuestPill();
      if (activeGame === 'world') {
        lastStoreScene = controllers.world.getCurrentSceneId();
        onSelectScene?.(lastStoreScene);
      }
      controllers[activeGame]?.onShow?.();
    },
    onHide() {
      isViewVisible = false;
      controllers[activeGame]?.onHide?.();
    },
  };
}
