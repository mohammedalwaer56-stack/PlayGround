/* ==========================================================================
   Flappy Bird — A Golden Hour Flight
   A dependency-free canvas game: hand-drawn scenery, emerald pipes, a chubby
   golden bird and a sunset that slowly rolls into night and morning.
   ========================================================================== */
(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------------------ */

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const smoothstep = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  function hash(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function rgb(c, a) {
    const r = Math.round(clamp(c[0], 0, 255));
    const g = Math.round(clamp(c[1], 0, 255));
    const b = Math.round(clamp(c[2], 0, 255));
    if (a === undefined || a >= 1) return `rgb(${r},${g},${b})`;
    return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
  }

  const WHITE = [255, 255, 255];

  /* ------------------------------------------------------------------------
     Colour worlds
     Every ten points nudges the sky into a new chapter:
     0+ Golden Hour  →  10+ Starlit Night  →  20+ Morning Flight  →  repeat.
     ------------------------------------------------------------------------ */

  const COLOR_KEYS = [
    'sky0', 'sky1', 'sky2', 'sky3', 'sunCore', 'sunGlow', 'far', 'mid', 'near',
    'cloud', 'cloudShade', 'grassLight', 'grassDark', 'sandLight', 'sandDark', 'stripe', 'pebble'
  ];
  const NUMBER_KEYS = ['night', 'sunXR', 'sunYR', 'sunR', 'cloudAlpha'];

  const PALETTE_DEFS = [
    {
      name: 'GOLDEN HOUR',
      night: 0.07,
      sky0: '#2b2358', sky1: '#6a3c86', sky2: '#cd5e7c', sky3: '#ffcb7e',
      sunCore: '#fff0b5', sunGlow: '#ff9a55', sunXR: 0.70, sunYR: 0.72, sunR: 58,
      far: '#846298', mid: '#5d437d', near: '#362958',
      cloud: '#ffd4ba', cloudShade: '#e79b9c', cloudAlpha: 0.72,
      grassLight: '#86c064', grassDark: '#47865f',
      sandLight: '#f2c68a', sandDark: '#d9a069', stripe: '#e3ae77', pebble: '#c68e5c'
    },
    {
      name: 'STARLIT NIGHT',
      night: 1,
      sky0: '#060f24', sky1: '#11234b', sky2: '#293f73', sky3: '#6a6d9e',
      sunCore: '#faf4dc', sunGlow: '#8fb4ea', sunXR: 0.80, sunYR: 0.30, sunR: 40,
      far: '#2c3d69', mid: '#1c2b53', near: '#0d1a3a',
      cloud: '#b4c4e8', cloudShade: '#6e80b0', cloudAlpha: 0.34,
      grassLight: '#4f9270', grassDark: '#2c6556',
      sandLight: '#d2b690', sandDark: '#aa8b6e', stripe: '#bd9d7a', pebble: '#92765f'
    },
    {
      name: 'MORNING FLIGHT',
      night: 0,
      sky0: '#1a6da8', sky1: '#46a6d5', sky2: '#9ed9e4', sky3: '#ffe2ab',
      sunCore: '#fff8d6', sunGlow: '#ffd36e', sunXR: 0.78, sunYR: 0.34, sunR: 46,
      far: '#8abccc', mid: '#4f95a3', near: '#246a76',
      cloud: '#fff6e2', cloudShade: '#f4d6b8', cloudAlpha: 0.84,
      grassLight: '#8fd45d', grassDark: '#4ba35b',
      sandLight: '#f8e0a8', sandDark: '#e5bb78', stripe: '#edc988', pebble: '#d6a96a'
    }
  ];

  const CHAPTER_NAMES = ['GOLDEN HOUR', 'STARLIT NIGHT', 'MORNING FLIGHT'];

  const PALETTES = PALETTE_DEFS.map((def) => {
    const out = {};
    for (const key of COLOR_KEYS) out[key] = hexToRgb(def[key]);
    for (const key of NUMBER_KEYS) out[key] = def[key];
    out.name = def.name;
    return out;
  });

  function paletteForScore(value) {
    const f = Math.max(0, value) / 10;
    const idx = Math.floor(f + 1e-9) % 3;
    const local = f - Math.floor(f + 1e-9);
    // Hold each chapter's colours, then blend across the last two points.
    const t = smoothstep(clamp((local - 0.78) / 0.22, 0, 1));
    const a = PALETTES[idx];
    const b = PALETTES[(idx + 1) % 3];
    const out = {};
    for (const key of COLOR_KEYS) out[key] = mix(a[key], b[key], t);
    for (const key of NUMBER_KEYS) out[key] = lerp(a[key], b[key], t);
    out.name = t < 0.5 ? a.name : b.name;
    return out;
  }

  /* ------------------------------------------------------------------------
     DOM references
     ------------------------------------------------------------------------ */

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const dom = {
    body: document.body,
    bestTop: document.getElementById('bestTop'),
    soundBtn: document.getElementById('soundBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    charPicker: document.getElementById('charPicker'),
    charChips: Array.from(document.querySelectorAll('.char-chip')),
    charAvatars: Array.from(document.querySelectorAll('.char-avatar')),
    hud: document.getElementById('hud'),
    score: document.getElementById('score'),
    chapterLabel: document.getElementById('chapterLabel'),
    toast: document.getElementById('toast'),
    startScreen: document.getElementById('startScreen'),
    playBtn: document.getElementById('playBtn'),
    gameOver: document.getElementById('gameOver'),
    newBest: document.getElementById('newBest'),
    finalScore: document.getElementById('finalScore'),
    finalBest: document.getElementById('finalBest'),
    medalRow: document.getElementById('medalRow'),
    medalIcon: document.getElementById('medalIcon'),
    medalTitle: document.getElementById('medalTitle'),
    medalText: document.getElementById('medalText'),
    retryBtn: document.getElementById('retryBtn'),
    homeBtn: document.getElementById('homeBtn'),
    pauseOverlay: document.getElementById('pauseOverlay'),
    resumeBtn: document.getElementById('resumeBtn'),
    restartFromPause: document.getElementById('restartFromPause'),
    homeFromPause: document.getElementById('homeFromPause'),
    liveStatus: document.getElementById('liveStatus')
  };

  const BEST_KEY = 'flappyBird.best';
  const MUTED_KEY = 'flappyBird.muted';
  const CHARACTER_KEY = 'flappyBird.character';

  const CHARACTERS = [
    {
      id: 'sunny',
      name: 'Sunny',
      kind: 'Golden finch',
      ink: '#3b2418',
      body: ['#fff08c', '#ffd24a', '#ff9a2c'],
      belly: 'rgba(255,244,207,0.92)',
      cheek: 'rgba(255,96,70,0.36)',
      facePatch: false,
      wing: ['#ffe975', '#ffc43d', '#ff9a2a'],
      wingLine: 'rgba(150,72,12,0.5)',
      wingBars: null,
      tail: ['#ffb23d', '#ff9a2e'],
      crest: ['#ffe069', '#ffb02e'],
      crestStyle: 'fluff',
      eyeWhite: '#fffdf4',
      beakLower: '#d83b2b',
      beakUpper: ['#ff8646', '#f5532c'],
      beakHighlight: 'rgba(255,236,194,0.62)',
      scarf: ['#ff5a42', '#e43f31'],
      scarfInk: '#47211b',
      scarfKnot: '#ff5a42',
      scarfKnotHi: 'rgba(255,180,140,0.55)',
      feathers: ['#ffd447', '#ffab2e', '#ff7433', '#fff1c8'],
      spark: ['#ffe27a', '#fff6dc', '#ffb23e'],
      pitch: 1
    },
    {
      id: 'breezy',
      name: 'Breezy',
      kind: 'Blue jay',
      ink: '#172343',
      body: ['#e4f7ff', '#74c0f5', '#2b6fd2'],
      belly: 'rgba(240,251,255,0.95)',
      cheek: 'rgba(255,116,116,0.26)',
      facePatch: true,
      wing: ['#c9efff', '#62b4f4', '#2c71d1'],
      wingLine: 'rgba(16,50,116,0.42)',
      wingBars: 'rgba(247,253,255,0.86)',
      tail: ['#63b9f6', '#2d70d4'],
      crest: ['#8dd8ff', '#2f74d8'],
      crestStyle: 'spiky',
      eyeWhite: '#fffef8',
      beakLower: '#b8681f',
      beakUpper: ['#ffe38c', '#ffa92e'],
      beakHighlight: 'rgba(255,251,223,0.72)',
      scarf: ['#ffd34d', '#f2a01e'],
      scarfInk: '#5b3810',
      scarfKnot: '#ffd34d',
      scarfKnotHi: 'rgba(255,247,196,0.65)',
      feathers: ['#aee4ff', '#5db3f2', '#2c70d0', '#f4fbff'],
      spark: ['#bfe8ff', '#f6fcff', '#64b6f4'],
      pitch: 1.12
    }
  ];

  function readNumber(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const n = parseInt(raw, 10);
      return Number.isFinite(n) ? n : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (err) { /* private mode etc. */ }
  }

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FIXED_STEP = 1 / 120;

  let best = clamp(readNumber(BEST_KEY, 0), 0, 999999);
  let muted = readNumber(MUTED_KEY, 0) === 1;
  let selectedCharacter = clamp(readNumber(CHARACTER_KEY, 0), 0, CHARACTERS.length - 1);

  /* ------------------------------------------------------------------------
     Gameplay constants (all in "design units", multiplied by u at use)
     ------------------------------------------------------------------------ */

  const BASE = {
    gravity: 1720,
    flap: -450,
    maxFall: 800,
    idleSpeed: 24,
    pipeW: 84,
    capOver: 7,
    capH: 30,
    colR: 12.5,
    startSpeed: 164,
    maxSpeed: 210,
    startSpacing: 332,
    minSpacing: 282,
    startGap: 176,
    minGap: 144,
    topPad: 104,
    bottomPad: 92
  };

  const PIPE_COLORS = {
    outline: '#0b3b30',
    dark: '#0f4b3c',
    mid: '#218154',
    light: '#54c07e',
    highlight: '#8ee3a0',
    gold: '#f6bd4b',
    goldHi: '#ffe08a',
    goldDark: '#c8862d',
    goldOutline: '#6d4314',
    leaf: '#78d477',
    leafLight: '#b4ef98',
    leafDark: '#1e6a4a'
  };

  /* ------------------------------------------------------------------------
     World + state
     ------------------------------------------------------------------------ */

  let W = 0;
  let H = 0;
  let dpr = 1;
  let u = 1;
  let groundH = 88;
  let groundY = 632;
  let birdX = 110;

  let state = 'ready'; // ready | playing | dying | gameover | paused
  let score = 0;
  let bestAtStart = best;
  let isNewBest = false;
  let dieTimer = 0;
  let dieCause = '';
  let bgTime = 0;
  let worldScroll = 0;
  let shake = 0;
  let hitFlash = 0;
  let toastTimer = 0;
  let paletteScore = -1;
  let paletteCache = null;
  let pipes = [];
  let particles = [];

  const bird = {
    y: 0,
    vy: 0,
    rot: -0.07,
    wingKick: 0,
    grounded: false
  };

  const pw = () => BASE.pipeW * u;
  const capOver = () => BASE.capOver * u;
  const capH = () => BASE.capH * u;
  const colR = () => BASE.colR * u;

  function currentCharacter() {
    return CHARACTERS[selectedCharacter] || CHARACTERS[0];
  }

  function currentPalette() {
    if (paletteScore !== score || !paletteCache) {
      paletteCache = paletteForScore(score);
      paletteScore = score;
    }
    return paletteCache;
  }

  function syncBodyState() {
    dom.body.dataset.state = state;
  }

  function syncCharacterUI() {
    const ch = currentCharacter();
    dom.body.dataset.character = ch.id;
    for (const btn of dom.charChips) {
      const active = btn.dataset.char === ch.id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  function selectCharacter(index, opts = {}) {
    if (state === 'playing' || state === 'dying' || state === 'paused') return;
    const count = CHARACTERS.length;
    const next = ((index % count) + count) % count;
    if (next === selectedCharacter) return;
    selectedCharacter = next;
    const ch = currentCharacter();
    writeStore(CHARACTER_KEY, selectedCharacter);
    syncCharacterUI();
    bird.wingKick = Math.max(bird.wingKick, 0.55);
    if (opts.sound !== false) {
      Sound.ensure();
      Sound.switchBird();
    }
    dom.liveStatus.textContent = 'Flyer changed to ' + ch.name + ', the ' + ch.kind.toLowerCase() + '.';
  }

  function setBest(value) {
    best = value;
    dom.bestTop.textContent = String(best);
    writeStore(BEST_KEY, best);
  }

  function syncBestUI() {
    dom.bestTop.textContent = String(best);
    dom.finalBest.textContent = String(best);
  }

  /* ------------------------------------------------------------------------
     Sound: tiny synthesised sound effects, no audio files required
     ------------------------------------------------------------------------ */

  const Sound = {
    ctx: null,
    master: null,
    noiseBuf: null,
    muted: false,
    level: 0.8,

    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = this.muted ? 0 : this.level;
          this.master.connect(this.ctx.destination);
          const len = Math.floor(this.ctx.sampleRate * 0.8);
          this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
          const data = this.noiseBuf.getChannelData(0);
          for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        } catch (err) {
          this.ctx = null;
          this.master = null;
          return;
        }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },

    setMuted(m) {
      this.muted = m;
      if (this.ctx && this.master) {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setTargetAtTime(m ? 0 : this.level, t, 0.02);
      }
    },

    tone(freq, dur, opts = {}) {
      if (!this.ctx) return;
      const { type = 'sine', vol = 0.12, delay = 0, slide = null, attack = 0.008 } = opts;
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(attack, dur * 0.5));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    },

    noise(dur, opts = {}) {
      if (!this.ctx || !this.noiseBuf) return;
      const { vol = 0.1, delay = 0, type = 'bandpass', freq = 1000, q = 0.8, slide = null } = opts;
      const t0 = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(freq, t0);
      filter.Q.value = q;
      if (slide) filter.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.04);
    },

    flap(pitch = 1) {
      this.noise(0.085, { vol: 0.07, type: 'bandpass', freq: 1150 * pitch, q: 0.7 });
      this.tone(350 * pitch, 0.11, { type: 'triangle', vol: 0.1, slide: 640 * pitch });
      this.tone(700 * pitch, 0.07, { type: 'sine', vol: 0.035, slide: 980 * pitch });
    },

    score(n) {
      const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
      const f = notes[Math.min(Math.max(n - 1, 0), notes.length - 1)];
      this.tone(f, 0.12, { type: 'triangle', vol: 0.13 });
      this.tone(f * 2, 0.24, { type: 'sine', vol: 0.075, delay: 0.055 });
    },

    chapter() {
      [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
        this.tone(f, 0.26, { type: 'sine', vol: 0.085, delay: 0.25 + i * 0.075 });
        this.tone(f * 2, 0.3, { type: 'triangle', vol: 0.022, delay: 0.25 + i * 0.075 });
      });
    },

    hit() {
      this.noise(0.16, { vol: 0.19, type: 'lowpass', freq: 950, slide: 280 });
      this.tone(170, 0.22, { type: 'sine', vol: 0.22, slide: 55 });
      this.tone(92, 0.2, { type: 'triangle', vol: 0.1, delay: 0.02 });
    },

    thud() {
      this.tone(96, 0.17, { type: 'sine', vol: 0.16, slide: 46 });
      this.noise(0.09, { vol: 0.07, type: 'lowpass', freq: 520 });
    },

    die() {
      this.tone(330, 0.55, { type: 'triangle', vol: 0.09, slide: 72, delay: 0.1 });
    },

    start() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.tone(f, 0.16, { type: 'triangle', vol: 0.09, delay: i * 0.065 });
      });
    },

    newBest() {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
        this.tone(f, 0.24, { type: 'triangle', vol: 0.09, delay: 0.2 + i * 0.09 });
      });
    },

    click() {
      this.tone(660, 0.06, { type: 'sine', vol: 0.065 });
      this.tone(880, 0.07, { type: 'sine', vol: 0.045, delay: 0.03 });
    },

    switchBird() {
      this.tone(620, 0.09, { type: 'triangle', vol: 0.075, slide: 920 });
      this.tone(1040, 0.13, { type: 'sine', vol: 0.06, delay: 0.065, slide: 1320 });
    }
  };

  Sound.muted = muted;

  /* ------------------------------------------------------------------------
     World sizing
     ------------------------------------------------------------------------ */

  function birdBaseY() {
    return groundY * 0.47;
  }

  function resetBird() {
    bird.y = birdBaseY();
    bird.vy = 0;
    bird.rot = -0.07;
    bird.wingKick = 0;
    bird.grounded = false;
  }

  function handleResize() {
    const prev = { W, H, u, groundY, birdX };
    W = Math.max(280, window.innerWidth);
    H = Math.max(280, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    u = Math.max(0.5, Math.min(W / 414, H / 720));
    groundH = 88 * u;
    groundY = H - groundH;
    birdX = clamp(W * 0.27, 92 * u, 340 * u);
    document.documentElement.style.setProperty('--ground-h', groundH.toFixed(1) + 'px');

    if (prev.W > 0) {
      const ratioU = u / prev.u;
      const yRatio = groundY / prev.groundY;
      bird.y = clamp(bird.y * yRatio, colR(), groundY - colR());
      bird.vy *= ratioU;
      for (const p of pipes) {
        p.x = birdX + (p.x - prev.birdX) * ratioU;
        p.gapTop *= yRatio;
        p.gapBottom *= yRatio;
        p.gapH *= yRatio;
      }
      particles = [];
    }

    if (state === 'ready' || state === 'gameover') resetBird();
  }

  /* ------------------------------------------------------------------------
     Deterministic scenery seeds
     ------------------------------------------------------------------------ */

  const STARS = Array.from({ length: 88 }, (_, i) => ({
    x: hash(i * 1.13 + 0.2),
    y: hash(i * 2.71 + 1.7) * 0.72,
    r: 0.6 + hash(i * 4.17 + 3.1) * 1.5,
    p: hash(i * 6.3 + 0.9) * TAU,
    tw: 0.55 + hash(i * 8.7 + 1.2) * 1.9,
    big: hash(i * 3.9 + 5.4) > 0.88
  }));

  const CLOUDS = [
    { x: 0.06, y: 0.15, s: 1.06, sp: 0.8, ph: 0.3 },
    { x: 0.37, y: 0.3, s: 0.62, sp: 1.05, ph: 1.4 },
    { x: 0.62, y: 0.12, s: 0.86, sp: 0.7, ph: 2.5 },
    { x: 0.83, y: 0.4, s: 0.52, sp: 1.15, ph: 3.3 },
    { x: 0.24, y: 0.48, s: 0.42, sp: 1.3, ph: 4.6 },
    { x: 0.93, y: 0.58, s: 0.34, sp: 0.95, ph: 5.2 },
    { x: 0.52, y: 0.56, s: 0.38, sp: 1.2, ph: 0.9 }
  ];

  const MOTES = Array.from({ length: 20 }, (_, i) => ({
    x: hash(i * 1.37 + 0.4),
    y: hash(i * 3.91 + 2.1),
    s: hash(i * 5.23 + 0.9),
    p: hash(i * 7.17 + 3.5) * TAU,
    sp: 0.5 + hash(i * 9.1 + 1.3) * 0.9
  }));

  /* ------------------------------------------------------------------------
     Particles
     ------------------------------------------------------------------------ */

  function addParticle(p) {
    if (particles.length > 260) particles.splice(0, particles.length - 260 + 1);
    particles.push(p);
  }

  function emitFlap() {
    const bx = birdX - 17 * u;
    const by = bird.y + 6 * u;
    for (let i = 0; i < 4; i++) {
      addParticle({
        type: 'puff', layer: 'back',
        x: bx + rand(-6, 6) * u, y: by + rand(-8, 8) * u,
        vx: rand(-125, -35) * u, vy: rand(4, 50) * u,
        life: rand(0.34, 0.54), maxLife: 0.54,
        size: rand(4, 8) * u, grow: rand(10, 16) * u,
        color: '#fff1cf', alpha: rand(0.34, 0.6), drag: 2.4
      });
    }
    if (Math.random() < 0.78) {
      const ch = currentCharacter();
      const col = Math.random() < 0.5 ? ch.feathers[0] : ch.feathers[1];
      addParticle({
        type: 'feather', layer: 'back',
        x: birdX - 13 * u, y: bird.y + rand(-4, 8) * u,
        vx: rand(-135, -62) * u, vy: rand(-14, 32) * u,
        life: rand(0.5, 0.8), maxLife: 0.8,
        size: rand(3.4, 5.2) * u, color: col,
        rot: rand(-0.5, 0.5), vr: rand(-4, 4),
        gravity: 150 * u, drag: 0.8
      });
    }
  }

  function emitScoreBurst(pipe) {
    const ch = currentCharacter();
    const colors = ch.spark;
    addParticle({
      type: 'ring', layer: 'front',
      x: birdX, y: bird.y, vx: 0, vy: 0,
      life: 0.42, maxLife: 0.42,
      size: 14 * u, grow: 125 * u, color: colors[0], width: 3.4 * u
    });
    for (let i = 0; i < 11; i++) {
      const a = rand(0, TAU);
      const sp = rand(75, 195) * u;
      addParticle({
        type: 'spark', layer: 'front',
        x: birdX + rand(-5, 5) * u, y: bird.y + rand(-5, 5) * u,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 25 * u,
        life: rand(0.42, 0.74), maxLife: 0.74,
        size: rand(4, 7) * u, color: colors[i % colors.length],
        rot: rand(0, TAU), vr: rand(-3, 3), gravity: 190 * u, drag: 1.7
      });
    }
    const gx = pipe.x + pw() * 0.5;
    const gy = (pipe.gapTop + pipe.gapBottom) * 0.5;
    for (let i = 0; i < 6; i++) {
      addParticle({
        type: 'spark', layer: 'back',
        x: gx + rand(-8, 8) * u, y: gy + rand(-22, 22) * u,
        vx: rand(-32, 32) * u, vy: rand(-45, 15) * u,
        life: rand(0.5, 0.8), maxLife: 0.8,
        size: rand(3, 5.6) * u, color: colors[i % colors.length],
        rot: rand(0, TAU), vr: rand(-2, 2), drag: 1.2
      });
    }
    addParticle({
      type: 'text', layer: 'front', text: '+1',
      x: birdX + 25 * u, y: bird.y - 24 * u,
      vx: 30 * u, vy: -64 * u, drag: 1.1,
      life: 0.86, maxLife: 0.86, size: Math.max(24, 35 * u)
    });
  }

  function emitHitBurst() {
    const ch = currentCharacter();
    const featherCols = ch.feathers;
    for (let i = 0; i < 17; i++) {
      const a = rand(0, TAU);
      const sp = rand(120, 390) * u;
      addParticle({
        type: 'feather', layer: 'front',
        x: birdX + rand(-8, 8) * u, y: bird.y + rand(-8, 8) * u,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70 * u,
        life: rand(0.85, 1.4), maxLife: 1.4,
        size: rand(4, 7.4) * u, color: featherCols[i % featherCols.length],
        rot: rand(0, TAU), vr: rand(-9, 9),
        gravity: 680 * u, drag: 0.35
      });
    }
    for (let i = 0; i < 10; i++) {
      const a = rand(0, TAU);
      const sp = rand(100, 275) * u;
      addParticle({
        type: 'spark', layer: 'front',
        x: birdX, y: bird.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.3, 0.55), maxLife: 0.55,
        size: rand(4, 7) * u, color: i % 2 ? ch.spark[1] : ch.spark[0],
        rot: rand(0, TAU), vr: rand(-5, 5), gravity: 280 * u, drag: 1.0
      });
    }
    addParticle({
      type: 'ring', layer: 'front',
      x: birdX, y: bird.y, vx: 0, vy: 0,
      life: 0.36, maxLife: 0.36,
      size: 16 * u, grow: 170 * u, color: ch.spark[1], width: 4 * u
    });
  }

  function emitDust(x, y) {
    for (let i = 0; i < 10; i++) {
      addParticle({
        type: 'puff', layer: 'front',
        x: x + rand(-14, 14) * u, y: y + rand(-4, 2) * u,
        vx: rand(-135, 135) * u, vy: rand(-95, -18) * u,
        life: rand(0.45, 0.8), maxLife: 0.8,
        size: rand(5, 10) * u, grow: rand(12, 20) * u,
        color: i % 2 ? '#ffe9c0' : '#f4d59f', alpha: rand(0.45, 0.72),
        drag: 1.8, gravity: 170 * u
      });
    }
  }

  function emitConfetti() {
    const cols = ['#ffe06a', '#ff8154', '#ffb347', '#9be08a', '#7fc8ff', '#fff5df', '#ff9fc0'];
    for (let i = 0; i < 48; i++) {
      addParticle({
        type: 'confetti', layer: 'front',
        x: W * 0.5 + rand(-0.34, 0.34) * W,
        y: H * 0.13 + rand(-0.09, 0.1) * H,
        vx: rand(-160, 160) * u, vy: rand(-90, 130) * u,
        life: rand(1.7, 2.7), maxLife: 2.7,
        w: rand(6, 11) * u, h: rand(9, 15) * u,
        color: cols[i % cols.length],
        rot: rand(0, TAU), vr: rand(-8, 8), flip: rand(0, TAU), vf: rand(3, 8),
        gravity: 170 * u, drag: 0.5
      });
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      if (p.drag) {
        const d = Math.exp(-p.drag * dt);
        p.vx *= d;
        p.vy *= d;
      }
      if (p.gravity) p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.vr) p.rot = (p.rot || 0) + p.vr * dt;
      if (p.grow) p.size += p.grow * dt;
      if (p.vf) p.flip = (p.flip || 0) + p.vf * dt;
      if (p.type === 'confetti' && p.y > H + 30 * u) p.life = 0;
    }
  }

  /* ------------------------------------------------------------------------
     Pipes, difficulty & collisions
     ------------------------------------------------------------------------ */

  function gapSizeNow() {
    return lerp(BASE.startGap, BASE.minGap, clamp(score / 24, 0, 1)) * u;
  }

  function speedNow() {
    return lerp(BASE.startSpeed, BASE.maxSpeed, clamp(score / 32, 0, 1)) * u;
  }

  function spacingNow() {
    return lerp(BASE.startSpacing, BASE.minSpacing, clamp(score / 32, 0, 1)) * u;
  }

  function createPipe(x, gapCenter, gapHeight) {
    const half = gapHeight / 2;
    const pipe = {
      x,
      gapTop: gapCenter - half,
      gapBottom: gapCenter + half,
      gapH: gapHeight,
      scored: false,
      seed: Math.random() * 1000,
      wobble: Math.random() * TAU
    };
    pipes.push(pipe);
    return pipe;
  }

  function pickGapCenter(gapHeight, previous, first) {
    const minC = BASE.topPad * u + gapHeight / 2;
    const maxC = groundY - BASE.bottomPad * u - gapHeight / 2;
    if (maxC <= minC) return (minC + maxC) / 2;
    if (first) return clamp(birdBaseY() + 6 * u, minC, maxC);
    let lo = minC;
    let hi = maxC;
    if (previous !== null && previous !== undefined) {
      const span = clamp(160 - score * 1.2, 122, 160) * u;
      lo = Math.max(lo, previous - span);
      hi = Math.min(hi, previous + span);
    }
    if (hi <= lo) return clamp(previous === null ? (minC + maxC) / 2 : previous, minC, maxC);
    return lo + Math.random() * (hi - lo);
  }

  function spawnInitialPipes() {
    pipes = [];
    let gapHeight = gapSizeNow() + 12 * u;
    let center = pickGapCenter(gapHeight, null, true);
    let pipe = createPipe(birdX + 438 * u, center, gapHeight);
    let previous = center;
    let guard = 0;
    while (pipe.x < W + 12 * u && guard++ < 12) {
      gapHeight = gapSizeNow();
      center = pickGapCenter(gapHeight, previous, false);
      pipe = createPipe(pipe.x + spacingNow(), center, gapHeight);
      previous = center;
    }
  }

  function ensurePipes() {
    if (!pipes.length) return;
    let last = pipes[pipes.length - 1];
    let guard = 0;
    while (last.x < W + 60 * u && guard++ < 8) {
      const gapHeight = gapSizeNow();
      const center = pickGapCenter(gapHeight, (last.gapTop + last.gapBottom) / 2, false);
      last = createPipe(last.x + spacingNow(), center, gapHeight);
    }
  }

  function circleHitsRect(cx, cy, r, rx, ry, rw, rh) {
    const nx = clamp(cx, rx, rx + rw);
    const ny = clamp(cy, ry, ry + rh);
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function checkPipeCollision() {
    const w = pw();
    const co = capOver();
    const ch = capH();
    const r = colR();
    for (const p of pipes) {
      const capTop = p.gapTop - ch;
      if (circleHitsRect(birdX, bird.y, r, p.x, -10000, w, 10000 + capTop + 4 * u)) return true;
      if (circleHitsRect(birdX, bird.y, r, p.x - co, capTop, w + co * 2, ch)) return true;
      if (circleHitsRect(birdX, bird.y, r, p.x - co, p.gapBottom, w + co * 2, ch)) return true;
      if (circleHitsRect(birdX, bird.y, r, p.x, p.gapBottom + ch - 4 * u, w, 10000)) return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------------
     HUD, toasts and milestones
     ------------------------------------------------------------------------ */

  function showToast(text, duration = 1800) {
    dom.toast.textContent = text;
    dom.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove('show'), duration);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    dom.toast.classList.remove('show');
  }

  function popScore() {
    dom.score.classList.remove('pop');
    void dom.score.offsetWidth;
    dom.score.classList.add('pop');
  }

  function setChapterLabel(index) {
    dom.chapterLabel.textContent = CHAPTER_NAMES[((index % 3) + 3) % 3];
  }

  function registerScore(pipe) {
    score += 1;
    dom.score.textContent = String(score);
    popScore();
    emitScoreBurst(pipe);

    const prevChapter = Math.floor((score - 1) / 10);
    const newChapter = Math.floor(score / 10);
    if (newChapter > prevChapter) {
      const chapter = newChapter % 3;
      setChapterLabel(chapter);
      showToast('✦ ' + CHAPTER_NAMES[chapter] + ' ✦', 2300);
      Sound.score(score);
      Sound.chapter();
    } else {
      Sound.score(score);
    }

    if (score > best) {
      if (score > bestAtStart) isNewBest = true;
      setBest(score);
    }
    dom.liveStatus.textContent = 'Score ' + score;
  }

  function medalFor(value) {
    if (value >= 35) return { tier: 'diamond', title: 'Diamond wing', text: 'A legend of the golden hour.' };
    if (value >= 20) return { tier: 'gold', title: 'Gold wing', text: 'Certified sky navigator.' };
    if (value >= 10) return { tier: 'silver', title: 'Silver wing', text: 'Silky flying out there.' };
    if (value >= 5) return { tier: 'bronze', title: 'Bronze wing', text: 'Warming up those wings.' };
    return { tier: 'rookie', title: 'Rookie pilot', text: 'Every ace starts with a single flap.' };
  }

  /* ------------------------------------------------------------------------
     State transitions
     ------------------------------------------------------------------------ */

  function blurFocus() {
    const el = document.activeElement;
    if (el && typeof el.blur === 'function') el.blur();
  }

  function startGame() {
    Sound.ensure();
    score = 0;
    paletteScore = -1;
    paletteCache = null;
    bestAtStart = best;
    isNewBest = false;
    state = 'playing';
    dieTimer = 0;
    dieCause = '';
    shake = 0;
    hitFlash = 0;
    particles = [];
    resetBird();
    bird.vy = BASE.flap * u;
    bird.rot = -0.42;
    bird.wingKick = 1;
    spawnInitialPipes();
    dom.score.textContent = '0';
    dom.score.classList.remove('pop');
    setChapterLabel(0);
    dom.hud.hidden = false;
    dom.pauseBtn.hidden = false;
    dom.startScreen.hidden = true;
    dom.gameOver.hidden = true;
    dom.pauseOverlay.hidden = true;
    hideToast();
    syncBodyState();
    blurFocus();
    dom.liveStatus.textContent = 'Flight started. Tap, click or press Space to flap.';
    emitFlap();
    Sound.start();
    Sound.flap(currentCharacter().pitch);
  }

  function goHome() {
    state = 'ready';
    score = 0;
    paletteScore = -1;
    paletteCache = null;
    isNewBest = false;
    dieTimer = 0;
    shake = 0;
    hitFlash = 0;
    pipes = [];
    particles = [];
    resetBird();
    dom.hud.hidden = true;
    dom.pauseBtn.hidden = true;
    dom.gameOver.hidden = true;
    dom.pauseOverlay.hidden = true;
    dom.startScreen.hidden = false;
    dom.score.textContent = '0';
    setChapterLabel(0);
    hideToast();
    syncBodyState();
    blurFocus();
    dom.liveStatus.textContent = 'Flappy Bird title screen. Press Space or click Start flying.';
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    syncBodyState();
    dom.pauseBtn.hidden = true;
    dom.pauseOverlay.hidden = false;
    blurFocus();
    dom.resumeBtn.focus({ preventScroll: true });
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    syncBodyState();
    dom.pauseOverlay.hidden = true;
    dom.pauseBtn.hidden = false;
    blurFocus();
  }

  function die(cause) {
    if (state !== 'playing') return;
    state = 'dying';
    dieCause = cause;
    dieTimer = 0;
    bird.wingKick = 0;
    hitFlash = 1;
    shake = reduceMotion ? 0 : 8.5 * u;
    emitHitBurst();
    Sound.hit();

    if (cause === 'ground') {
      bird.y = groundY - colR();
      bird.vy = 0;
      bird.grounded = true;
      emitDust(birdX, groundY - 4 * u);
      Sound.thud();
    } else {
      bird.grounded = false;
      bird.vy = Math.min(bird.vy, 70 * u);
      Sound.die();
    }
    if (navigator.vibrate) {
      try { navigator.vibrate(cause === 'ground' ? 40 : 28); } catch (err) { /* ignore */ }
    }
    syncBodyState();
  }

  function showGameOver() {
    if (state === 'gameover') return;
    state = 'gameover';
    syncBodyState();
    dom.hud.hidden = true;
    dom.pauseBtn.hidden = true;
    dom.finalScore.textContent = String(score);
    dom.finalBest.textContent = String(best);
    dom.newBest.hidden = !isNewBest;

    const medal = medalFor(score);
    dom.medalRow.dataset.tier = medal.tier;
    dom.medalIcon.textContent = medal.tier === 'rookie' ? '✦' : '★';
    dom.medalTitle.textContent = medal.title;
    dom.medalText.textContent = isNewBest && score > 0 ? 'A new personal best — keep climbing!' : medal.text;

    dom.gameOver.hidden = false;
    dom.liveStatus.textContent = 'Flight over. Score ' + score + '. Best ' + best + '. Press Space to fly again.';
    if (isNewBest && score > 0) {
      emitConfetti();
      Sound.newBest();
    }
    // Wait a beat so the card's entrance animation is visible before focusing.
    setTimeout(() => {
      if (state === 'gameover') dom.retryBtn.focus({ preventScroll: true });
    }, 380);
  }

  function toggleMute() {
    Sound.ensure();
    muted = !muted;
    Sound.setMuted(muted);
    dom.body.dataset.muted = String(muted);
    dom.soundBtn.setAttribute('aria-pressed', String(muted));
    dom.soundBtn.setAttribute('aria-label', muted ? 'Unmute sound (M)' : 'Mute sound (M)');
    dom.soundBtn.title = muted ? 'Sound muted (M)' : 'Sound on (M)';
    writeStore(MUTED_KEY, muted ? 1 : 0);
    if (!muted) Sound.click();
  }

  function flap() {
    if (state !== 'playing') return;
    bird.vy = BASE.flap * u;
    bird.wingKick = 1;
    Sound.flap(currentCharacter().pitch);
    emitFlap();
  }

  function primaryAction() {
    Sound.ensure();
    if (state === 'ready' || state === 'gameover') startGame();
    else if (state === 'playing') flap();
    else if (state === 'paused') resumeGame();
  }

  /* ------------------------------------------------------------------------
     Simulation step (fixed 120 Hz)
     ------------------------------------------------------------------------ */

  function step(dt) {
    if (state === 'playing') {
      const sp = speedNow();
      worldScroll += sp * dt;

      bird.vy = Math.min(bird.vy + BASE.gravity * u * dt, BASE.maxFall * u);
      bird.y += bird.vy * dt;
      const ceiling = 12 * u;
      if (bird.y < ceiling) {
        bird.y = ceiling;
        if (bird.vy < 0) bird.vy = 0;
      }

      for (const p of pipes) p.x -= sp * dt;
      pipes = pipes.filter((p) => p.x + pw() + capOver() > -45 * u);
      ensurePipes();

      if (bird.y + colR() >= groundY) {
        bird.y = groundY - colR();
        die('ground');
        return;
      }
      if (checkPipeCollision()) {
        die('pipe');
        return;
      }

      for (const p of pipes) {
        if (!p.scored && birdX > p.x + pw() * 0.5) {
          p.scored = true;
          registerScore(p);
        }
      }
    } else if (state === 'dying') {
      dieTimer += dt;
      if (!bird.grounded) {
        bird.vy = Math.min(bird.vy + 1900 * u * dt, 900 * u);
        bird.y += bird.vy * dt;
        if (bird.y + colR() >= groundY) {
          bird.y = groundY - colR();
          bird.vy = 0;
          bird.grounded = true;
          emitDust(birdX, groundY - 4 * u);
          shake = Math.max(shake, reduceMotion ? 0 : 4.5 * u);
          Sound.thud();
        }
      }
      if ((bird.grounded && dieTimer > 0.62) || dieTimer > 1.65) {
        showGameOver();
      }
    }
  }

  /* ------------------------------------------------------------------------
     Canvas drawing helpers
     ------------------------------------------------------------------------ */

  function roundRectPath(x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fillCircle(x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function leafPath(len, wid) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.44, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.44, wid, 0, 0);
    ctx.closePath();
  }

  function starPath(cx, cy, outer, inner, points, rot) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = rot + (i * Math.PI) / points;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawSparkle(cx, cy, size, color, alpha) {
    if (alpha <= 0 || size <= 0) return;
    ctx.save();
    ctx.globalAlpha *= clamp(alpha, 0, 1);
    ctx.fillStyle = color;
    starPath(cx, cy, size, size * 0.27, 4, -Math.PI / 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLeaf(x, y, len, wid, angle, fill, vein) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    leafPath(len, wid);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = PIPE_COLORS.leafDark;
    ctx.lineWidth = 1.7 * u;
    ctx.lineJoin = 'round';
    ctx.stroke();
    if (vein) {
      ctx.beginPath();
      ctx.moveTo(len * 0.12, 0);
      ctx.lineTo(len * 0.78, 0);
      ctx.strokeStyle = vein;
      ctx.lineWidth = 1 * u;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPine(x, baseY, h, color) {
    ctx.save();
    ctx.fillStyle = color;
    const trunkW = h * 0.07;
    const trunkH = h * 0.2;
    roundRectPath(x - trunkW / 2, baseY - trunkH, trunkW, trunkH + 3 * u, trunkW * 0.4);
    ctx.fill();

    for (let i = 0; i < 3; i++) {
      const t = i / 2;
      const halfW = h * (0.35 - 0.145 * t);
      const tierBase = baseY - trunkH * 0.55 - i * h * 0.235;
      const tierH = h * (0.43 - 0.05 * t);
      const tierTop = tierBase - tierH;
      ctx.beginPath();
      ctx.moveTo(x, tierTop);
      ctx.quadraticCurveTo(x + halfW * 0.3, tierTop + tierH * 0.46, x + halfW, tierBase - h * 0.025);
      ctx.quadraticCurveTo(x + halfW * 0.68, tierBase + h * 0.055, x + halfW * 0.38, tierBase + h * 0.012);
      ctx.quadraticCurveTo(x + halfW * 0.15, tierBase + h * 0.07, x, tierBase + h * 0.038);
      ctx.quadraticCurveTo(x - halfW * 0.15, tierBase + h * 0.07, x - halfW * 0.38, tierBase + h * 0.012);
      ctx.quadraticCurveTo(x - halfW * 0.68, tierBase + h * 0.055, x - halfW, tierBase - h * 0.025);
      ctx.quadraticCurveTo(x - halfW * 0.3, tierTop + tierH * 0.46, x, tierTop);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     Background ridges (all continuous in world units, so they scroll smoothly)
     ------------------------------------------------------------------------ */

  function ridgeFar2(tx) {
    const wx = tx / u;
    const w = Math.sin(wx * 0.0034 + 1.7) * 0.44 + Math.sin(wx * 0.0079 + 0.4) * 0.3 +
      Math.sin(wx * 0.017 + 2.2) * 0.18 + Math.sin(wx * 0.034 + 4.6) * 0.08;
    const v = 0.5 + 0.5 * w;
    return (groundY - 10 * u) - 238 * u * (0.14 + 0.86 * v);
  }

  function ridgeFar(tx) {
    const wx = tx / u;
    const w = Math.sin(wx * 0.0023 + 0.35) * 0.5 + Math.sin(wx * 0.0059 + 2.4) * 0.3 +
      Math.sin(wx * 0.013 + 4.1) * 0.14 + Math.sin(wx * 0.027 + 1.2) * 0.06;
    const v = 0.5 + 0.5 * w;
    return (groundY - 20 * u) - 208 * u * (0.18 + 0.82 * v);
  }

  function ridgeMid(tx) {
    const wx = tx / u;
    const w = Math.sin(wx * 0.0052 + 3.3) * 0.48 + Math.sin(wx * 0.0112 + 0.9) * 0.32 + Math.sin(wx * 0.023 + 2.8) * 0.2;
    const v = 0.5 + 0.5 * w;
    return (groundY + 12 * u) - 138 * u * (0.2 + 0.8 * v);
  }

  function ridgeNear(tx) {
    const wx = tx / u;
    const w = Math.sin(wx * 0.0037 + 5.1) * 0.55 + Math.sin(wx * 0.0088 + 1.4) * 0.3 + Math.sin(wx * 0.019 + 0.3) * 0.15;
    const v = 0.5 + 0.5 * w;
    return (groundY + 6 * u) - 80 * u * (0.25 + 0.75 * v);
  }

  function drawRidge(fn, offset, topColor, bottomColor, alpha, strokeColor, lineW) {
    const step = Math.max(8, 12 * Math.sqrt(u));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(-step * 2, H + 50);
    let first = true;
    for (let x = -step * 2; x <= W + step * 2; x += step) {
      const y = fn(x + offset);
      if (first) { ctx.lineTo(x, y); first = false; } else ctx.lineTo(x, y);
    }
    ctx.lineTo(W + step * 2, H + 50);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, groundY - 310 * u, 0, groundY + 26 * u);
    g.addColorStop(0, topColor);
    g.addColorStop(1, bottomColor);
    ctx.fillStyle = g;
    ctx.fill();
    if (strokeColor && lineW > 0) {
      ctx.beginPath();
      let started = false;
      for (let x = -step * 2; x <= W + step * 2; x += step) {
        const y = fn(x + offset);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineW;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     Sky, sun, stars, birds, clouds
     ------------------------------------------------------------------------ */

  function drawSky(p) {
    const g = ctx.createLinearGradient(0, 0, 0, groundY);
    g.addColorStop(0, rgb(p.sky0));
    g.addColorStop(0.38, rgb(p.sky1));
    g.addColorStop(0.72, rgb(p.sky2));
    g.addColorStop(1, rgb(p.sky3));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const hz = ctx.createLinearGradient(0, groundY - 180 * u, 0, groundY + 12 * u);
    hz.addColorStop(0, rgb(p.sky3, 0));
    hz.addColorStop(1, rgb(p.sky3, 0.34));
    ctx.fillStyle = hz;
    ctx.fillRect(0, groundY - 180 * u, W, 200 * u);

    // Soft top darkening so the HUD and title always stay readable.
    const top = ctx.createLinearGradient(0, 0, 0, H * 0.3);
    top.addColorStop(0, 'rgba(8,15,38,0.28)');
    top.addColorStop(1, 'rgba(8,15,38,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, H * 0.3);
  }

  function drawStars(p) {
    const alphaBase = clamp(p.night * 1.06, 0, 1);
    if (alphaBase < 0.025) return;
    ctx.save();
    for (const s of STARS) {
      const tw = 0.58 + 0.42 * Math.sin(bgTime * s.tw + s.p);
      const x = s.x * W;
      const y = s.y * groundY;
      const alpha = alphaBase * tw * (0.5 + 0.5 * clamp(s.r / 2.1, 0, 1));
      if (s.big) {
        drawSparkle(x, y, s.r * 4.4 * u, '#fff4cf', alpha);
        fillCircle(x, y, s.r * 0.72 * u, rgb([255, 248, 228], alpha));
      } else {
        fillCircle(x, y, s.r * 0.72 * u, rgb([255, 244, 218], alpha));
      }
    }
    ctx.restore();
  }

  function drawSun(p) {
    const sx = W * p.sunXR;
    const sy = groundY * p.sunYR;
    const sr = p.sunR * u;

    // wide atmospheric glow
    const glow = ctx.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr * 4.8);
    glow.addColorStop(0, rgb(p.sunGlow, 0.58));
    glow.addColorStop(0.32, rgb(p.sunGlow, 0.25));
    glow.addColorStop(1, rgb(p.sunGlow, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(sx - sr * 5, sy - sr * 5, sr * 10, sr * 10);

    // delicate halo ring
    ctx.save();
    ctx.strokeStyle = rgb(p.sunCore, 0.14);
    ctx.lineWidth = 1.8 * u;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 1.48, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // disc
    const disc = ctx.createRadialGradient(sx - sr * 0.28, sy - sr * 0.32, sr * 0.08, sx, sy, sr * 1.02);
    disc.addColorStop(0, rgb(mix(p.sunCore, WHITE, 0.58)));
    disc.addColorStop(0.72, rgb(p.sunCore));
    disc.addColorStop(1, rgb(mix(p.sunCore, p.sunGlow, 0.36)));
    fillCircle(sx, sy, sr, disc);

    // soft moon craters fade in at night
    if (p.night > 0.03) {
      const craters = [
        [-0.28, -0.08, 0.18, 0.15], [0.22, 0.24, 0.15, 0.13],
        [-0.04, 0.42, 0.1, 0.08], [0.36, -0.3, 0.08, 0.07]
      ];
      ctx.save();
      ctx.fillStyle = rgb(mix(p.sunCore, p.sunGlow, 0.6), 0.3 * clamp(p.night, 0, 1));
      for (const c of craters) {
        ctx.beginPath();
        ctx.ellipse(sx + c[0] * sr, sy + c[1] * sr, c[2] * sr, c[3] * sr, -0.4, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawSkyBirds(p) {
    const alpha = 0.55 * (1 - p.night * 0.8);
    if (alpha < 0.06) return;
    ctx.save();
    ctx.strokeStyle = rgb(mix(p.far, p.near, 0.45), alpha);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const span = W + 170 * u;
      const raw = (0.15 + i * 0.045) * span + bgTime * (10 + i * 3.5) * u - worldScroll * 0.04;
      const x = ((raw % span) + span) % span - 85 * u;
      const y = (0.2 + i * 0.055) * groundY + Math.sin(bgTime * 0.45 + i * 1.7) * 10 * u;
      const s = (5.5 + i * 1.1) * u;
      const flap = Math.sin(bgTime * 5 + i * 1.9) * 0.55;
      ctx.lineWidth = 1.9 * u;
      ctx.beginPath();
      ctx.moveTo(x - s, y + s * (0.1 + flap * 0.5));
      ctx.quadraticCurveTo(x - s * 0.45, y - s * (0.35 + flap * 0.25), x, y + s * 0.12);
      ctx.quadraticCurveTo(x + s * 0.45, y - s * (0.35 + flap * 0.25), x + s, y + s * (0.1 - flap * 0.5));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCloud(x, y, s, color, shade, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s * u, s * u);
    ctx.globalAlpha *= alpha;
    const blobs = [[-52, 10, 18], [-30, 2, 24], [-4, -10, 30], [24, -4, 25], [48, 8, 19], [68, 12, 13]];
    ctx.fillStyle = shade;
    for (const b of blobs) {
      ctx.beginPath();
      ctx.arc(b[0], b[1] + 5, b[2], 0, TAU);
      ctx.fill();
    }
    roundRectPath(-64, 4, 143, 25, 12);
    ctx.fill();
    ctx.fillStyle = color;
    for (const b of blobs) {
      ctx.beginPath();
      ctx.arc(b[0], b[1], b[2], 0, TAU);
      ctx.fill();
    }
    roundRectPath(-64, 0, 137, 25, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.ellipse(-6, -21, 16, 6.5, -0.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawClouds(p) {
    const span = W + 420 * u;
    const color = rgb(p.cloud);
    const shade = rgb(p.cloudShade);
    for (const c of CLOUDS) {
      const raw = c.x * span - bgTime * c.sp * 6.5 * u - worldScroll * 0.03;
      const x = ((raw % span) + span) % span - 210 * u;
      const y = groundY * c.y + Math.sin(bgTime * 0.34 + c.ph) * 5 * u;
      drawCloud(x, y, c.s, color, shade, p.cloudAlpha * (0.8 + 0.2 * (c.s / 1.06)));
    }
  }

  /* ------------------------------------------------------------------------
     Mountain layers, pines and foreground foliage
     ------------------------------------------------------------------------ */

  function drawBackdrop(p) {
    // Haze-distant mountains
    let off = worldScroll * 0.045;
    const f2Top = mix(p.far, p.sky2, 0.4);
    const f2Bot = mix(f2Top, p.sky3, 0.24);
    drawRidge(ridgeFar2, off, rgb(f2Top), rgb(f2Bot), 0.88, rgb(mix(p.sunCore, WHITE, 0.3), 0.15), 1.2 * u);

    // Main mountains with a rim of sunset light
    off = worldScroll * 0.075;
    const fTop = mix(p.far, p.sky3, 0.13);
    const fBot = mix(p.far, p.sky2, 0.24);
    const rim = rgb(mix(p.sunCore, WHITE, 0.2), 0.25);
    drawRidge(ridgeFar, off, rgb(fTop), rgb(fBot), 1, rim, 1.7 * u);

    // Mid hills with a line of small pines peeking over the crest
    off = worldScroll * 0.17;
    const midPine = rgb(mix(p.mid, p.near, 0.42));
    let step = 64 * u;
    let k0 = Math.floor((off - step * 2) / step);
    let k1 = Math.ceil((off + W + step * 2) / step);
    for (let k = k0; k <= k1; k++) {
      if (hash(k * 3.113 + 7.1) < 0.2) continue;
      const tx = k * step + (hash(k * 5.57 + 1.3) - 0.5) * step * 0.55;
      const sx = tx - off;
      const h = (28 + hash(k * 8.91 + 4.2) * 29) * u;
      drawPine(sx, ridgeMid(tx) + 9 * u, h, midPine);
    }
    drawRidge(
      ridgeMid, off,
      rgb(p.mid), rgb(mix(p.mid, p.far, 0.32)), 1, null, 0
    );

    // Near hills and a richer pine forest
    off = worldScroll * 0.32;
    drawRidge(
      ridgeNear, off,
      rgb(p.near), rgb(mix(p.near, p.mid, 0.3)), 0.99, null, 0
    );
    step = 118 * u;
    k0 = Math.floor((off - step * 2) / step);
    k1 = Math.ceil((off + W + step * 2) / step);
    const nearPine = rgb(p.near);
    for (let k = k0; k <= k1; k++) {
      const r1 = hash(k * 4.37 + 2.2);
      if (r1 < 0.24) continue;
      const tx = k * step + (hash(k * 6.71 + 0.6) - 0.5) * step * 0.5;
      const sx = tx - off;
      const h = (56 + hash(k * 9.19 + 1.8) * 54) * u;
      drawPine(sx, ridgeNear(tx) + 13 * u, h, nearPine);
    }

    // Low rounded bushes right at the horizon
    step = 84 * u;
    k0 = Math.floor((off - step * 2) / step);
    k1 = Math.ceil((off + W + step * 2) / step);
    ctx.save();
    ctx.fillStyle = nearPine;
    for (let k = k0; k <= k1; k++) {
      if (hash(k * 5.83 + 3.9) < 0.42) continue;
      const sx = k * step - off + (hash(k * 2.47 + 1.1) - 0.5) * step * 0.5;
      const sc = (0.78 + hash(k * 7.39 + 5.3) * 0.5) * u;
      const base = groundY + 4 * u;
      ctx.beginPath(); ctx.arc(sx - 15 * sc, base - 8 * sc, 12 * sc, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(sx + 1 * sc, base - 13 * sc, 16 * sc, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(sx + 17 * sc, base - 8 * sc, 12 * sc, 0, TAU); ctx.fill();
      roundRectPath(sx - 26 * sc, base - 10 * sc, 54 * sc, 20 * sc, 8 * sc);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     Ground
     ------------------------------------------------------------------------ */

  function drawFlower(x, baseY, size, petal, core, stem) {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(size, size);
    ctx.strokeStyle = stem;
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(2.2, -4, -1, -8.5);
    ctx.stroke();
    ctx.fillStyle = stem;
    ctx.beginPath();
    ctx.ellipse(2.6, -4.2, 2.7, 1.3, -0.55, 0, TAU);
    ctx.fill();
    ctx.fillStyle = petal;
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(-1 + Math.cos(a) * 3.3, -9.5 + Math.sin(a) * 3.3, 2.6, 2.4, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(-1, -9.5, 2.1, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawTuft(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w * 0.55, y - h * 0.55, x - w * 0.26, y - h * 0.96);
    ctx.quadraticCurveTo(x - w * 0.16, y - h * 0.38, x, y - h * 0.55);
    ctx.quadraticCurveTo(x + w * 0.15, y - h * 0.42, x + w * 0.3, y - h);
    ctx.quadraticCurveTo(x + w * 0.46, y - h * 0.45, x + w, y);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround(p) {
    const grassH = 20 * u;

    // sandy body
    const sand = ctx.createLinearGradient(0, groundY, 0, H + 30);
    sand.addColorStop(0, rgb(p.sandLight));
    sand.addColorStop(0.55, rgb(mix(p.sandLight, p.sandDark, 0.55)));
    sand.addColorStop(1, rgb(p.sandDark));
    ctx.fillStyle = sand;
    ctx.fillRect(-24, groundY, W + 48, groundH + 40);

    // diagonal sand stripes + pebbles, clipped beneath the turf
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, groundY + grassH - 2 * u, W, groundH - grassH + 44);
    ctx.clip();

    const stripeSp = 50 * u;
    let k0 = Math.floor((worldScroll - stripeSp * 2) / stripeSp);
    let k1 = Math.ceil((worldScroll + W + stripeSp * 2) / stripeSp);
    ctx.lineCap = 'butt';
    for (let k = k0; k <= k1; k++) {
      const x = k * stripeSp - worldScroll;
      ctx.strokeStyle = rgb(p.stripe, 0.6);
      ctx.lineWidth = 12 * u;
      ctx.beginPath();
      ctx.moveTo(x, groundY + grassH - 4 * u);
      ctx.lineTo(x + 44 * u, H + 40);
      ctx.stroke();
      ctx.strokeStyle = rgb(p.sandLight, 0.3);
      ctx.lineWidth = 3.5 * u;
      ctx.beginPath();
      ctx.moveTo(x + 12 * u, groundY + grassH - 4 * u);
      ctx.lineTo(x + 56 * u, H + 40);
      ctx.stroke();
    }

    const pebSp = 132 * u;
    const pk0 = Math.floor((worldScroll - pebSp) / pebSp);
    const pk1 = Math.ceil((worldScroll + W + pebSp) / pebSp);
    for (let k = pk0; k <= pk1; k++) {
      const r1 = hash(k * 2.71 + 3.4);
      const r2 = hash(k * 6.13 + 8.8);
      if (r1 < 0.25 || groundH - grassH < 22 * u) continue;
      const x = k * pebSp - worldScroll + (r2 - 0.5) * 64 * u;
      const y = groundY + grassH + (0.3 + r1 * 0.52) * (groundH - grassH);
      ctx.fillStyle = rgb(p.pebble, 0.55);
      ctx.beginPath();
      ctx.ellipse(x, y, (4.2 + r2 * 5) * u, (2.3 + r2 * 2.2) * u, r1 * 2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgb(p.sandLight, 0.36);
      ctx.beginPath();
      ctx.ellipse(x - 1 * u, y - 1 * u, (2.2 + r2 * 2.5) * u, (1.1 + r2) * u, r1 * 2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // bottom depth vignette
    const bottom = ctx.createLinearGradient(0, H - 22 * u, 0, H + 20);
    bottom.addColorStop(0, rgb(p.sandDark, 0));
    bottom.addColorStop(1, rgb(p.sandDark, 0.55));
    ctx.fillStyle = bottom;
    ctx.fillRect(-24, H - 22 * u, W + 48, 42 * u);

    // dark turf band + scalloped fringe
    const darkGreen = rgb(p.grassDark);
    ctx.fillStyle = darkGreen;
    ctx.fillRect(-24, groundY, W + 48, grassH + 5 * u);
    const scStep = 24 * u;
    k0 = Math.floor((worldScroll - scStep) / scStep);
    k1 = Math.ceil((worldScroll + W + scStep) / scStep);
    for (let k = k0; k <= k1; k++) {
      const x = k * scStep - worldScroll + scStep * 0.5;
      ctx.beginPath();
      ctx.ellipse(x, groundY + grassH + 1 * u, scStep * 0.64, 5.6 * u, 0, 0, TAU);
      ctx.fill();
    }

    // bright top of the turf
    const turf = ctx.createLinearGradient(0, groundY, 0, groundY + grassH);
    turf.addColorStop(0, rgb(mix(p.grassLight, WHITE, 0.24)));
    turf.addColorStop(0.48, rgb(p.grassLight));
    turf.addColorStop(1, rgb(mix(p.grassLight, p.grassDark, 0.58)));
    ctx.fillStyle = turf;
    ctx.fillRect(-24, groundY, W + 48, grassH - 1.5 * u);

    // crisp sunlit rim
    ctx.fillStyle = rgb(mix(p.grassLight, WHITE, 0.55), 0.74);
    ctx.fillRect(-24, groundY, W + 48, 2.2 * u);

    // short blade accents inside the band
    const bladeStep = 31 * u;
    k0 = Math.floor((worldScroll - bladeStep) / bladeStep);
    k1 = Math.ceil((worldScroll + W + bladeStep) / bladeStep);
    ctx.save();
    ctx.strokeStyle = rgb(p.grassDark, 0.38);
    ctx.lineWidth = 1.8 * u;
    ctx.lineCap = 'round';
    for (let k = k0; k <= k1; k++) {
      const x = k * bladeStep - worldScroll + (hash(k * 3.3 + 9.1) - 0.5) * bladeStep * 0.5;
      const y = groundY + (9 + hash(k * 5.2 + 2.6) * 6) * u;
      ctx.beginPath();
      ctx.moveTo(x - 3 * u, y + 2.4 * u);
      ctx.lineTo(x, y - 2.2 * u);
      ctx.lineTo(x + 3 * u, y + 2.4 * u);
      ctx.stroke();
    }
    ctx.restore();

    // fluffy tufts poking over the horizon
    const tuftStep = 29 * u;
    k0 = Math.floor((worldScroll - tuftStep * 2) / tuftStep);
    k1 = Math.ceil((worldScroll + W + tuftStep * 2) / tuftStep);
    const tuftLight = rgb(mix(p.grassLight, WHITE, 0.12));
    const tuftMid = rgb(mix(p.grassLight, p.grassDark, 0.25));
    for (let k = k0; k <= k1; k++) {
      if (hash(k * 1.91 + 4.4) < 0.3) continue;
      const x = k * tuftStep - worldScroll + (hash(k * 4.73 + 0.7) - 0.5) * tuftStep * 0.6;
      const h = (4.5 + hash(k * 6.27 + 3.2) * 5.5) * u;
      const w = (4.5 + hash(k * 8.31 + 1.5) * 3.5) * u;
      drawTuft(x, groundY + 1.2 * u, w, h, k % 3 === 0 ? tuftLight : tuftMid);
    }

    // tiny wildflowers
    const flowerStep = 173 * u;
    k0 = Math.floor((worldScroll - flowerStep * 2) / flowerStep);
    k1 = Math.ceil((worldScroll + W + flowerStep * 2) / flowerStep);
    for (let k = k0; k <= k1; k++) {
      const r = hash(k * 4.53 + 2.4);
      if (r < 0.32) continue;
      const x = k * flowerStep - worldScroll + (hash(k * 7.19 + 5.5) - 0.5) * flowerStep * 0.7;
      const size = (0.82 + hash(k * 9.41 + 0.8) * 0.35) * u;
      drawFlower(x, groundY + 1.5 * u, size, '#fff1c2', '#ffb733', darkGreen);
    }
  }

  /* ------------------------------------------------------------------------
     Emerald pipes
     ------------------------------------------------------------------------ */

  function pipeGradient(x, w) {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#0d4437');
    g.addColorStop(0.07, '#1c6c51');
    g.addColorStop(0.2, '#4fbd7c');
    g.addColorStop(0.3, '#82de96');
    g.addColorStop(0.4, '#3fae6d');
    g.addColorStop(0.68, '#218154');
    g.addColorStop(0.9, '#105740');
    g.addColorStop(1, '#0a4134');
    return g;
  }

  function drawPipeShaft(x, y, w, h) {
    if (h <= 0) return;
    ctx.save();
    roundRectPath(x, y, w, h, 5 * u);
    ctx.fillStyle = pipeGradient(x, w);
    ctx.fill();
    ctx.clip();

    // gentle segment seams, like stacked bamboo
    const seam = 68 * u;
    const startY = Math.floor(y / seam) * seam;
    for (let yy = startY; yy < y + h; yy += seam) {
      ctx.fillStyle = 'rgba(7,48,38,0.26)';
      ctx.fillRect(x, yy, w, 2.2 * u);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(x, yy + 2.2 * u, w, 1.6 * u);
    }

    // slim vertical sheen
    ctx.fillStyle = 'rgba(255,255,255,0.11)';
    ctx.fillRect(x + w * 0.25, y, 2.6 * u, h);
    ctx.restore();

    roundRectPath(x, y, w, h, 5 * u);
    ctx.strokeStyle = PIPE_COLORS.outline;
    ctx.lineWidth = 3 * u;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  function drawPipeCap(x, y, w, h, facingDown) {
    roundRectPath(x, y, w, h, 7 * u);
    ctx.fillStyle = pipeGradient(x, w);
    ctx.fill();

    ctx.save();
    roundRectPath(x, y, w, h, 7 * u);
    ctx.clip();
    const overlay = ctx.createLinearGradient(0, y, 0, y + h);
    overlay.addColorStop(0, 'rgba(255,255,255,0.16)');
    overlay.addColorStop(0.38, 'rgba(255,255,255,0)');
    overlay.addColorStop(1, 'rgba(4,30,24,0.26)');
    ctx.fillStyle = overlay;
    ctx.fillRect(x, y, w, h);

    // X-shaped leaf embossing in the middle
    const mx = x + w * 0.5;
    const my = y + h * 0.5;
    ctx.strokeStyle = 'rgba(9,55,42,0.2)';
    ctx.lineWidth = 2.2 * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx - 14 * u, my - 3 * u);
    ctx.quadraticCurveTo(mx, my - 9 * u, mx + 14 * u, my - 3 * u);
    ctx.moveTo(mx - 14 * u, my + 4 * u);
    ctx.quadraticCurveTo(mx, my + 10 * u, mx + 14 * u, my + 4 * u);
    ctx.stroke();
    ctx.restore();

    roundRectPath(x, y, w, h, 7 * u);
    ctx.strokeStyle = PIPE_COLORS.outline;
    ctx.lineWidth = 3.2 * u;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // soft highlight on the rim facing the gap
    const edgeY = facingDown ? y + h - 6.4 * u : y + 2.6 * u;
    roundRectPath(x + 7 * u, edgeY, w - 14 * u, 3.5 * u, 1.75 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fill();

    // engraved gold band
    const bandH = 7.4 * u;
    const bandX = x + 8 * u;
    const bandW = w - 16 * u;
    const bandY = facingDown ? y + h - 17.6 * u : y + 10 * u;
    roundRectPath(bandX, bandY, bandW, bandH, bandH / 2);
    const band = ctx.createLinearGradient(bandX, 0, bandX + bandW, 0);
    band.addColorStop(0, PIPE_COLORS.goldDark);
    band.addColorStop(0.22, PIPE_COLORS.goldHi);
    band.addColorStop(0.55, PIPE_COLORS.gold);
    band.addColorStop(0.85, PIPE_COLORS.goldDark);
    band.addColorStop(1, '#a56a22');
    ctx.fillStyle = band;
    ctx.fill();
    ctx.strokeStyle = PIPE_COLORS.goldOutline;
    ctx.lineWidth = 1.8 * u;
    ctx.stroke();

    for (const t of [0.13, 0.87]) {
      const rx = bandX + bandW * t;
      const ry = bandY + bandH * 0.5;
      ctx.beginPath();
      ctx.arc(rx, ry, 1.55 * u, 0, TAU);
      ctx.fillStyle = PIPE_COLORS.goldHi;
      ctx.fill();
      ctx.strokeStyle = PIPE_COLORS.goldOutline;
      ctx.lineWidth = 0.9 * u;
      ctx.stroke();
    }
  }

  function drawPipeShadow(p) {
    const x = p.x;
    const w = pw();
    const co = capOver();
    const ch = capH();
    const sx = 5.5 * u;
    const sy = 7 * u;
    const topCapTop = p.gapTop - ch;
    ctx.fillStyle = 'rgba(8,22,35,0.16)';
    roundRectPath(x - co + sx, topCapTop + sy, w + co * 2, ch, 7 * u);
    ctx.fill();
    roundRectPath(x + sx, -20 * u + sy, w, topCapTop + 4 * u + 20 * u, 5 * u);
    ctx.fill();
    roundRectPath(x - co + sx, p.gapBottom + sy, w + co * 2, ch, 7 * u);
    ctx.fill();
    const botShaftTop = p.gapBottom + ch - 5 * u;
    roundRectPath(x + sx, botShaftTop + sy, w, groundY - botShaftTop, 5 * u);
    ctx.fill();
  }

  function drawClutch(baseX, y, dir, seed, flower) {
    const colA = PIPE_COLORS.leaf;
    const colB = PIPE_COLORS.leafLight;
    const colC = '#57c777';
    ctx.save();
    ctx.strokeStyle = PIPE_COLORS.leafDark;
    ctx.lineWidth = 2.2 * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(baseX, y);
    ctx.quadraticCurveTo(baseX + dir * 7 * u, y - 3 * u, baseX + dir * 11 * u, y - 8 * u);
    ctx.stroke();
    ctx.restore();

    const a0 = dir > 0 ? -1.15 : Math.PI + 1.15;
    const a1 = dir > 0 ? -0.56 : Math.PI + 0.56;
    const a2 = dir > 0 ? 0.06 : Math.PI - 0.06;
    drawLeaf(baseX + dir * 2 * u, y - 1 * u, 14 * u, 5.2 * u, a0, colB, 'rgba(20,80,55,0.5)');
    drawLeaf(baseX + dir * 4 * u, y - 3 * u, 16 * u, 5.8 * u, a1, colA, 'rgba(20,80,55,0.5)');
    drawLeaf(baseX + dir * 1 * u, y + 1.5 * u, 12 * u, 4.6 * u, a2, colC, 'rgba(20,80,55,0.5)');

    if (flower) {
      const fx = baseX + dir * 12 * u;
      const fy = y - 9 * u;
      for (let i = 0; i < 5; i++) {
        const a = (i * TAU) / 5 + hash(seed) * TAU;
        fillCircle(fx + Math.cos(a) * 2.7 * u, fy + Math.sin(a) * 2.7 * u, 1.9 * u, '#fff0a8');
      }
      fillCircle(fx, fy, 1.7 * u, '#ffb43b');
    }
  }

  function drawPipeFoliage(p) {
    const x = p.x;
    const w = pw();
    const ch = capH();
    const seed = p.seed;
    const left = hash(seed * 3.7) > 0.5;
    const topStart = p.gapTop - ch;
    const firstSide = left ? -1 : 1;

    const y1 = topStart - 16 * u;
    if (y1 > 34 * u) {
      drawClutch(firstSide > 0 ? x + w : x, y1, firstSide, seed, hash(seed * 11.3) > 0.45);
    }
    const y2 = topStart - 48 * u - hash(seed * 5.1) * 26 * u;
    if (y2 > 38 * u) {
      drawClutch(firstSide > 0 ? x : x + w, y2, -firstSide, seed + 3, false);
    }

    const bStart = p.gapBottom + ch;
    const by1 = bStart + 17 * u;
    if (by1 < groundY - 14 * u) {
      drawClutch(-firstSide > 0 ? x + w : x, by1, -firstSide, seed + 5, hash(seed * 13.1) > 0.5);
    }
    const by2 = by1 + 34 * u + hash(seed * 7.3) * 20 * u;
    if (by2 < groundY - 12 * u) {
      drawClutch(firstSide > 0 ? x + w : x, by2, firstSide, seed + 8, false);
    }
    if (groundY - bStart > 28 * u) {
      const side = hash(seed * 9.1) > 0.5 ? 1 : -1;
      drawClutch(side > 0 ? x + w : x, groundY - 9 * u, side, seed + 12, false);
    }
  }

  function drawPipePair(p) {
    const x = p.x;
    const w = pw();
    const co = capOver();
    const ch = capH();
    const topCapTop = p.gapTop - ch;

    // top pipe
    drawPipeShaft(x, -24 * u, w, topCapTop + 6 * u + 24 * u);
    // bottom pipe rises out of the turf
    const botShaftTop = p.gapBottom + ch - 6 * u;
    drawPipeShaft(x, botShaftTop, w, groundY - botShaftTop + 8 * u);

    // caps drawn after shafts so the seams disappear
    drawPipeCap(x - co, topCapTop, w + co * 2, ch, true);
    drawPipeCap(x - co, p.gapBottom, w + co * 2, ch, false);

    drawPipeFoliage(p);
  }

  /* ------------------------------------------------------------------------
     Ambient motes: pollen by day, fireflies at night
     ------------------------------------------------------------------------ */

  function drawAmbient(p) {
    for (const m of MOTES) {
      const x = ((m.x * W - worldScroll * 0.22 - bgTime * 4 * u * m.sp) % W + W) % W;
      const y = groundY * (0.25 + 0.62 * m.y) + Math.sin(bgTime * 0.7 + m.p) * 8 * u;
      const tw = 0.5 + 0.5 * Math.sin(bgTime * 1.6 + m.p);
      if (p.night > 0.55) {
        const a = clamp(p.night, 0, 1) * tw;
        fillCircle(x, y, (6 + m.s * 3) * u, rgb([235, 255, 170], 0.13 * a));
        fillCircle(x, y, (1.6 + m.s * 0.9) * u, rgb([252, 255, 210], 0.82 * a));
      } else {
        const a = (1 - p.night) * tw * 0.66;
        const col = mix(p.sunCore, WHITE, 0.4);
        fillCircle(x, y, (3 + m.s * 3) * u, rgb(col, 0.1 * a));
        fillCircle(x, y, (0.9 + m.s * 1.2) * u, rgb(col, 0.62 * a));
      }
    }
  }

  /* ------------------------------------------------------------------------
     Particle rendering
     ------------------------------------------------------------------------ */

  function drawParticles(layer) {
    for (const p of particles) {
      if (p.layer !== layer) continue;
      const f = clamp(p.life / p.maxLife, 0, 1);
      if (p.type === 'puff') {
        ctx.save();
        ctx.globalAlpha = f * (p.alpha === undefined ? 0.5 : p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size), 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (p.type === 'feather') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.globalAlpha = clamp(f * 1.4, 0, 1);
        leafPath(p.size * 1.9, p.size * 0.74);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(60,34,18,0.45)';
        ctx.lineWidth = 1.2 * u;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p.size * 0.25, 0);
        ctx.lineTo(p.size * 1.55, 0);
        ctx.stroke();
        ctx.restore();
      } else if (p.type === 'spark') {
        const alpha = clamp(f * 1.5, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha * 0.2;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.55, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = alpha;
        starPath(p.x, p.y, p.size, p.size * 0.28, 4, (p.rot || 0) - Math.PI / 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.restore();
      } else if (p.type === 'ring') {
        ctx.save();
        ctx.globalAlpha = f * f * 0.85;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.width * (0.45 + f * 0.55);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size), 0, TAU);
        ctx.stroke();
        ctx.restore();
      } else if (p.type === 'text') {
        ctx.save();
        ctx.globalAlpha = clamp(f * 1.8, 0, 1);
        ctx.font = '400 ' + Math.round(p.size) + 'px "Lilita One", "Arial Black", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#1e2b4a';
        ctx.lineWidth = Math.max(4, p.size * 0.24);
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = '#fff7df';
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      } else if (p.type === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        const squash = Math.max(0.24, Math.abs(Math.cos(p.flip || 0)));
        ctx.scale(1, squash);
        ctx.globalAlpha = clamp(f * 2.6, 0, 1);
        ctx.fillStyle = p.color;
        roundRectPath(-p.w / 2, -p.h / 2, p.w, p.h, Math.min(p.w, p.h) * 0.24);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /* ------------------------------------------------------------------------
     The bird
     ------------------------------------------------------------------------ */

  function smoothPolyline(c, pts) {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = (pts[i][0] + pts[i + 1][0]) / 2;
      const yc = (pts[i][1] + pts[i + 1][1]) / 2;
      c.quadraticCurveTo(pts[i][0], pts[i][1], xc, yc);
    }
    const last = pts[pts.length - 1];
    c.lineTo(last[0], last[1]);
  }

  function paintScarfTails(c, ch, t, vy, by, rot, scale, anchorX) {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const neckX = anchorX + (cos * -13 - sin * -5) * scale;
    const neckY = by + (sin * -13 + cos * -5) * scale;
    const speedFactor = 0.65 + 0.35 * Math.min(1, Math.abs(vy) / (480 * scale));
    const wind = clamp(vy / (900 * scale), -0.7, 0.9);

    for (let s = 0; s < 2; s++) {
      const pts = [];
      const n = 6;
      const len = (32 + s * 9) * scale;
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const px = neckX - k * len + Math.sin(t * 8.2 - k * 4.3 + s * 1.7) * k * 3.0 * scale * (1 + s * 0.3);
        const py = neckY + (s === 0 ? -1.5 : 3.2) * scale + k * (s === 0 ? -3.2 : 5.2) * scale +
          Math.sin(t * (7.7 - s * 0.5) - k * 4.7 + s * 2.2 + 0.8) * (2.3 + k * 5.4) * scale * speedFactor +
          wind * (3 + k * 10) * scale;
        pts.push([px, py]);
      }
      smoothPolyline(c, pts);
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.strokeStyle = ch.scarfInk;
      c.lineWidth = 8.8 * scale;
      c.stroke();
      smoothPolyline(c, pts);
      c.strokeStyle = ch.scarf[s];
      c.lineWidth = 5.0 * scale;
      c.stroke();
    }
  }

  function paintWing(c, ch, angle) {
    c.save();
    c.translate(-4, 2);
    c.rotate(angle);
    c.beginPath();
    c.moveTo(2, -3);
    c.bezierCurveTo(-2, -11, -16, -10, -20, -3);
    c.bezierCurveTo(-24, 3, -16, 9, -5, 8);
    c.bezierCurveTo(0, 8, 3, 5, 3, 1);
    c.closePath();
    const g = c.createLinearGradient(-20, -8, 2, 8);
    g.addColorStop(0, ch.wing[0]);
    g.addColorStop(0.55, ch.wing[1]);
    g.addColorStop(1, ch.wing[2]);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = ch.ink;
    c.lineWidth = 2.6;
    c.lineJoin = 'round';
    c.stroke();
    c.beginPath();
    c.moveTo(-3, 3);
    c.quadraticCurveTo(-9, 6, -15, 3);
    c.strokeStyle = ch.wingLine;
    c.lineWidth = 1.6;
    c.lineCap = 'round';
    c.stroke();
    if (ch.wingBars) {
      c.beginPath();
      c.moveTo(-14.6, -2.6);
      c.quadraticCurveTo(-9.2, -5.6, -3.6, -3.8);
      c.moveTo(-13.2, 1.6);
      c.quadraticCurveTo(-8, -1.0, -2.2, 0.8);
      c.strokeStyle = ch.wingBars;
      c.lineWidth = 1.9;
      c.lineCap = 'round';
      c.stroke();
    }
    c.restore();
  }

  function paintCrest(c, ch) {
    const g = c.createLinearGradient(0, -33, 0, -13);
    g.addColorStop(0, ch.crest[0]);
    g.addColorStop(1, ch.crest[1]);
    c.beginPath();
    if (ch.crestStyle === 'spiky') {
      c.moveTo(-9, -12.5);
      c.quadraticCurveTo(-12.5, -21, -16.5, -27.5);
      c.quadraticCurveTo(-8.5, -23, -4.8, -17.2);
      c.quadraticCurveTo(-5.2, -27, -2.6, -34.5);
      c.quadraticCurveTo(2.6, -26.8, 3.8, -18.2);
      c.quadraticCurveTo(7.8, -25.4, 12.2, -29.6);
      c.quadraticCurveTo(11.4, -21.6, 8, -13.5);
    } else {
      c.moveTo(-4, -15);
      c.bezierCurveTo(-7, -21, -3, -24, -1, -18);
      c.bezierCurveTo(0, -25, 5, -24, 4, -17);
      c.bezierCurveTo(7, -22, 11, -20, 8, -14);
    }
    c.closePath();
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = ch.ink;
    c.lineWidth = 2.3;
    c.lineJoin = 'round';
    c.stroke();
  }

  function paintBird(c, ch, opts) {
    const { x, y, rot, vy, wingKick, t, state: animState, scale } = opts;
    const INK = ch.ink;

    // World-space scarf tails always trail behind the little aviator.
    paintScarfTails(c, ch, t, vy, y, rot, scale, x);

    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(scale * (1 + wingKick * 0.05), scale * (1 - wingKick * 0.045));

    // tail feathers
    c.save();
    c.translate(-15, -1);
    for (const [ang, col] of [[-0.36, ch.tail[0]], [0.24, ch.tail[1]]]) {
      c.save();
      c.rotate(ang);
      c.beginPath();
      c.ellipse(-8, -1, 9, 4.5, 0, 0, TAU);
      c.fillStyle = col;
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2.4;
      c.stroke();
      c.restore();
    }
    c.restore();

    // chubby body
    const bodyGrad = c.createRadialGradient(-6, -8, 2, 0, 0, 26);
    bodyGrad.addColorStop(0, ch.body[0]);
    bodyGrad.addColorStop(0.45, ch.body[1]);
    bodyGrad.addColorStop(1, ch.body[2]);
    c.beginPath();
    c.ellipse(0, 0, 21.5, 18, 0, 0, TAU);
    c.fillStyle = bodyGrad;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.8;
    c.stroke();

    // cool face patch for the blue jay
    if (ch.facePatch) {
      c.beginPath();
      c.ellipse(7.2, -2.2, 11.2, 10.0, -0.08, 0, TAU);
      c.fillStyle = 'rgba(244,252,255,0.8)';
      c.fill();
    }

    // cream belly and rosy cheek
    c.beginPath();
    c.ellipse(3, 7.5, 12.5, 8.3, -0.08, 0, TAU);
    c.fillStyle = ch.belly;
    c.fill();
    c.beginPath();
    c.ellipse(6.4, 4.6, 3.4, 2.3, 0.2, 0, TAU);
    c.fillStyle = ch.cheek;
    c.fill();

    // flapping wing
    const idleFlap = Math.sin(t * (animState === 'ready' ? 7.4 : 8.6)) * (animState === 'dying' ? 0.2 : 0.34);
    const wingAngle = -0.95 * wingKick + idleFlap * (1 - wingKick * 0.8);
    paintWing(c, ch, wingAngle);

    paintCrest(c, ch);

    // big expressive eye
    const dizzy = animState === 'dying' || animState === 'gameover';
    c.beginPath();
    c.arc(9.6, -6.2, 7.0, 0, TAU);
    c.fillStyle = ch.eyeWhite;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.2;
    c.stroke();
    if (dizzy) {
      c.strokeStyle = INK;
      c.lineWidth = 2.3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(6.4, -9.4); c.lineTo(12.8, -3.0);
      c.moveTo(12.8, -9.4); c.lineTo(6.4, -3.0);
      c.stroke();
    } else {
      const pupilY = animState === 'playing' ? clamp(vy / (1500 * scale), -1.2, 1.2) : 0;
      c.beginPath();
      c.arc(10.7, -6.2 + pupilY, 3.25, 0, TAU);
      c.fillStyle = '#231a22';
      c.fill();
      c.beginPath();
      c.arc(11.8, -7.35 + pupilY, 1.15, 0, TAU);
      c.fillStyle = '#ffffff';
      c.fill();
    }

    // beak (opens a little as the bird flaps)
    const open = dizzy ? 0.35 : animState === 'playing' ? clamp(wingKick, 0, 1) : 0.1;
    c.save();
    c.translate(16.5, 4.6);
    c.rotate(open * 0.32);
    c.translate(-16.5, -4.6);
    c.beginPath();
    c.moveTo(15.5, 4.2);
    c.quadraticCurveTo(21.5, 5.0, 27.2, 4.4);
    c.quadraticCurveTo(25.6, 8.8, 18.5, 10.0);
    c.quadraticCurveTo(16.0, 9.4, 15.0, 6.4);
    c.closePath();
    c.fillStyle = ch.beakLower;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.4;
    c.lineJoin = 'round';
    c.stroke();
    c.restore();

    const beakGrad = c.createLinearGradient(16, -2, 30, 5);
    beakGrad.addColorStop(0, ch.beakUpper[0]);
    beakGrad.addColorStop(1, ch.beakUpper[1]);
    c.beginPath();
    c.moveTo(15, -2.4);
    c.quadraticCurveTo(24, -1.8, 31, 1.6);
    c.quadraticCurveTo(32.2, 2.6, 30.4, 4.1);
    c.quadraticCurveTo(23, 5.5, 15.5, 4.6);
    c.closePath();
    c.fillStyle = beakGrad;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.6;
    c.lineJoin = 'round';
    c.stroke();
    c.beginPath();
    c.moveTo(20, -0.8);
    c.quadraticCurveTo(24, 0, 27.2, 1.2);
    c.strokeStyle = ch.beakHighlight;
    c.lineWidth = 1.4;
    c.lineCap = 'round';
    c.stroke();

    // scarf knot on the neck
    c.save();
    c.translate(-14.2, -5.2);
    c.rotate(-0.32);
    c.beginPath();
    c.ellipse(0, 0, 5.6, 4.6, 0, 0, TAU);
    c.fillStyle = ch.scarfKnot;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.4;
    c.stroke();
    c.beginPath();
    c.moveTo(-2.4, -1.6);
    c.quadraticCurveTo(-0.4, -2.6, 1.8, -1.8);
    c.strokeStyle = ch.scarfKnotHi;
    c.lineWidth = 1.3;
    c.lineCap = 'round';
    c.stroke();
    c.restore();

    c.restore();
  }

  function drawBird() {
    let by = bird.y;
    if (state === 'ready') by = birdBaseY() + Math.sin(bgTime * 2.6) * 7 * u;
    const vy = state === 'playing' || state === 'dying' ? bird.vy : 0;
    paintBird(ctx, currentCharacter(), {
      x: birdX, y: by, rot: bird.rot, vy, wingKick: bird.wingKick,
      t: bgTime, state, scale: u
    });
  }

  function paintCharacterAvatar(canvasEl, ch) {
    const c = canvasEl.getContext('2d');
    if (!c) return;
    const size = canvasEl.width;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, size, size);
    paintBird(c, ch, {
      x: size * 0.633,
      y: size * 0.58,
      rot: -0.08,
      vy: 0,
      wingKick: 0.32,
      t: 1.35,
      state: 'ready',
      scale: size / 98
    });
  }

  function paintCharacterAvatars() {
    for (const canvasEl of dom.charAvatars) {
      const ch = CHARACTERS.find((item) => item.id === canvasEl.dataset.char) || CHARACTERS[0];
      paintCharacterAvatar(canvasEl, ch);
    }
  }

  /* ------------------------------------------------------------------------
     Frame composition
     ------------------------------------------------------------------------ */

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const p = currentPalette();

    drawSky(p);
    drawStars(p);
    drawSun(p);
    drawSkyBirds(p);
    drawClouds(p);
    drawBackdrop(p);

    let shx = 0;
    let shy = 0;
    if (shake > 0.05 && state !== 'paused') {
      shx = rand(-shake, shake);
      shy = rand(-shake, shake);
    }

    ctx.save();
    ctx.translate(shx, shy);
    drawGround(p);
    for (const pipe of pipes) drawPipeShadow(pipe);
    for (const pipe of pipes) drawPipePair(pipe);
    drawParticles('back');
    drawBird();
    drawParticles('front');
    ctx.restore();

    drawAmbient(p);

    if (hitFlash > 0.01) {
      ctx.fillStyle = 'rgba(255,246,224,' + (hitFlash * 0.42).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function updateVisual(dt) {
    if (state === 'ready') {
      worldScroll += BASE.idleSpeed * u * dt;
    }
    if (state === 'paused') return;

    bird.wingKick = Math.max(0, bird.wingKick - dt * 5.2);
    if (shake > 0) shake = Math.max(0, shake - dt * 46 * u);
    if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt * 3.6);

    if (state !== 'gameover') {
      let target;
      if (state === 'ready') {
        target = -0.07 + Math.sin(bgTime * 2.4) * 0.035;
      } else if (state === 'playing') {
        target = clamp(bird.vy / (620 * u), -0.48, 1.12);
      } else {
        target = 1.34;
      }
      const rate = state === 'playing' && bird.vy < 0 ? 14 : 7.2;
      bird.rot += (target - bird.rot) * (1 - Math.exp(-rate * dt));
    }

    updateParticles(dt);
  }

  let lastTime = 0;
  let accumulator = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05);

    if (state !== 'paused') bgTime += dt;

    if (state === 'playing' || state === 'dying') {
      accumulator += dt;
      let guard = 0;
      while (accumulator >= FIXED_STEP && guard < 12 && (state === 'playing' || state === 'dying')) {
        step(FIXED_STEP);
        accumulator -= FIXED_STEP;
        guard += 1;
      }
      if (guard >= 12 || (state !== 'playing' && state !== 'dying')) accumulator = 0;
    } else {
      accumulator = 0;
    }

    updateVisual(dt);
    render();
  }

  /* ------------------------------------------------------------------------
     Input
     ------------------------------------------------------------------------ */

  function onKeyDown(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const code = e.code;
    const active = document.activeElement;
    const onControl = !!active && (active.tagName === 'BUTTON' || active.tagName === 'A' || active.tagName === 'INPUT');

    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      if (onControl) return; // let Space activate a focused button natively
      if (state === 'paused') { e.preventDefault(); resumeGame(); return; }
      if (state === 'dying') { e.preventDefault(); return; }
      e.preventDefault();
      primaryAction();
      return;
    }

    if (code === 'Enter') {
      if (onControl) return;
      if (state === 'ready' || state === 'gameover' || state === 'paused') {
        e.preventDefault();
        primaryAction();
      }
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      if (state === 'playing') {
        e.preventDefault();
        pauseGame();
      } else if (state === 'paused') {
        e.preventDefault();
        resumeGame();
      }
      return;
    }

    if (code === 'KeyM') {
      e.preventDefault();
      toggleMute();
      return;
    }

    if (code === 'KeyC') {
      if (state === 'ready' || state === 'gameover') {
        e.preventDefault();
        selectCharacter(selectedCharacter + 1);
      }
      return;
    }

    if (code === 'KeyR') {
      if (state === 'gameover' || state === 'paused') {
        e.preventDefault();
        Sound.ensure();
        startGame();
      }
    }
  }

  function onPointerDown(e) {
    if (typeof e.button === 'number' && e.button !== 0) return;
    if (state === 'paused') return;
    e.preventDefault();
    Sound.ensure();
    primaryAction();
  }

  function bindEvents() {
    window.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('resize', handleResize);

    dom.playBtn.addEventListener('click', () => { Sound.ensure(); startGame(); });
    for (const chip of dom.charChips) {
      chip.addEventListener('click', () => {
        Sound.ensure();
        const index = CHARACTERS.findIndex((ch) => ch.id === chip.dataset.char);
        if (index >= 0) selectCharacter(index);
        chip.blur();
      });
    }
    dom.retryBtn.addEventListener('click', () => { Sound.ensure(); startGame(); });
    dom.homeBtn.addEventListener('click', () => { Sound.click(); goHome(); });
    dom.pauseBtn.addEventListener('click', () => { Sound.ensure(); Sound.click(); pauseGame(); });
    dom.resumeBtn.addEventListener('click', () => { Sound.ensure(); Sound.click(); resumeGame(); });
    dom.restartFromPause.addEventListener('click', () => { Sound.ensure(); startGame(); });
    dom.homeFromPause.addEventListener('click', () => { Sound.click(); goHome(); });
    dom.soundBtn.addEventListener('click', () => { toggleMute(); dom.soundBtn.blur(); });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state === 'playing') pauseGame();
    });
    window.addEventListener('blur', () => {
      if (state === 'playing') pauseGame();
    });
  }

  /* ------------------------------------------------------------------------
     Tiny read-only debug surface (handy for automated play-testing)
     ------------------------------------------------------------------------ */

  window.__flappy = {
    getState() {
      return {
        state, score, best, isNewBest, muted,
        character: currentCharacter().id,
        characterIndex: selectedCharacter,
        characters: CHARACTERS.map((ch) => ch.id),
        W, H, u, groundY, groundH, birdX,
        bird: { x: birdX, y: bird.y, vy: bird.vy, rot: bird.rot, grounded: bird.grounded },
        pipes: pipes.map((p) => ({ x: p.x, gapTop: p.gapTop, gapBottom: p.gapBottom, gapH: p.gapH, scored: p.scored })),
        pipeW: pw(), capOver: capOver(), capH: capH(), colR: colR(),
        speed: speedNow(), spacing: spacingNow(),
        palette: currentPalette().name,
        particles: particles.length
      };
    }
  };

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */

  function init() {
    dom.body.dataset.muted = String(muted);
    dom.soundBtn.setAttribute('aria-pressed', String(muted));
    dom.soundBtn.setAttribute('aria-label', muted ? 'Unmute sound (M)' : 'Mute sound (M)');
    dom.soundBtn.title = muted ? 'Sound muted (M)' : 'Sound on (M)';
    syncCharacterUI();
    paintCharacterAvatars();
    syncBestUI();
    dom.finalBest.textContent = String(best);
    setChapterLabel(0);
    syncBodyState();
    handleResize();
    resetBird();
    bindEvents();
    lastTime = performance.now();
    requestAnimationFrame(frame);
  }

  init();
})();
