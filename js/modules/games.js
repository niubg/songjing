/**
 * 禅游雅趣 Module Hub (Playful Zen Games Tab Orchestrator)
 * Hosts 3 playable Song-Dynasty ink Zen games + Daily Quest status pill.
 */

import { store, getDailyQuestStatus } from '../store.js';
import { createRhythmGame } from '../games/rhythm.js';
import { createWorryGame } from '../games/worry.js';
import { createGardenGame } from '../games/garden.js';

export function initGamesModule(rootEl, showToast, { onContextChange, onOpenJournal } = {}) {
  let activeGame = 'rhythm';
  let isViewVisible = false;

  rootEl.innerHTML = `
    <div class="play-shell">
      <div class="play-header-row">
        <div class="segmented-control play-sub-tabs" role="tablist" aria-label="禅游雅趣玩法切换">
          <button type="button" class="seg-btn is-active" data-game-tab="rhythm">梵音节奏</button>
          <button type="button" class="seg-btn" data-game-tab="worry">破妄消烦</button>
          <button type="button" class="seg-btn" data-game-tab="garden">枯山水</button>
        </div>

        <button type="button" class="pill-btn quest-summary-pill" id="play-quest-pill" title="查看今日禅课详情并领取回向功德">
          <span>今日禅课</span>
          <strong id="play-quest-progress">0/3</strong>
        </button>
      </div>

      <div class="zen-panel is-scenic play-stage-panel">
        <section class="game-panel" id="game-panel-rhythm" aria-label="梵音节奏木鱼音游"></section>
        <section class="game-panel" id="game-panel-worry" aria-label="破妄消烦拂尘净心" hidden></section>
        <section class="game-panel" id="game-panel-garden" aria-label="枯山水禅庭造景" hidden></section>
      </div>
    </div>
  `;

  const tabBtns = Array.from(rootEl.querySelectorAll('[data-game-tab]'));
  const questPillBtn = rootEl.querySelector('#play-quest-pill');
  const questProgressEl = rootEl.querySelector('#play-quest-progress');

  const panels = {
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
    rhythm: createRhythmGame(panels.rhythm, showToast, () => refreshQuestPill()),
    worry: createWorryGame(panels.worry, showToast, () => refreshQuestPill()),
    garden: createGardenGame(panels.garden, showToast, () => refreshQuestPill()),
  };

  function getContext() {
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

    if (onContextChange) onContextChange(getContext());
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

  store.subscribe(refreshQuestPill);
  refreshQuestPill();

  return {
    getContext,
    handleKey(e) {
      return controllers[activeGame]?.handleKey?.(e) || false;
    },
    handleSpace() {
      controllers[activeGame]?.handleSpace?.();
    },
    onShow() {
      isViewVisible = true;
      refreshQuestPill();
      controllers[activeGame]?.onShow?.();
    },
    onHide() {
      isViewVisible = false;
      controllers[activeGame]?.onHide?.();
    },
  };
}
