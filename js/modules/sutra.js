/**
 * Sutra Sanctuary Module (诵经 · 抄经描红 · 108颗檀木念珠)
 */

import { SUTRAS } from '../data/sutras.js';
import { zenAudio } from '../audio.js';
import { store } from '../store.js';

export function initSutraModule(container, showToast) {
  let currentSutraId = 'xinjing';
  let mode = 'read'; // 'read' | 'trace'
  let verticalLayout = false;
  let showNotes = true;
  let fontSize = 20;

  // Read playback state
  let activePhraseIdx = 0;
  let isPlaying = false;
  let playSpeed = 1; // 0.75, 1, 1.35
  let withWoodenFish = true;
  let withVoice = false;
  let playTimer = null;
  let completedBanner = false;

  // Calligraphy tracing state
  let traceLineIdx = 0;
  let traceMatchedChars = 0;
  let isComposing = false;

  container.innerHTML = `
    <div class="sutra-toolbar">
      <div class="sutra-tabs" role="tablist" aria-label="经文典籍">
        <button type="button" class="seg-btn is-active" data-sutra="xinjing" id="sutra-tab-xinjing">心经</button>
        <button type="button" class="seg-btn" data-sutra="qingjing" id="sutra-tab-qingjing">清静经</button>
        <button type="button" class="seg-btn" data-sutra="daodejing" id="sutra-tab-daodejing">道德经</button>
        <button type="button" class="seg-btn" data-sutra="mantra" id="sutra-tab-mantra">佛号真言</button>
      </div>

      <div class="sutra-options">
        <div class="segmented-control" role="tablist" aria-label="修习方式">
          <button type="button" class="seg-btn is-active" data-smode="read" id="mode-btn-read">诵经</button>
          <button type="button" class="seg-btn" data-smode="trace" id="mode-btn-trace">抄经描红</button>
        </div>
        <button type="button" class="pill-btn" id="sutra-layout-btn">竖排</button>
        <button type="button" class="pill-btn is-active" id="sutra-notes-btn">译注</button>
        <button type="button" class="pill-btn" id="sutra-font-btn">字号 中</button>
      </div>
    </div>

    <div class="sutra-scroll" id="sutra-scroll-box"></div>

    <div class="zen-panel sutra-playback-bar" id="sutra-playback-bar">
      <div class="playback-group">
        <button type="button" class="pill-btn is-primary" id="sutra-play-btn">开始跟诵</button>
        <button type="button" class="pill-btn" id="sutra-prev-btn" title="上一句">上句</button>
        <button type="button" class="pill-btn" id="sutra-next-btn" title="下一句">下句</button>
      </div>
      <div class="playback-group">
        <button type="button" class="pill-btn is-active" id="sutra-muyu-sync">木鱼伴奏：开</button>
        <button type="button" class="pill-btn" id="sutra-voice-btn">语音朗诵：关</button>
        <button type="button" class="pill-btn" id="sutra-speed-btn">语速：常</button>
      </div>
    </div>

    <!-- 108-Bead Sandalwood Mala Dock -->
    <div class="zen-panel mala-dock">
      <button type="button" class="mala-strip-btn" id="mala-advance-btn" aria-label="拨动檀木念珠">
        <svg class="mala-beads-svg" viewBox="0 0 360 44" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="sandalBead" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stop-color="#c9854a" />
              <stop offset="60%" stop-color="#7c421d" />
              <stop offset="100%" stop-color="#3c1b09" />
            </radialGradient>
            <radialGradient id="guruBead" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stop-color="#f2d68d" />
              <stop offset="60%" stop-color="#b98a3e" />
              <stop offset="100%" stop-color="#614215" />
            </radialGradient>
          </defs>
          <!-- Silk Cord -->
          <path d="M12 22 Q180 34 348 22" fill="none" stroke="#9d3224" stroke-width="2.5" />
          <!-- Beads rendered dynamically in JS -->
          <g id="mala-beads-group"></g>
        </svg>
        <span style="font-size:13px; letter-spacing:0.1em; white-space:nowrap;">拨念珠</span>
      </button>

      <div class="mala-meta">
        <div class="counter-badge">念珠 <strong id="mala-bead-num">0</strong> / 108</div>
        <div class="counter-badge">圆满 <strong id="mala-rounds-num">0</strong> 串</div>
        <button type="button" class="pill-btn" id="mala-reset-btn" title="归零本串计数">归零</button>
      </div>
    </div>
  `;

  const scrollBox = container.querySelector('#sutra-scroll-box');
  const playbackBar = container.querySelector('#sutra-playback-bar');
  const playBtn = container.querySelector('#sutra-play-btn');
  const prevBtn = container.querySelector('#sutra-prev-btn');
  const nextBtn = container.querySelector('#sutra-next-btn');
  const muyuSyncBtn = container.querySelector('#sutra-muyu-sync');
  const voiceBtn = container.querySelector('#sutra-voice-btn');
  const speedBtn = container.querySelector('#sutra-speed-btn');
  const layoutBtn = container.querySelector('#sutra-layout-btn');
  const notesBtn = container.querySelector('#sutra-notes-btn');
  const fontBtn = container.querySelector('#sutra-font-btn');

  const malaAdvanceBtn = container.querySelector('#mala-advance-btn');
  const malaBeadsGroup = container.querySelector('#mala-beads-group');
  const malaBeadNum = container.querySelector('#mala-bead-num');
  const malaRoundsNum = container.querySelector('#mala-rounds-num');
  const malaResetBtn = container.querySelector('#mala-reset-btn');

  function renderMalaBeads(beadOffset = 0) {
    let svg = '';
    const count = 13;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = 24 + t * 312;
      const y = 22 + Math.sin(t * Math.PI) * 6;
      const isCenter = i === Math.floor(count / 2);
      const isGuru = isCenter && beadOffset % 108 === 0 && beadOffset > 0;
      const r = isCenter ? 12.5 : 10;
      svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${isGuru ? 'url(#guruBead)' : 'url(#sandalBead)'}" stroke="rgba(255,230,190,0.22)" stroke-width="0.8" />`;
      if (isGuru) {
        svg += `<path d="M${x} ${y + 12} L${x - 4} ${y + 22} M${x} ${y + 12} L${x + 4} ${y + 22}" stroke="#b53b2a" stroke-width="2" stroke-linecap="round" />`;
      }
    }
    malaBeadsGroup.innerHTML = svg;
  }

  function renderScrollContent() {
    const sutra = SUTRAS[currentSutraId];
    scrollBox.style.setProperty('--sutra-font-size', `${fontSize}px`);
    scrollBox.classList.toggle('is-vertical', verticalLayout && mode === 'read');

    if (mode === 'read') {
      const phrasesHtml = sutra.phrases
        .map((p, idx) => {
          const active = idx === activePhraseIdx ? 'is-active' : '';
          const noteHtml = showNotes ? `<div class="sutra-note">${p.note}</div>` : '';
          return `
            <div class="sutra-phrase ${active}" data-phrase-idx="${idx}">
              <div class="sutra-line">${p.text}</div>
              ${noteHtml}
            </div>
          `;
        })
        .join('');

      const bannerHtml = completedBanner
        ? `
          <div class="dedication-banner">
            <h4>诵毕回向</h4>
            <p>${sutra.dedication}</p>
          </div>
        `
        : '';

      scrollBox.innerHTML = `
        <div class="sutra-scroll-header">
          <h3 class="sutra-scroll-title">${sutra.title}</h3>
          <p class="sutra-scroll-meta">${sutra.meta}</p>
        </div>
        <div class="sutra-phrases">${phrasesHtml}</div>
        ${bannerHtml}
      `;

      scrollBox.querySelectorAll('.sutra-phrase').forEach((el) => {
        el.addEventListener('click', () => {
          activePhraseIdx = Number(el.dataset.phraseIdx);
          completedBanner = false;
          renderScrollContent();
          if (withWoodenFish) {
            zenAudio.unlock();
            zenAudio.playWoodenFish(0.8);
          }
          if (withVoice) speakPhrase(sutra.phrases[activePhraseIdx].text);
        });
      });

      const activeEl = scrollBox.querySelector('.sutra-phrase.is-active');
      activeEl?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    } else {
      // Calligraphy Tracing Mode (抄经描红)
      const phrase = sutra.phrases[traceLineIdx] || sutra.phrases[0];
      const chars = Array.from(phrase.text);
      const gridHtml = chars
        .map((ch, i) => {
          const isPunct = /[，。、；：！？·]/.test(ch);
          const done = i < traceMatchedChars || isPunct;
          return `<span class="trace-char ${isPunct ? 'is-punct' : ''} ${done ? 'is-done' : ''}">${ch}</span>`;
        })
        .join('');

      scrollBox.innerHTML = `
        <div class="sutra-scroll-header">
          <h3 class="sutra-scroll-title">${sutra.title} · 抄经</h3>
          <p class="sutra-scroll-meta">第 ${traceLineIdx + 1} / ${sutra.phrases.length} 句 · 凝神落笔，字字清净</p>
        </div>
        <div class="tracing-panel">
          <div class="tracing-progress">
            <span>当前经句描红（跳过标点即可）</span>
            <span>累计抄写：${store.getState().tracedChars} 字</span>
          </div>
          <div class="tracing-grid" id="tracing-grid">${gridHtml}</div>
          <div class="trace-input-row">
            <input type="text" class="trace-input" id="trace-ime-input" placeholder="在此输入上方汉字临摹（支持拼音输入法）" autocomplete="off" />
            <button type="button" class="pill-btn" id="trace-skip-btn">下一句</button>
          </div>
        </div>
      `;

      const traceInput = scrollBox.querySelector('#trace-ime-input');
      const skipBtn = scrollBox.querySelector('#trace-skip-btn');

      const evaluateTrace = (val) => {
        const cleanInput = Array.from(val.replace(/[，。、；：！？·\s]/g, ''));
        const cleanTarget = chars.filter((c) => !/[，。、；：！？·]/.test(c));
        let matchedClean = 0;
        for (let i = 0; i < cleanTarget.length && i < cleanInput.length; i++) {
          if (cleanInput[i] === cleanTarget[i]) matchedClean++;
          else break;
        }

        // Convert clean count back to raw char index
        let rawIdx = 0;
        let seenClean = 0;
        while (rawIdx < chars.length && seenClean < matchedClean) {
          if (!/[，。、；：！？·]/.test(chars[rawIdx])) seenClean++;
          rawIdx++;
        }

        if (rawIdx > traceMatchedChars) {
          zenAudio.unlock();
          zenAudio.playBrushStroke();
        }
        traceMatchedChars = rawIdx;

        // Update visual characters without rebuilding input focus
        const nodes = scrollBox.querySelectorAll('#tracing-grid .trace-char');
        nodes.forEach((n, idx) => {
          if (!n.classList.contains('is-punct')) {
            n.classList.toggle('is-done', idx < traceMatchedChars);
          }
        });

        if (matchedClean === cleanTarget.length && cleanTarget.length > 0) {
          store.recordTracedChars(cleanTarget.length, sutra.title);
          zenAudio.playYinqing();
          if (traceLineIdx + 1 < sutra.phrases.length) {
            traceLineIdx++;
            traceMatchedChars = 0;
            showToast('此句抄毕，墨韵自清');
            window.setTimeout(() => {
              renderScrollContent();
              scrollBox.querySelector('#trace-ime-input')?.focus();
            }, 360);
          } else {
            traceLineIdx = 0;
            traceMatchedChars = 0;
            store.recordSutraComplete(sutra.title);
            showToast(`《${sutra.shortName}》抄经圆满功德`);
            window.setTimeout(renderScrollContent, 500);
          }
        }
      };

      traceInput.addEventListener('compositionstart', () => {
        isComposing = true;
      });
      traceInput.addEventListener('compositionend', (e) => {
        isComposing = false;
        evaluateTrace(e.target.value);
      });
      traceInput.addEventListener('input', (e) => {
        if (!isComposing) evaluateTrace(e.target.value);
      });

      skipBtn.addEventListener('click', () => {
        traceLineIdx = (traceLineIdx + 1) % sutra.phrases.length;
        traceMatchedChars = 0;
        renderScrollContent();
      });
    }
  }

  function speakPhrase(text) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-CN';
      utter.rate = playSpeed === 0.75 ? 0.78 : playSpeed === 1.35 ? 1.15 : 0.92;
      utter.pitch = 0.9;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech errors
    }
  }

  function stopPlayback() {
    isPlaying = false;
    if (playTimer) {
      window.clearTimeout(playTimer);
      playTimer = null;
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    playBtn.textContent = '开始跟诵';
    playBtn.classList.add('is-primary');
  }

  function scheduleNextPhrase() {
    if (!isPlaying) return;
    const sutra = SUTRAS[currentSutraId];
    const phrase = sutra.phrases[activePhraseIdx];
    renderScrollContent();

    if (withWoodenFish) zenAudio.playWoodenFish(0.85);
    if (withVoice) speakPhrase(phrase.text);

    const baseMs = Math.max(2200, phrase.text.length * 290);
    const delay = Math.round(baseMs / playSpeed);

    playTimer = window.setTimeout(() => {
      if (!isPlaying) return;
      if (activePhraseIdx + 1 < sutra.phrases.length) {
        activePhraseIdx++;
        scheduleNextPhrase();
      } else {
        stopPlayback();
        completedBanner = true;
        zenAudio.playYinqing();
        store.recordSutraComplete(sutra.title);
        renderScrollContent();
        showToast(`《${sutra.shortName}》恭诵圆满，功德回向`);
      }
    }, delay);
  }

  playBtn.addEventListener('click', () => {
    zenAudio.unlock();
    if (isPlaying) {
      stopPlayback();
    } else {
      completedBanner = false;
      isPlaying = true;
      playBtn.textContent = '暂停跟诵';
      playBtn.classList.remove('is-primary');
      scheduleNextPhrase();
    }
  });

  prevBtn.addEventListener('click', () => {
    const sutra = SUTRAS[currentSutraId];
    activePhraseIdx = (activePhraseIdx - 1 + sutra.phrases.length) % sutra.phrases.length;
    completedBanner = false;
    renderScrollContent();
  });

  nextBtn.addEventListener('click', () => {
    const sutra = SUTRAS[currentSutraId];
    activePhraseIdx = (activePhraseIdx + 1) % sutra.phrases.length;
    completedBanner = false;
    renderScrollContent();
  });

  muyuSyncBtn.addEventListener('click', () => {
    withWoodenFish = !withWoodenFish;
    muyuSyncBtn.textContent = `木鱼伴奏：${withWoodenFish ? '开' : '关'}`;
    muyuSyncBtn.classList.toggle('is-active', withWoodenFish);
  });

  voiceBtn.addEventListener('click', () => {
    if (!('speechSynthesis' in window)) {
      showToast('当前浏览器暂不支持语音朗诵');
      return;
    }
    withVoice = !withVoice;
    voiceBtn.textContent = `语音朗诵：${withVoice ? '开' : '关'}`;
    voiceBtn.classList.toggle('is-active', withVoice);
    if (!withVoice) window.speechSynthesis.cancel();
  });

  speedBtn.addEventListener('click', () => {
    if (playSpeed === 1) {
      playSpeed = 0.75;
      speedBtn.textContent = '语速：缓';
    } else if (playSpeed === 0.75) {
      playSpeed = 1.35;
      speedBtn.textContent = '语速：快';
    } else {
      playSpeed = 1;
      speedBtn.textContent = '语速：常';
    }
  });

  // Sutra switching
  container.querySelectorAll('[data-sutra]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopPlayback();
      currentSutraId = btn.dataset.sutra;
      activePhraseIdx = 0;
      traceLineIdx = 0;
      traceMatchedChars = 0;
      completedBanner = false;
      container.querySelectorAll('[data-sutra]').forEach((b) =>
        b.classList.toggle('is-active', b.dataset.sutra === currentSutraId)
      );
      renderScrollContent();
    });
  });

  // Mode switching (Read vs Trace)
  container.querySelectorAll('[data-smode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopPlayback();
      mode = btn.dataset.smode;
      container.querySelectorAll('[data-smode]').forEach((b) =>
        b.classList.toggle('is-active', b.dataset.smode === mode)
      );
      playbackBar.hidden = mode !== 'read';
      layoutBtn.hidden = mode !== 'read';
      notesBtn.hidden = mode !== 'read';
      renderScrollContent();
    });
  });

  layoutBtn.addEventListener('click', () => {
    verticalLayout = !verticalLayout;
    layoutBtn.textContent = verticalLayout ? '横排' : '竖排';
    layoutBtn.classList.toggle('is-active', verticalLayout);
    renderScrollContent();
  });

  notesBtn.addEventListener('click', () => {
    showNotes = !showNotes;
    notesBtn.classList.toggle('is-active', showNotes);
    renderScrollContent();
  });

  fontBtn.addEventListener('click', () => {
    if (fontSize === 20) {
      fontSize = 24;
      fontBtn.textContent = '字号 大';
    } else if (fontSize === 24) {
      fontSize = 17;
      fontBtn.textContent = '字号 小';
    } else {
      fontSize = 20;
      fontBtn.textContent = '字号 中';
    }
    renderScrollContent();
  });

  // 108-Bead Mala Controls
  function turnBead() {
    zenAudio.unlock();
    zenAudio.playBeadClick();
    const res = store.advanceBead();
    renderMalaBeads(res.beadCount);
    if (res.completedRound) {
      zenAudio.playYinqing();
      showToast(`念珠圆满第 ${res.malaRounds} 串（108颗）`);
    }
  }

  malaAdvanceBtn.addEventListener('click', turnBead);
  malaResetBtn.addEventListener('click', () => {
    store.resetBeads();
    renderMalaBeads(0);
    showToast('本串念珠计数已归零');
  });

  function syncFromStore(s) {
    malaBeadNum.textContent = String(s.beadCount);
    malaRoundsNum.textContent = String(s.malaRounds);
  }

  store.subscribe(syncFromStore);
  syncFromStore(store.getState());
  renderMalaBeads(store.getState().beadCount);
  renderScrollContent();

  return {
    handleSpace() {
      turnBead();
    },
    onHide() {
      stopPlayback();
    },
  };
}
