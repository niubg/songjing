/**
 * Personal Zen Practice Journal Modal (个人修行录 · 境界与印记)
 */

import { store, getRealmInfo, getZenSeals, getDailyQuestStatus } from '../store.js';

export function initJournalModal(modalEl, openBtn, showToast) {
  let confirmReset = false;

  function render() {
    const s = store.getState();
    const realm = getRealmInfo(s);
    const seals = getZenSeals(s);
    const quests = getDailyQuestStatus(s);

    const logsHtml =
      s.recentLogs.length > 0
        ? s.recentLogs
            .map((l) => `<div class="log-row"><span>${l.label}</span><time>${l.time}</time></div>`)
            .join('')
        : '<div class="log-row"><span>今日初入清境，尚未记录修行足迹</span><time>此刻</time></div>';

    modalEl.innerHTML = `
      <div class="journal-dialog" role="document">
        <div class="journal-header">
          <div>
            <div style="font-size:12.5px; color:var(--text-muted); letter-spacing:0.14em;">清境修行印记 · 连续修行 ${s.streakDays} 天</div>
            <h2 class="journal-realm">${realm.current.name}</h2>
            <div style="font-size:13.5px; color:var(--text-secondary);">${realm.current.desc}${
              realm.next ? ` · 距「${realm.next.name}」还需 ${realm.next.min - realm.score} 功德` : ' · 已臻圆融之境'
            }</div>
          </div>
          <button type="button" class="pill-btn" id="journal-close-btn" aria-label="关闭修行录">收起</button>
        </div>

        <div style="height:6px; border-radius:99px; background:var(--bg-subtle); overflow:hidden;">
          <div style="height:100%; width:${realm.progress}%; background:linear-gradient(90deg, var(--accent-gold), var(--accent-seal)); transition:width 0.4s ease;"></div>
        </div>

        <div class="journal-stats-grid">
          <div class="stat-tile"><span>古刹撞钟</span><strong>${s.bellCount} 声</strong></div>
          <div class="stat-tile"><span>木鱼功德</span><strong>${s.muyuCount} 声</strong></div>
          <div class="stat-tile"><span>盘玩念珠</span><strong>${s.malaRounds} 串 (${s.beadCount})</strong></div>
          <div class="stat-tile"><span>静坐调息</span><strong>${s.meditateMinutes} 分钟</strong></div>
          <div class="stat-tile"><span>敬香礼佛</span><strong>${s.incenseOfferings || 0} 柱</strong></div>
          <div class="stat-tile"><span>游历八境</span><strong>${s.visitedRooms?.length || 1} / 8</strong></div>
          <div class="stat-tile"><span>诵经圆满</span><strong>${s.sutraCount} 遍</strong></div>
          <div class="stat-tile"><span>抄经描红</span><strong>${s.tracedChars} 字</strong></div>
          <div class="stat-tile"><span>破妄化解</span><strong>${s.worriesCleared || 0} 念</strong></div>
          <div class="stat-tile"><span>音游连击</span><strong>${s.rhythmMaxCombo || 0} 连</strong></div>
          <div class="stat-tile"><span>枯山造景</span><strong>${s.gardenCreations || 0} 境</strong></div>
          <div class="stat-tile"><span>今日禅课</span><strong>${quests.completedCount}/${quests.totalCount}</strong></div>
        </div>

        <div>
          <div class="quest-header-row">
            <h3 class="side-section-title" style="margin:0;">今日禅课（${quests.completedCount}/${quests.totalCount}）</h3>
            <button type="button" class="pill-btn ${quests.canClaim ? 'is-primary' : ''}" id="journal-claim-quest-btn" ${quests.canClaim ? '' : 'disabled'}>
              ${quests.bonusClaimed ? '今日功德已回向 ✓' : quests.allDone ? '领取今日功德 (+50)' : '三课圆满可领 (+50)'}
            </button>
          </div>
          <div class="quest-list">
            ${quests.items
              .map(
                (item) => `
              <div class="quest-item ${item.done ? 'is-done' : ''}">
                <div class="quest-item-info">
                  <strong>${item.label}</strong>
                  <span>${item.desc}</span>
                </div>
                <span class="quest-progress">${item.current} / ${item.target} ${item.done ? '✓' : ''}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div>
          <h3 class="side-section-title">禅印徽记</h3>
          <div class="seals-grid">
            ${seals
              .map(
                (seal) =>
                  `<span class="zen-seal-badge ${seal.earned ? 'is-earned' : ''}" title="${seal.hint}">${seal.name}</span>`
              )
              .join('')}
          </div>
        </div>

        <div>
          <h3 class="side-section-title">近期修习足迹</h3>
          <div class="journal-log-list">${logsHtml}</div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding-top:6px; border-top:1px solid var(--border-hairline);">
          <span style="font-size:12px; color:var(--text-muted);">所有修行记录均安全保存在本地浏览器</span>
          <button type="button" class="pill-btn" id="journal-reset-btn" style="color:var(--accent-seal);">
            ${confirmReset ? '确认清空全部记录？' : '重置记录'}
          </button>
        </div>
      </div>
    `;

    modalEl.querySelector('#journal-close-btn').addEventListener('click', close);
    modalEl.querySelector('#journal-claim-quest-btn').addEventListener('click', () => {
      if (store.claimDailyQuestBonus()) {
        showToast('今日禅课圆满，已领取 +50 功德回向');
        render();
      }
    });
    modalEl.querySelector('#journal-reset-btn').addEventListener('click', () => {
      if (!confirmReset) {
        confirmReset = true;
        render();
        return;
      }
      confirmReset = false;
      store.resetAll();
      showToast('修行记录已归零，重新起修');
      render();
    });
  }

  function open() {
    confirmReset = false;
    render();
    modalEl.hidden = false;
  }

  function close() {
    confirmReset = false;
    modalEl.hidden = true;
  }

  openBtn.addEventListener('click', open);
  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) close();
  });

  store.subscribe(() => {
    if (!modalEl.hidden) render();
  });

  return { open, close };
}
