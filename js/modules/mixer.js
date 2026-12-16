/**
 * Floating Ambient Soundscape Mixer Popover (清音白噪音混音台)
 */

import { zenAudio } from '../audio.js';

const CHANNELS = [
  { id: 'rain', label: '夜雨滴檐' },
  { id: 'stream', label: '山涧清泉' },
  { id: 'wind', label: '松林微风' },
  { id: 'drone', label: '古刹梵音' },
  { id: 'chimes', label: '风铃轻响' },
];

export function initMixerPopover(popoverEl, toggleBtn, statusDot) {
  popoverEl.innerHTML = `
    <div class="mixer-head">
      <h3>禅院清音</h3>
      <button type="button" class="pill-btn" id="mixer-mute-btn">全部静音</button>
    </div>

    <div class="mixer-presets">
      <button type="button" class="pill-btn" data-mpreset="rain">雨打禅房</button>
      <button type="button" class="pill-btn" data-mpreset="temple">深山古刹</button>
      <button type="button" class="pill-btn" data-mpreset="pine">静夜听松</button>
    </div>

    <div class="mixer-channels">
      ${CHANNELS.map(
        (c) => `
        <div class="mixer-row">
          <label for="mix-${c.id}">${c.label}</label>
          <input type="range" class="zen-range" id="mix-${c.id}" data-channel="${c.id}" min="0" max="100" value="0" />
          <span class="mixer-val" id="mix-val-${c.id}">0%</span>
        </div>
      `
      ).join('')}
    </div>
  `;

  const muteBtn = popoverEl.querySelector('#mixer-mute-btn');

  function refreshUI() {
    CHANNELS.forEach((c) => {
      const val = Math.round((zenAudio.channels[c.id] || 0) * 100);
      const input = popoverEl.querySelector(`#mix-${c.id}`);
      const label = popoverEl.querySelector(`#mix-val-${c.id}`);
      input.value = String(val);
      label.textContent = `${val}%`;
    });
    const playing = zenAudio.isAnyPlaying();
    statusDot.classList.toggle('is-playing', playing);
    toggleBtn.classList.toggle('is-active', playing);
    muteBtn.textContent = zenAudio.muted ? '恢复声音' : '全部静音';
    muteBtn.classList.toggle('is-active', zenAudio.muted);
  }

  popoverEl.querySelectorAll('[data-channel]').forEach((slider) => {
    slider.addEventListener('input', (e) => {
      zenAudio.unlock();
      if (zenAudio.muted) zenAudio.setMuted(false);
      const val = Number(e.target.value) / 100;
      zenAudio.setChannel(e.target.dataset.channel, val);
      refreshUI();
    });
  });

  popoverEl.querySelectorAll('[data-mpreset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      zenAudio.unlock();
      zenAudio.setMuted(false);
      zenAudio.applyPreset(btn.dataset.mpreset);
      refreshUI();
    });
  });

  muteBtn.addEventListener('click', () => {
    zenAudio.unlock();
    zenAudio.setMuted(!zenAudio.muted);
    refreshUI();
  });

  function setOpen(open) {
    popoverEl.hidden = !open;
    toggleBtn.setAttribute('aria-expanded', String(open));
  }

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(popoverEl.hidden);
  });

  document.addEventListener('click', (e) => {
    if (!popoverEl.hidden && !popoverEl.contains(e.target) && !toggleBtn.contains(e.target)) {
      setOpen(false);
    }
  });

  refreshUI();

  return {
    toggleMute() {
      zenAudio.setMuted(!zenAudio.muted);
      refreshUI();
      return zenAudio.muted;
    },
    close() {
      setOpen(false);
    },
    syncUI() {
      refreshUI();
    },
  };
}
