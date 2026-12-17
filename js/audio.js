/**
 * Pure Web Audio API Procedural Sound Engine (清境法器与白噪音合成引擎)
 * Zero external audio assets needed — crisp, realistic temple acoustics on PC & H5.
 */

class ZenAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.reverb = null;
    this.reverbGain = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.ambientNodes = null;
    this.bowlRub = null;
    this.chimeTimer = null;
    this.channels = {
      rain: 0,
      stream: 0,
      wind: 0,
      drone: 0,
      chimes: 0,
    };
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.25;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.88;
      this.master.connect(compressor);
      compressor.connect(this.ctx.destination);

      // Procedural temple hall impulse response (3.2s warm decay)
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = this._createReverbIR(3.2, 2.6);
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.38;
      this.reverb.connect(this.reverbGain);
      this.reverbGain.connect(this.master);

      this.noiseBuffer = this._createPinkNoiseBuffer(4);
      this._initAmbientChannels();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  _createReverbIR(duration, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const ir = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.65;
      }
    }
    return ir;
  }

  _createPinkNoiseBuffer(seconds) {
    const rate = this.ctx.sampleRate;
    const len = rate * seconds;
    const buf = this.ctx.createBuffer(1, len, rate);
    const out = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    return buf;
  }

  haptic(ms = 12) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch {
      // Ignore unsupported devices
    }
  }

  _connectWetDry(node, wet = 0.45, dry = 0.8) {
    const dryG = this.ctx.createGain();
    dryG.gain.value = dry;
    const wetG = this.ctx.createGain();
    wetG.gain.value = wet;
    node.connect(dryG);
    node.connect(wetG);
    dryG.connect(this.master);
    wetG.connect(this.reverb);
  }

  // 1. 古刹梵钟 (Monumental Ancient Bronze Temple Bell with deep 73.4Hz sub-hum & wood-on-bronze impact bloom)
  playTempleBell(intensity = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(1.25, Math.max(0.45, intensity));

    // Heavy wooden ram thud transient
    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(140, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(46, now + 0.16);
    thumpGain.gain.setValueAtTime(0.42 * vol, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    thumpOsc.connect(thumpGain);
    this._connectWetDry(thumpGain, 0.22, 0.92);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.28);

    // Wood-on-bronze impact bloom (320Hz noise burst + 1340Hz metallic attack)
    const bloomSrc = ctx.createBufferSource();
    bloomSrc.buffer = this.noiseBuffer;
    const bloomBp = ctx.createBiquadFilter();
    bloomBp.type = 'bandpass';
    bloomBp.frequency.value = 320;
    bloomBp.Q.value = 2.4;
    const bloomGain = ctx.createGain();
    bloomGain.gain.setValueAtTime(0.42 * vol, now);
    bloomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    bloomSrc.connect(bloomBp);
    bloomBp.connect(bloomGain);
    this._connectWetDry(bloomGain, 0.35, 0.8);
    bloomSrc.start(now);
    bloomSrc.stop(now + 0.4);

    const clangOsc = ctx.createOscillator();
    const clangGain = ctx.createGain();
    clangOsc.type = 'sine';
    clangOsc.frequency.setValueAtTime(1340, now);
    clangGain.gain.setValueAtTime(0.08 * vol, now);
    clangGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    clangOsc.connect(clangGain);
    this._connectWetDry(clangGain, 0.42, 0.65);
    clangOsc.start(now);
    clangOsc.stop(now + 0.48);

    // Bronze bell inharmonic modal partials (paired slightly detuned for temple shimmer + deep 73.4Hz hum)
    const modes = [
      { freq: 73.4, detune: 0.7, amp: 0.26, dur: 9.8 },
      { freq: 110, detune: 0.7, amp: 0.34, dur: 8.8 },
      { freq: 220.4, detune: 1.2, amp: 0.24, dur: 7.0 },
      { freq: 263.8, detune: 1.5, amp: 0.15, dur: 5.6 },
      { freq: 331.2, detune: 1.8, amp: 0.13, dur: 4.8 },
      { freq: 441.5, detune: 2.1, amp: 0.1, dur: 4.0 },
      { freq: 588.6, detune: 2.4, amp: 0.06, dur: 3.1 },
      { freq: 882.0, detune: 0, amp: 0.035, dur: 1.8 },
    ];

    modes.forEach((m) => {
      const pair = m.detune > 0 ? [m.freq, m.freq + m.detune] : [m.freq];
      pair.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        const amp = (m.amp / pair.length) * vol;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(amp, now + 0.012 + idx * 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + m.dur);
        osc.connect(g);
        this._connectWetDry(g, 0.55, 0.76);
        osc.start(now);
        osc.stop(now + m.dur + 0.12);
      });
    });

    this.haptic(Math.round(28 * vol));
  }

  // Subtle wooden rope tension creak cue while pulling back striker
  playRopeCreak() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 520 + Math.random() * 140;
    bp.Q.value = 4.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.11);
  }

  // 2. 静心木鱼 (Hollow Camphor-Wood Fish)
  playWoodenFish(intensity = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(1.2, Math.max(0.45, intensity));
    const jitter = 0.985 + Math.random() * 0.03;

    // Primary hollow wooden cavity pitch drop
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(710 * jitter, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(530 * jitter, now + 0.085);
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.56 * vol, now + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    bodyOsc.connect(bodyGain);
    this._connectWetDry(bodyGain, 0.28, 0.92);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.22);

    // Secondary wooden overtone
    const overOsc = ctx.createOscillator();
    const overGain = ctx.createGain();
    overOsc.type = 'triangle';
    overOsc.frequency.setValueAtTime(1260 * jitter, now);
    overOsc.frequency.exponentialRampToValueAtTime(980 * jitter, now + 0.045);
    overGain.gain.setValueAtTime(0.22 * vol, now);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    overOsc.connect(overGain);
    this._connectWetDry(overGain, 0.2, 0.75);
    overOsc.start(now);
    overOsc.stop(now + 0.1);

    // Crisp wooden mallet click
    const click = ctx.createBufferSource();
    click.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2100 * jitter;
    bp.Q.value = 3.2;
    const clickG = ctx.createGain();
    clickG.gain.setValueAtTime(0.32 * vol, now);
    clickG.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
    click.connect(bp);
    bp.connect(clickG);
    clickG.connect(this.master);
    click.start(now);
    click.stop(now + 0.035);

    this.haptic(10);
  }

  // 3. 西藏颂钵 (Tibetan Singing Bowl strike & continuous rub)
  playSingingBowlStrike(intensity = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(1.2, Math.max(0.4, intensity));

    const freqs = [
      { f: 256, amp: 0.28, dur: 7.2 },
      { f: 257.6, amp: 0.24, dur: 7.2 },
      { f: 708, amp: 0.14, dur: 5.5 },
      { f: 1344, amp: 0.07, dur: 3.6 },
      { f: 2112, amp: 0.03, dur: 2.2 },
    ];
    freqs.forEach((m) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(m.f, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(m.amp * vol, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + m.dur);
      osc.connect(g);
      this._connectWetDry(g, 0.45, 0.78);
      osc.start(now);
      osc.stop(now + m.dur + 0.1);
    });

    this.haptic(15);
  }

  startBowlRub() {
    const ctx = this.ensureContext();
    if (!ctx || this.bowlRub) return;
    const now = ctx.currentTime;

    const masterG = ctx.createGain();
    masterG.gain.setValueAtTime(0.0001, now);
    masterG.gain.linearRampToValueAtTime(0.24, now + 0.8);
    this._connectWetDry(masterG, 0.55, 0.7);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.value = 256;
    osc2.type = 'sine';
    osc2.frequency.value = 708;

    lfo.frequency.value = 2.4;
    lfoG.gain.value = 0.06;
    lfo.connect(lfoG);
    lfoG.connect(masterG.gain);

    const g2 = ctx.createGain();
    g2.gain.value = 0.45;
    osc1.connect(masterG);
    osc2.connect(g2);
    g2.connect(masterG);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);

    this.bowlRub = { osc1, osc2, lfo, masterG };
  }

  stopBowlRub() {
    if (!this.bowlRub || !this.ctx) return;
    const now = this.ctx.currentTime;
    const { osc1, osc2, lfo, masterG } = this.bowlRub;
    this.bowlRub = null;
    try {
      masterG.gain.cancelScheduledValues(now);
      masterG.gain.setValueAtTime(Math.max(0.001, masterG.gain.value), now);
      masterG.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
      osc1.stop(now + 1.5);
      osc2.stop(now + 1.5);
      lfo.stop(now + 1.5);
    } catch {
      // Ignore already stopped
    }
  }

  // 4. 引磬 (Meditation opening/closing small chime)
  playYinqing() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1568, 1571.5, 3136, 4690].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      const amp = i < 2 ? 0.16 : 0.05;
      const dur = i < 2 ? 3.8 : 2.1;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      this._connectWetDry(g, 0.5, 0.75);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    });
  }

  // 5. 檀木念珠 (Sandalwood Bead Click)
  playBeadClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.032);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
    osc.connect(g);
    this._connectWetDry(g, 0.15, 0.9);
    osc.start(now);
    osc.stop(now + 0.05);
    this.haptic(8);
  }

  // 6. 摇竹签 (Bamboo Fortune Tube Rattle)
  playBambooRattle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const taps = 9;
    for (let i = 0; i < taps; i++) {
      const t = ctx.currentTime + i * 0.068 + Math.random() * 0.022;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400 + Math.random() * 900;
      bp.Q.value = 5.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22 + Math.random() * 0.14, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.038);
      src.connect(bp);
      bp.connect(g);
      this._connectWetDry(g, 0.2, 0.85);
      src.start(t);
      src.stop(t + 0.045);
    }
    this.haptic([12, 35, 12, 35, 18]);
  }

  // 7. 莲池水滴 (Water Drop on Lantern Launch)
  playWaterDrop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.11);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(g);
    this._connectWetDry(g, 0.55, 0.7);
    osc.start(now);
    osc.stop(now + 0.28);
    this.haptic(10);
  }

  // 8. 墨韵落笔 (Soft Brush Ink Sound)
  playBrushStroke() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.08);
  }

  // =========================================================================
  // Continuous 5-Channel Procedural Ambient Soundscape Mixer
  // =========================================================================

  _initAmbientChannels() {
    const ctx = this.ctx;

    const makeLoopNoise = (filterType, freq, Q, lfoFreq = 0, lfoDepth = 0) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = Q;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start();

      if (lfoFreq > 0) {
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = lfoFreq;
        lfoG.gain.value = lfoDepth;
        lfo.connect(lfoG);
        lfoG.connect(filter.frequency);
        lfo.start();
      }

      return gain;
    };

    const rainGain = makeLoopNoise('bandpass', 1500, 0.55);
    const streamGain = makeLoopNoise('bandpass', 920, 1.1, 0.22, 340);
    const windGain = makeLoopNoise('lowpass', 360, 0.8, 0.14, 180);

    // Warm 108Hz deep temple drone
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    const d1 = ctx.createOscillator();
    const d2 = ctx.createOscillator();
    d1.type = 'sine';
    d1.frequency.value = 108;
    d2.type = 'sine';
    d2.frequency.value = 162; // fifth
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    d1.connect(droneGain);
    d2.connect(g2);
    g2.connect(droneGain);
    droneGain.connect(this.reverb);
    droneGain.connect(this.master);
    d1.start();
    d2.start();

    this.ambientNodes = {
      rain: rainGain,
      stream: streamGain,
      wind: windGain,
      drone: droneGain,
    };

    // Occasional distant wind-chime pentatonic tones
    this.chimeTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const lvl = this.channels.chimes;
      if (lvl <= 0.02) return;
      if (Math.random() < 0.42) {
        this._triggerSoftChime(lvl);
      }
    }, 2800);
  }

  _triggerSoftChime(level) {
    if (!this.ctx) return;
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const freq = notes[Math.floor(Math.random() * notes.length)];
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.065 * level, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
    osc.connect(g);
    this._connectWetDry(g, 0.72, 0.45);
    osc.start(now);
    osc.stop(now + 3.5);
  }

  setChannel(name, val) {
    const clamped = Math.min(1, Math.max(0, Number(val) || 0));
    this.channels[name] = clamped;
    if (clamped > 0 && !this.ctx) {
      this.ensureContext();
    }
    if (this.ambientNodes && this.ambientNodes[name] && this.ctx) {
      const scale = name === 'drone' ? 0.14 : name === 'wind' ? 0.55 : 0.48;
      this.ambientNodes[name].gain.setTargetAtTime(clamped * scale, this.ctx.currentTime, 0.12);
    }
  }

  applyPreset(preset) {
    this.ensureContext();
    const presets = {
      rain: { rain: 0.58, stream: 0.18, wind: 0.22, drone: 0.15, chimes: 0.25 },
      temple: { rain: 0.0, stream: 0.28, wind: 0.32, drone: 0.42, chimes: 0.55 },
      pine: { rain: 0.15, stream: 0.46, wind: 0.58, drone: 0.0, chimes: 0.3 },
      silent: { rain: 0, stream: 0, wind: 0, drone: 0, chimes: 0 },
    };
    const p = presets[preset] || presets.silent;
    Object.entries(p).forEach(([k, v]) => this.setChannel(k, v));
    return { ...this.channels };
  }

  applyChannelMap(map = {}) {
    this.ensureContext();
    ['rain', 'stream', 'wind', 'drone', 'chimes'].forEach((k) => {
      this.setChannel(k, map[k] ?? 0);
    });
    return { ...this.channels };
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.88, this.ctx.currentTime, 0.08);
    }
  }

  isAnyPlaying() {
    if (this.muted) return false;
    return Object.values(this.channels).some((v) => v > 0.01);
  }

  // Pentatonic chime progression (宫商角徵羽) for Zen games
  playPentatonicNote(stepIdx = 0, velocity = 0.85) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const safeIdx = ((Math.round(stepIdx) % scale.length) + scale.length) % scale.length;
    const freq = scale[safeIdx];
    const vol = Math.min(1.1, Math.max(0.25, velocity));
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const overGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);
    overGain.gain.setValueAtTime(0.14 * vol, now);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16 * vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    this._connectWetDry(gain, 0.52, 0.68);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.75);
    overtone.stop(now + 0.2);
  }

  // Ethereal lotus/perfect crystal harmonic bloom
  playPerfectBloom() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [783.99, 1046.5, 1318.51];
    freqs.forEach((f, idx) => {
      const start = now + idx * 0.025;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.065, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      osc.connect(g);
      this._connectWetDry(g, 0.7, 0.35);
      osc.start(start);
      osc.stop(start + 0.95);
    });
  }

  // Gentle muted wooden clack on miss / calm lantern tap
  playMissSoft() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.11);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(g);
    this._connectWetDry(g, 0.14, 0.75);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  // Throttled granular gravel/sand raking whisper for Zen garden
  playSandRake() {
    const perfNow = performance.now();
    if (this._lastRakeAt && perfNow - this._lastRakeAt < 78) return;
    this._lastRakeAt = perfNow;

    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2100 + Math.random() * 650, now);
    bp.Q.value = 1.35;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    src.connect(bp);
    bp.connect(g);
    this._connectWetDry(g, 0.18, 0.65);

    const offset = Math.random() * 2.5;
    src.start(now, offset, 0.12);
  }

  // Subtle surface-aware footstep for temple exploration (throttled >= 180ms)
  playFootstep(surface = 'wood') {
    const perfNow = performance.now();
    if (this._lastStepAt && perfNow - this._lastStepAt < 180) return;
    this._lastStepAt = perfNow;

    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    const nGain = ctx.createGain();

    if (surface === 'snow') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2600 * pitchJitter, now);
      filter.Q.value = 0.9;
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.055, now + 0.015);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    } else if (surface === 'stone') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1350 * pitchJitter, now);
      filter.Q.value = 1.6;
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.06, now + 0.008);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    } else {
      // 'wood' temple floorboard tap + warm subtle body thud
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420 * pitchJitter, now);
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.075, now + 0.008);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

      const thud = ctx.createOscillator();
      const tGain = ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(115 * pitchJitter, now);
      thud.frequency.exponentialRampToValueAtTime(65, now + 0.08);
      tGain.gain.setValueAtTime(0.055, now);
      tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      thud.connect(tGain);
      this._connectWetDry(tGain, 0.22, 0.72);
      thud.start(now);
      thud.stop(now + 0.1);
    }

    src.connect(filter);
    filter.connect(nGain);
    this._connectWetDry(nGain, 0.24, 0.7);
    src.start(now, Math.random() * 2.5, 0.11);
  }

  // Whisper-soft cloth rustle when sitting down, standing up, or bowing
  playClothRustle() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(950, now);
    bp.Q.value = 1.1;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    src.connect(bp);
    bp.connect(g);
    this._connectWetDry(g, 0.2, 0.75);
    src.start(now, Math.random() * 2.0, 0.26);
  }

  // Subtle temple doorway resonance + distant pentatonic chime
  playDoorTransition() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.28);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(g);
    this._connectWetDry(g, 0.45, 0.55);
    osc.start(now);
    osc.stop(now + 0.34);

    const chime = ctx.createOscillator();
    const cg = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(783.99, now + 0.08);
    cg.gain.setValueAtTime(0.0001, now + 0.08);
    cg.gain.linearRampToValueAtTime(0.045, now + 0.11);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    chime.connect(cg);
    this._connectWetDry(cg, 0.72, 0.35);
    chime.start(now + 0.08);
    chime.stop(now + 1.2);
  }
}

export const zenAudio = new ZenAudioEngine();
