/**
 * web-cat-play — Immersive Cat Petting Simulator
 *
 * Audio Policy:
 * 100% real recorded cat audio files via native HTML5 HTMLAudioElement.
 * Strictly zero Web Audio API synthesis.
 */

const MEOW_CLIPS = [
  'audio/cat-meow-1.mp3',
  'audio/cat-meow-2.mp3',
  'audio/cat-meow-3.mp3',
  'audio/cat-meow-4.mp3',
];

const PURR_CLIPS = [
  'audio/purr-1.mp3',
  'audio/purr-2.mp3',
  'audio/purr-3.mp3',
];

const PLACECATS_GALLERY = [
  'millie', 'neo', 'bella', 'poppy', 'louie', 'millie_neo', 'neo_banana', 'neo_2',
];

// ============================================================================
// 1. Real Recorded Cat Audio Controller (Native HTMLAudioElement Only)
// ============================================================================
class CatAudioEngine {
  constructor() {
    this.enabled = true;
    this.unlocked = false;
    this.warmed = false;
    this.lastMeowIdx = -1;

    this.meows = MEOW_CLIPS.map((src) => {
      const el = new Audio();
      el.preload = 'none';
      el.dataset.src = src;
      return el;
    });

    this.purrs = PURR_CLIPS.map((src) => {
      const el = new Audio();
      el.preload = 'none';
      el.dataset.src = src;
      el.loop = true;
      el.volume = 0;
      return el;
    });

    this.activePurrIdx = 0;
    this.purrTargetVol = 0;
    this.purrCurrentVol = 0;
    this.lastMeowTime = 0;

    this._fadeLoop = this._fadeLoop.bind(this);
    requestAnimationFrame(this._fadeLoop);
  }

  warmUp() {
    if (this.warmed) return;
    this.warmed = true;
    [...this.meows, ...this.purrs].forEach((el) => {
      if (!el.src) {
        el.src = el.dataset.src;
        el.preload = 'auto';
        el.load();
      }
    });
  }

  unlock() {
    this.warmUp();
    if (this.unlocked) return;
    this.unlocked = true;
    const purr = this.purrs[this.activePurrIdx];
    if (purr && purr.paused) {
      purr.volume = 0;
      purr.play().then(() => {
        if (this.purrTargetVol === 0) purr.pause();
      }).catch(() => {});
    }
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (!flag) {
      this.purrTargetVol = 0;
      this.purrCurrentVol = 0;
      this.purrs.forEach((p) => {
        p.volume = 0;
        p.pause();
      });
      this.meows.forEach((m) => {
        m.pause();
        m.currentTime = 0;
      });
    }
  }

  selectRandomPurrVoice() {
    const prev = this.purrs[this.activePurrIdx];
    if (prev && !prev.paused) {
      prev.pause();
      prev.volume = 0;
    }
    this.purrCurrentVol = 0;
    this.purrTargetVol = 0;
    this.activePurrIdx = Math.floor(Math.random() * this.purrs.length);
  }

  playMeow(volume = 0.82) {
    if (!this.enabled) return;
    this.warmUp();
    const now = performance.now();
    if (now - this.lastMeowTime < 260) return;
    this.lastMeowTime = now;

    let idx = Math.floor(Math.random() * this.meows.length);
    if (idx === this.lastMeowIdx && this.meows.length > 1) {
      idx = (idx + 1) % this.meows.length;
    }
    this.lastMeowIdx = idx;

    const base = this.meows[idx];
    const clip = base.cloneNode(true);
    clip.volume = Math.min(1, Math.max(0.15, volume));
    clip.play().catch(() => {});
  }

  setPurr(targetVolume) {
    if (!this.enabled) {
      this.purrTargetVol = 0;
      return;
    }
    this.warmUp();
    const clamped = Math.min(0.92, Math.max(0, targetVolume));
    this.purrTargetVol = clamped;
    const purr = this.purrs[this.activePurrIdx];
    if (clamped > 0 && purr.paused) {
      purr.volume = Math.max(0.01, this.purrCurrentVol);
      purr.play().catch(() => {});
    }
  }

  stopPurr() {
    this.purrTargetVol = 0;
  }

  _fadeLoop() {
    const purr = this.purrs[this.activePurrIdx];
    if (purr && purr.src) {
      const diff = this.purrTargetVol - this.purrCurrentVol;
      if (Math.abs(diff) > 0.004) {
        const rate = diff > 0 ? 0.08 : 0.045;
        this.purrCurrentVol += diff * rate;
        purr.volume = Math.min(1, Math.max(0, this.purrCurrentVol));
      } else {
        this.purrCurrentVol = this.purrTargetVol;
        purr.volume = Math.min(1, Math.max(0, this.purrCurrentVol));
        if (this.purrTargetVol === 0 && !purr.paused) {
          purr.pause();
        }
      }
    }
    requestAnimationFrame(this._fadeLoop);
  }
}

// ============================================================================
// 2. High-Speed Multi-Source Cat Fetcher (5 Sources + Batch Pool + Decode Queue)
// ============================================================================
class CatMediaFetcher {
  constructor() {
    this.mode = 'photo';
    this.pools = { photo: [], motion: [] };
    this.readyQueue = { photo: [], motion: [] };
    this.seenUrls = new Set();
    this.fetching = { photo: false, motion: false };
    this.preloadAhead = 3;
    this.wikiOffset = Math.floor(Math.random() * 120);
    this.inatPage = 1 + Math.floor(Math.random() * 40);
    this.cataasSkip = Math.floor(Math.random() * 80);
    this.cataasGifSkip = Math.floor(Math.random() * 40);
  }

  _shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  _fetchJson(url, timeoutMs = 6000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    return fetch(url, { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .finally(() => clearTimeout(t));
  }

  async _batchTheCatAPI(gifOnly = false) {
    const url = gifOnly
      ? 'https://api.thecatapi.com/v1/images/search?mime_types=gif&limit=10'
      : 'https://api.thecatapi.com/v1/images/search?limit=10';
    const data = await this._fetchJson(url, 5000);
    if (!Array.isArray(data)) return [];
    return data
      .filter((x) => x?.url)
      .map((x) => ({ url: x.url, source: 'TheCatAPI' }));
  }

  async _batchCataas(gifOnly = false) {
    const skip = gifOnly ? this.cataasGifSkip : this.cataasSkip;
    if (gifOnly) this.cataasGifSkip = (this.cataasGifSkip + 12) % 180;
    else this.cataasSkip = (this.cataasSkip + 12) % 500;

    const url = gifOnly
      ? `https://cataas.com/api/cats?tags=gif&limit=12&skip=${skip}`
      : `https://cataas.com/api/cats?limit=12&skip=${skip}`;
    const data = await this._fetchJson(url, 5500);
    if (!Array.isArray(data)) return [];
    return data
      .filter((x) => x?.id || x?._id)
      .map((x) => {
        const id = x.id || x._id;
        return {
          url: gifOnly
            ? `https://cataas.com/cat/${id}`
            : `https://cataas.com/cat/${id}?width=800`,
          source: 'CATAAS',
        };
      });
  }

  async _batchWikimedia() {
    const offset = this.wikiOffset;
    this.wikiOffset = (this.wikiOffset + 12) % 300;
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&generator=search' +
      `&gsrsearch=${encodeURIComponent('filetype:bitmap domestic cat portrait')}` +
      `&gsrnamespace=6&gsrlimit=12&gsroffset=${offset}` +
      '&prop=imageinfo&iiprop=url|mime&iiurlwidth=900&format=json&origin=*';
    const data = await this._fetchJson(url, 5500);
    const pages = Object.values(data?.query?.pages || {});
    return pages
      .map((p) => p?.imageinfo?.[0])
      .filter((ii) => ii && /^image\/(jpeg|png|webp)$/i.test(ii.mime || '') && (ii.thumburl || ii.url))
      .map((ii) => ({ url: ii.thumburl || ii.url, source: 'Wikimedia' }));
  }

  async _batchINaturalist() {
    const page = this.inatPage;
    this.inatPage = 1 + ((this.inatPage + 1) % 80);
    const url = `https://api.inaturalist.org/v1/observations?taxon_id=118552&photos=true&quality_grade=research&per_page=14&page=${page}`;
    const data = await this._fetchJson(url, 7500);
    const results = data?.results || [];
    const items = [];
    for (const obs of results) {
      const photoUrl = obs?.photos?.[0]?.url;
      if (photoUrl) {
        items.push({
          url: photoUrl.replace('/square.', '/medium.'),
          source: 'iNaturalist',
        });
      }
    }
    return items;
  }

  _batchPlacecats() {
    const picks = this._shuffle([...PLACECATS_GALLERY]).slice(0, 4);
    const sizes = [[800, 600], [820, 620], [760, 640], [840, 600]];
    return picks.map((name, idx) => {
      const [w, h] = sizes[idx % sizes.length];
      return {
        url: `https://placecats.com/${name}/${w}/${h}`,
        source: 'Placecats',
      };
    });
  }

  _enqueuePool(mode, items) {
    const fresh = [];
    for (const item of items) {
      if (!item?.url || this.seenUrls.has(item.url)) continue;
      this.seenUrls.add(item.url);
      fresh.push(item);
    }
    if (!fresh.length) return;
    const pool = this.pools[mode];
    this._shuffle(fresh);
    for (const item of fresh) {
      const pos = Math.floor(Math.random() * (pool.length + 1));
      pool.splice(pos, 0, item);
    }
  }

  async _refillPool(mode, raceFirst = false) {
    if (this.fetching[mode] && !raceFirst) return;
    this.fetching[mode] = true;

    const tasks = mode === 'motion'
      ? [
          this._batchCataas(true).then((items) => this._enqueuePool('motion', items)),
          this._batchTheCatAPI(true).then((items) => this._enqueuePool('motion', items)),
        ]
      : [
          this._batchTheCatAPI(false).then((items) => this._enqueuePool('photo', items)),
          this._batchCataas(false).then((items) => this._enqueuePool('photo', items)),
          this._batchWikimedia().then((items) => this._enqueuePool('photo', items)),
          this._batchINaturalist().then((items) => this._enqueuePool('photo', items)).catch(() => {}),
        ];

    if (mode === 'photo' && this.pools.photo.length < 2) {
      this._enqueuePool('photo', this._batchPlacecats());
    }

    if (raceFirst) {
      try {
        await Promise.any(tasks.map((p) => p.then(() => {
          if (!this.pools[mode].length) throw new Error('empty');
        })));
      } catch {}
      Promise.allSettled(tasks).finally(() => {
        this.fetching[mode] = false;
        this._fillReadyQueue(mode);
      });
    } else {
      await Promise.allSettled(tasks);
      this.fetching[mode] = false;
      this._fillReadyQueue(mode);
    }
  }

  _preloadAndDecode(item) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      const timer = setTimeout(() => reject(new Error('Image timeout')), 7000);
      img.onload = () => {
        clearTimeout(timer);
        if (typeof img.decode === 'function') {
          img.decode().then(() => resolve(item)).catch(() => resolve(item));
        } else {
          resolve(item);
        }
      };
      img.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Image error'));
      };
      img.src = item.url;
    });
  }

  _fillReadyQueue(mode) {
    const queue = this.readyQueue[mode];
    const pool = this.pools[mode];
    let launched = 0;
    while (queue.length + launched < this.preloadAhead && pool.length > 0 && launched < 2) {
      const candidate = pool.shift();
      launched++;
      this._preloadAndDecode(candidate)
        .then((decoded) => {
          if (this.readyQueue[mode].length < this.preloadAhead + 2) {
            this.readyQueue[mode].push(decoded);
          }
        })
        .catch(() => {
          if (this.pools[mode].length > 0) this._fillReadyQueue(mode);
        });
    }
    if (pool.length <= 4 && !this.fetching[mode]) {
      this._refillPool(mode, false);
    }
  }

  async next(mode = this.mode) {
    this.mode = mode;

    if (this.readyQueue[mode].length > 0) {
      const ready = this.readyQueue[mode].shift();
      this._fillReadyQueue(mode);
      if (this.pools[mode].length < 5) this._refillPool(mode, false);
      return ready;
    }

    if (this.pools[mode].length === 0) {
      await this._refillPool(mode, true);
    }

    while (this.pools[mode].length > 0) {
      const batch = this.pools[mode].splice(0, Math.min(2, this.pools[mode].length));
      try {
        const winner = await Promise.any(batch.map((it) => this._preloadAndDecode(it)));
        this._fillReadyQueue(mode);
        if (this.pools[mode].length < 5) this._refillPool(mode, false);
        return winner;
      } catch {}
    }

    return {
      url: mode === 'motion'
        ? `https://cataas.com/cat/gif?_=${Date.now()}`
        : `https://cataas.com/cat?width=800&_=${Date.now()}`,
      source: 'CATAAS',
    };
  }
}

// ============================================================================
// 3. Expressive Visual Feedback Canvas (Warm Trails, Purr Ripples, Particles)
// ============================================================================
class InteractionCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.ripples = [];
    this.trail = [];
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.resize();
    window.addEventListener('resize', () => this.resize());

    this._render = this._render.bind(this);
    requestAnimationFrame(this._render);
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  addRipple(x, y, maxRadius = 86, color = 'rgba(255, 198, 148, 0.55)') {
    this.ripples.push({
      x, y, r: 10, maxR: maxRadius, alpha: 0.72, color, speed: 2.2,
    });
  }

  addPurrWave(x, y) {
    this.ripples.push({
      x, y, r: 14, maxR: 130, alpha: 0.52, color: 'rgba(255, 184, 134, 0.45)', speed: 1.35,
    });
  }

  addTrailPoint(x, y) {
    this.trail.push({ x, y, life: 1 });
    if (this.trail.length > 28) this.trail.shift();
  }

  spawnParticles(x, y, count = 6, kind = 'mixed') {
    const palette = ['#ffb59b', '#ffd3a5', '#ff9aa2', '#ffe6b8', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = 0.8 + Math.random() * 1.8;
      const shape = kind === 'heart'
        ? 'heart'
        : (Math.random() < 0.52 ? 'heart' : 'sparkle');
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        size: 5 + Math.random() * 6,
        alpha: 0.95,
        decay: 0.014 + Math.random() * 0.012,
        color: palette[Math.floor(Math.random() * palette.length)],
        shape,
        rot: (Math.random() - 0.5) * 0.5,
      });
    }
  }

  _drawHeart(ctx, x, y, size, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    const s = size * 0.65;
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(-s, -s * 0.45, -s * 1.1, s * 0.8, 0, s * 1.35);
    ctx.bezierCurveTo(s * 1.1, s * 0.8, s, -s * 0.45, 0, s * 0.35);
    ctx.fill();
    ctx.restore();
  }

  _drawSparkle(ctx, x, y, size, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    const s = size * 0.85;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      ctx.lineTo(Math.cos(a + Math.PI / 4) * (s * 0.28), Math.sin(a + Math.PI / 4) * (s * 0.28));
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.trail.length > 1) {
      for (let i = 1; i < this.trail.length; i++) {
        const p0 = this.trail[i - 1];
        const p1 = this.trail[i];
        p0.life -= 0.045;
        if (p0.life <= 0) continue;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = `rgba(255, 206, 166, ${Math.max(0, p0.life * 0.55)})`;
        ctx.lineWidth = Math.max(1.5, p0.life * 10);
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }
      this.trail = this.trail.filter((p) => p.life > 0.02);
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += rp.speed;
      rp.alpha *= 0.955;
      if (rp.r >= rp.maxR || rp.alpha <= 0.02) {
        this.ripples.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = rp.alpha;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy -= 0.012;
      p.alpha -= p.decay;
      if (p.alpha <= 0.02) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      if (p.shape === 'heart') this._drawHeart(ctx, p.x, p.y, p.size, p.rot);
      else this._drawSparkle(ctx, p.x, p.y, p.size, p.rot);
      ctx.restore();
    }

    requestAnimationFrame(this._render);
  }
}

// ============================================================================
// 4. AR / Live Camera Scene Controller
// ============================================================================
class ARCameraController {
  constructor(videoEl, onStateChange) {
    this.videoEl = videoEl;
    this.onStateChange = onStateChange;
    this.stream = null;
    this.active = false;
    this.busy = false;
    this.facingMode = 'environment';
  }

  isSupported() {
    return Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  async start(facingMode = this.facingMode) {
    if (!this.isSupported()) {
      const err = new Error('UNSUPPORTED');
      err.code = 'UNSUPPORTED';
      throw err;
    }
    this.busy = true;
    try {
      this.stop(true);
      this.facingMode = facingMode;

      const constraints = {
        audio: false,
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      };

      try {
        this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (firstErr) {
        if (firstErr?.name === 'NotAllowedError' || firstErr?.name === 'PermissionDeniedError') {
          throw firstErr;
        }
        // Fallback to any available camera (e.g. desktop webcam)
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      }

      this.videoEl.srcObject = this.stream;
      this.videoEl.classList.toggle('is-mirrored', this.facingMode === 'user');
      this.videoEl.hidden = false;
      await this.videoEl.play().catch(() => {});
      this.active = true;
      document.body.classList.add('is-ar-active');
      this.onStateChange(true);
    } finally {
      this.busy = false;
    }
  }

  async flip() {
    if (!this.active || this.busy) return;
    const nextFacing = this.facingMode === 'environment' ? 'user' : 'environment';
    await this.start(nextFacing);
  }

  stop(silent = false) {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.videoEl.srcObject = null;
    this.videoEl.hidden = true;
    this.active = false;
    document.body.classList.remove('is-ar-active');
    if (!silent) this.onStateChange(false);
  }
}

// ============================================================================
// 5. Main App Wiring
// ============================================================================
const dom = {
  root: document.documentElement,
  stage: document.getElementById('stage'),
  arVideo: document.getElementById('arVideo'),
  catViewport: document.getElementById('catViewport'),
  catFrame: document.getElementById('catFrame'),
  catMedia: document.getElementById('catMedia'),
  catLoader: document.getElementById('catLoader'),
  catError: document.getElementById('catError'),
  catAura: document.getElementById('catAura'),
  retryBtn: document.getElementById('retryBtn'),
  fxCanvas: document.getElementById('fxCanvas'),
  gestureHint: document.getElementById('gestureHint'),
  sourceBadge: document.getElementById('sourceBadge'),
  statePill: document.getElementById('statePill'),
  stateText: document.getElementById('stateText'),
  flipCamBtn: document.getElementById('flipCamBtn'),
  resetViewBtn: document.getElementById('resetViewBtn'),
  nextCatBtn: document.getElementById('nextCatBtn'),
  modeBtn: document.getElementById('modeBtn'),
  modeIconPhoto: document.getElementById('modeIconPhoto'),
  modeIconMotion: document.getElementById('modeIconMotion'),
  modeLabel: document.getElementById('modeLabel'),
  arBtn: document.getElementById('arBtn'),
  arLabel: document.getElementById('arLabel'),
  soundBtn: document.getElementById('soundBtn'),
  soundIconOn: document.getElementById('soundIconOn'),
  soundIconOff: document.getElementById('soundIconOff'),
  soundLabel: document.getElementById('soundLabel'),
  themeBtn: document.getElementById('themeBtn'),
  themeIconLight: document.getElementById('themeIconLight'),
  themeIconDark: document.getElementById('themeIconDark'),
  themeLabel: document.getElementById('themeLabel'),
  fullscreenBtn: document.getElementById('fullscreenBtn'),
  fsIconEnter: document.getElementById('fsIconEnter'),
  fsIconExit: document.getElementById('fsIconExit'),
  creditsBtn: document.getElementById('creditsBtn'),
  footerCreditsBtn: document.getElementById('footerCreditsBtn'),
  creditsModal: document.getElementById('creditsModal'),
  closeCreditsBtn: document.getElementById('closeCreditsBtn'),
};

const audio = new CatAudioEngine();
const fetcher = new CatMediaFetcher();
const fx = new InteractionCanvas(dom.fxCanvas);
const ar = new ARCameraController(dom.arVideo, (isActive) => {
  dom.arBtn.classList.toggle('is-active', isActive);
  dom.arBtn.setAttribute('aria-pressed', String(isActive));
  dom.arLabel.textContent = isActive ? 'AR 開' : 'AR';
  dom.flipCamBtn.hidden = !isActive;
});

let isLoadingCat = false;
let hintDismissed = false;
let stateHideTimer = null;

function dismissHint() {
  if (hintDismissed) return;
  hintDismissed = true;
  dom.gestureHint.classList.add('is-dismissed');
}

function showState(label, autoHideMs = 0) {
  clearTimeout(stateHideTimer);
  dom.stateText.textContent = label;
  dom.statePill.hidden = false;
  if (autoHideMs > 0) {
    stateHideTimer = setTimeout(() => {
      dom.statePill.hidden = true;
    }, autoHideMs);
  }
}

function hideState() {
  clearTimeout(stateHideTimer);
  dom.statePill.hidden = true;
}

function setAura(opacity, scale = 1) {
  dom.catAura.style.setProperty('--aura-opacity', String(opacity));
  dom.catAura.style.setProperty('--aura-scale', String(scale));
}

// ============================================================================
// Viewport Transform State (2-Finger Pinch-to-Zoom + 2-Finger Pan + Wheel)
// ============================================================================
const view = {
  scale: 1,
  panX: 0,
  panY: 0,
  minScale: 0.5,
  maxScale: 3.5,
};

function applyViewTransform(animate = false) {
  dom.catViewport.classList.toggle('is-resetting', animate);
  dom.catViewport.style.setProperty('--pan-x', `${view.panX.toFixed(1)}px`);
  dom.catViewport.style.setProperty('--pan-y', `${view.panY.toFixed(1)}px`);
  dom.catViewport.style.setProperty('--zoom-scale', view.scale.toFixed(4));

  const isModified = Math.abs(view.scale - 1) > 0.03 || Math.abs(view.panX) > 6 || Math.abs(view.panY) > 6;
  dom.resetViewBtn.hidden = !isModified;
}

function clampPan() {
  const maxX = Math.max(window.innerWidth * 0.72, window.innerWidth * 0.5 * view.scale);
  const maxY = Math.max(window.innerHeight * 0.72, window.innerHeight * 0.5 * view.scale);
  view.panX = Math.min(maxX, Math.max(-maxX, view.panX));
  view.panY = Math.min(maxY, Math.max(-maxY, view.panY));
}

function resetView(animate = true) {
  view.scale = 1;
  view.panX = 0;
  view.panY = 0;
  applyViewTransform(animate);
}

dom.resetViewBtn.addEventListener('click', () => resetView(true));

// Prevent iOS Safari native page pinch-zoom
['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
  document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
});

// Desktop mouse wheel / trackpad pinch zoom
dom.stage.addEventListener('wheel', (e) => {
  e.preventDefault();
  dismissHint();
  const zoomFactor = e.ctrlKey ? Math.exp(-e.deltaY * 0.01) : Math.exp(-e.deltaY * 0.0022);
  const prevScale = view.scale;
  const nextScale = Math.min(view.maxScale, Math.max(view.minScale, prevScale * zoomFactor));
  if (nextScale === prevScale) return;

  const cx = e.clientX - window.innerWidth / 2;
  const cy = e.clientY - window.innerHeight / 2;
  const ratio = nextScale / prevScale;
  view.panX = cx - (cx - view.panX) * ratio;
  view.panY = cy - (cy - view.panY) * ratio;
  view.scale = nextScale;
  clampPan();
  applyViewTransform(false);
}, { passive: false });

// ============================================================================
// Load Cat Media (Instant if Preloaded)
// ============================================================================
async function loadNextCat() {
  if (isLoadingCat) return;
  isLoadingCat = true;
  dom.catError.hidden = true;

  const hasInstant = fetcher.readyQueue[fetcher.mode].length > 0;
  if (!hasInstant) {
    dom.catLoader.classList.remove('is-hidden');
    dom.catMedia.classList.remove('is-loaded');
    dom.sourceBadge.textContent = '載入中';
  }

  try {
    const { url, source } = await fetcher.next(fetcher.mode);
    if (dom.catMedia.src !== url) {
      dom.catMedia.src = url;
      if (!dom.catMedia.complete) {
        await new Promise((resolve, reject) => {
          dom.catMedia.onload = resolve;
          dom.catMedia.onerror = () => reject(new Error('Image load error'));
        });
      }
    }
    audio.selectRandomPurrVoice();
    dom.catMedia.classList.add('is-loaded');
    dom.catLoader.classList.add('is-hidden');
    dom.sourceBadge.textContent = `${source} · ${fetcher.mode === 'motion' ? '動態' : '圖片'}`;

    setTimeout(() => audio.warmUp(), 300);
  } catch {
    dom.catLoader.classList.add('is-hidden');
    dom.catError.hidden = false;
    dom.sourceBadge.textContent = '連線異常';
  } finally {
    isLoadingCat = false;
  }
}

// ============================================================================
// Petting Interaction Helpers (Shared by Native Touch & Mouse/Pen)
// ============================================================================
const pet = {
  active: false,
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
  startTime: 0,
  moved: false,
  holding: false,
  stroking: false,
  strokeDistance: 0,
  holdTimer: null,
  purrWaveTimer: null,
  lastParticleTime: 0,
  lastHappyMeowTime: 0,
};

function updateTilt(clientX, clientY, strength = 7) {
  const rect = dom.catFrame.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
  dom.catFrame.style.setProperty('--tilt-x', `${(-ny * strength).toFixed(2)}deg`);
  dom.catFrame.style.setProperty('--tilt-y', `${(nx * strength).toFixed(2)}deg`);
}

function resetFrameTransform() {
  dom.catFrame.style.setProperty('--tilt-x', '0deg');
  dom.catFrame.style.setProperty('--tilt-y', '0deg');
  dom.catFrame.style.setProperty('--press-scale', '1');
  dom.catFrame.classList.remove('is-interacting', 'is-purring');
  setAura(0, 0.92);
}

function cancelPetInteraction() {
  clearTimeout(pet.holdTimer);
  clearInterval(pet.purrWaveTimer);
  pet.active = false;
  pet.holding = false;
  pet.stroking = false;
  pet.moved = false;
  pet.strokeDistance = 0;
  audio.stopPurr();
  resetFrameTransform();
}

function triggerTapFeedback(x, y) {
  audio.playMeow(0.84);
  fx.addRipple(x, y, 92, 'rgba(255, 198, 152, 0.65)');
  fx.spawnParticles(x, y, 7, 'mixed');
  setAura(0.75, 1.04);
  dom.catFrame.style.setProperty('--press-scale', '0.965');
  showState('喵～', 950);

  setTimeout(() => {
    dom.catFrame.style.setProperty('--press-scale', '1.015');
  }, 90);
  setTimeout(() => {
    if (!pet.active) {
      dom.catFrame.style.setProperty('--press-scale', '1');
      setAura(0, 0.92);
    }
  }, 280);
}

function startHoldFeedback() {
  if (!pet.active || pet.stroking || isTwoFingerTouch) return;
  pet.holding = true;
  dom.catFrame.classList.add('is-purring');
  dom.catFrame.style.setProperty('--press-scale', '0.985');
  audio.setPurr(0.74);
  setAura(0.92, 1.06);
  showState('呼嚕呼嚕中');

  fx.addPurrWave(pet.lastX, pet.lastY);
  fx.spawnParticles(pet.lastX, pet.lastY, 3, 'heart');

  clearInterval(pet.purrWaveTimer);
  pet.purrWaveTimer = setInterval(() => {
    if (!pet.active || !pet.holding || isTwoFingerTouch) return;
    fx.addPurrWave(pet.lastX, pet.lastY);
    if (Math.random() < 0.6) {
      fx.spawnParticles(pet.lastX, pet.lastY, 2, 'heart');
    }
  }, 680);
}

function beginPet(x, y) {
  pet.active = true;
  pet.startX = x;
  pet.startY = y;
  pet.lastX = x;
  pet.lastY = y;
  pet.startTime = performance.now();
  pet.moved = false;
  pet.holding = false;
  pet.stroking = false;
  pet.strokeDistance = 0;
  pet.lastHappyMeowTime = performance.now();

  dom.catFrame.classList.add('is-interacting');
  dom.catFrame.style.setProperty('--press-scale', '0.985');
  updateTilt(x, y, 5);

  clearTimeout(pet.holdTimer);
  pet.holdTimer = setTimeout(() => {
    startHoldFeedback();
  }, 260);
}

function movePet(x, y) {
  if (!pet.active) return;

  const dx = x - pet.lastX;
  const dy = y - pet.lastY;
  const step = Math.hypot(dx, dy);
  const totalDist = Math.hypot(x - pet.startX, y - pet.startY);

  pet.lastX = x;
  pet.lastY = y;
  pet.strokeDistance += step;

  updateTilt(x, y, 8);

  if (totalDist >= 14) {
    pet.moved = true;
    if (!pet.stroking) {
      pet.stroking = true;
      pet.holding = false;
      clearTimeout(pet.holdTimer);
      clearInterval(pet.purrWaveTimer);
      dom.catFrame.classList.add('is-purring');
      showState('撫摸呼嚕中');
    }

    fx.addTrailPoint(x, y);

    const speedFactor = Math.min(1, step / 22);
    audio.setPurr(0.5 + speedFactor * 0.42);
    setAura(0.78 + speedFactor * 0.22, 1.03 + speedFactor * 0.05);

    const now = performance.now();
    if (now - pet.lastParticleTime > 75 && step > 3) {
      pet.lastParticleTime = now;
      fx.spawnParticles(x, y, 2, 'mixed');
    }

    if (pet.strokeDistance > 750 && now - pet.lastHappyMeowTime > 3200) {
      pet.lastHappyMeowTime = now;
      pet.strokeDistance = 0;
      audio.playMeow(0.72);
      fx.spawnParticles(x, y, 5, 'heart');
    }
  }
}

function finishPet(allowTap) {
  if (!pet.active) return;
  const elapsed = performance.now() - pet.startTime;
  const wasTap = allowTap && !pet.moved && !pet.holding && elapsed < 270;
  const x = pet.lastX;
  const y = pet.lastY;
  cancelPetInteraction();
  if (wasTap) triggerTapFeedback(x, y);
  else hideState();
}

// ============================================================================
// Native Touch Handler (100% Reliable 2-Finger Pinch-Zoom & Pan on iOS/Android)
// ============================================================================
let isTwoFingerTouch = false;
let suppressTouchUntilZero = false;
let prevTouchDist = 0;
let prevTouchMidX = 0;
let prevTouchMidY = 0;

function readTwoTouches(touches) {
  const t0 = touches[0];
  const t1 = touches[1];
  return {
    dist: Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY),
    midX: (t0.clientX + t1.clientX) / 2,
    midY: (t0.clientY + t1.clientY) / 2,
  };
}

dom.stage.addEventListener('touchstart', (e) => {
  if (e.target.closest('button, a')) return;
  audio.unlock();
  dismissHint();

  if (e.touches.length >= 2) {
    e.preventDefault();
    isTwoFingerTouch = true;
    suppressTouchUntilZero = true;
    cancelPetInteraction();

    const { dist, midX, midY } = readTwoTouches(e.touches);
    prevTouchDist = Math.max(1, dist);
    prevTouchMidX = midX;
    prevTouchMidY = midY;
    showState(`縮放 ${Math.round(view.scale * 100)}%`);
    return;
  }

  if (e.touches.length === 1 && !suppressTouchUntilZero && dom.catError.hidden && dom.catFrame.contains(e.target)) {
    e.preventDefault();
    const t = e.touches[0];
    beginPet(t.clientX, t.clientY);
  }
}, { passive: false });

dom.stage.addEventListener('touchmove', (e) => {
  if (e.touches.length >= 2) {
    e.preventDefault();
    if (!isTwoFingerTouch) {
      isTwoFingerTouch = true;
      suppressTouchUntilZero = true;
      cancelPetInteraction();
      const init = readTwoTouches(e.touches);
      prevTouchDist = Math.max(1, init.dist);
      prevTouchMidX = init.midX;
      prevTouchMidY = init.midY;
      return;
    }

    const { dist, midX, midY } = readTwoTouches(e.touches);
    const safeDist = Math.max(1, dist);
    const prevScale = view.scale;
    const nextScale = Math.min(view.maxScale, Math.max(view.minScale, prevScale * (safeDist / prevTouchDist)));
    const ratio = nextScale / prevScale;

    const dx = midX - prevTouchMidX;
    const dy = midY - prevTouchMidY;
    const cx = midX - window.innerWidth / 2;
    const cy = midY - window.innerHeight / 2;

    view.panX = cx - (cx - (view.panX + dx)) * ratio;
    view.panY = cy - (cy - (view.panY + dy)) * ratio;
    view.scale = nextScale;
    clampPan();
    applyViewTransform(false);

    prevTouchDist = safeDist;
    prevTouchMidX = midX;
    prevTouchMidY = midY;
    showState(`縮放 ${Math.round(view.scale * 100)}%`);
    return;
  }

  if (e.touches.length === 1 && pet.active && !isTwoFingerTouch) {
    e.preventDefault();
    const t = e.touches[0];
    movePet(t.clientX, t.clientY);
  }
}, { passive: false });

dom.stage.addEventListener('touchend', (e) => {
  if (isTwoFingerTouch) {
    if (e.touches.length < 2) {
      isTwoFingerTouch = false;
      hideState();
    }
    if (e.touches.length === 0) {
      suppressTouchUntilZero = false;
    }
    return;
  }

  if (e.touches.length === 0) {
    suppressTouchUntilZero = false;
    finishPet(true);
  }
}, { passive: true });

dom.stage.addEventListener('touchcancel', () => {
  isTwoFingerTouch = false;
  suppressTouchUntilZero = false;
  finishPet(false);
}, { passive: true });

// ============================================================================
// Mouse / Pen Pointer Handler (Non-Touch Devices)
// ============================================================================
let mouseDown = false;
let mousePanning = false;
let mouseLastX = 0;
let mouseLastY = 0;

dom.stage.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') return; // handled natively above
  if (e.target.closest('button, a')) return;

  audio.unlock();
  dismissHint();

  // Middle click or Shift+Drag pans the viewport on desktop
  if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
    e.preventDefault();
    mousePanning = true;
    mouseLastX = e.clientX;
    mouseLastY = e.clientY;
    dom.stage.setPointerCapture(e.pointerId);
    return;
  }

  if (e.button === 0 && dom.catError.hidden && dom.catFrame.contains(e.target)) {
    mouseDown = true;
    dom.stage.setPointerCapture(e.pointerId);
    beginPet(e.clientX, e.clientY);
  }
});

dom.stage.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  if (mousePanning) {
    view.panX += e.clientX - mouseLastX;
    view.panY += e.clientY - mouseLastY;
    mouseLastX = e.clientX;
    mouseLastY = e.clientY;
    clampPan();
    applyViewTransform(false);
    return;
  }
  if (mouseDown) {
    movePet(e.clientX, e.clientY);
  }
});

dom.stage.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') return;
  if (mousePanning) {
    mousePanning = false;
    return;
  }
  if (mouseDown) {
    mouseDown = false;
    finishPet(true);
  }
});

dom.stage.addEventListener('pointercancel', (e) => {
  if (e.pointerType === 'touch') return;
  mousePanning = false;
  if (mouseDown) {
    mouseDown = false;
    finishPet(false);
  }
});

// Keyboard accessibility on cat stage
dom.catFrame.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    audio.unlock();
    dismissHint();
    const rect = dom.catFrame.getBoundingClientRect();
    triggerTapFeedback(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }
});

// ============================================================================
// 6. Controls, AR Toggle, Theme, Fullscreen & Credits Modal
// ============================================================================
dom.nextCatBtn.addEventListener('click', () => {
  audio.unlock();
  loadNextCat();
});

dom.retryBtn.addEventListener('click', () => {
  loadNextCat();
});

dom.modeBtn.addEventListener('click', () => {
  audio.unlock();
  const nextMode = fetcher.mode === 'photo' ? 'motion' : 'photo';
  fetcher.mode = nextMode;
  const isMotion = nextMode === 'motion';
  dom.modeBtn.setAttribute('aria-pressed', String(isMotion));
  dom.modeBtn.classList.toggle('is-active', isMotion);
  dom.modeIconPhoto.hidden = isMotion;
  dom.modeIconMotion.hidden = !isMotion;
  dom.modeLabel.textContent = isMotion ? '動態' : '圖片';
  loadNextCat();
});

dom.arBtn.addEventListener('click', async () => {
  audio.unlock();
  dismissHint();
  if (ar.busy) return;

  if (ar.active) {
    ar.stop();
    showState('已關閉 AR 實景', 1400);
    return;
  }

  dom.arLabel.textContent = '開啟中';
  showState('正在請求相機權限…');

  try {
    await ar.start('environment');
    showState('AR 實景已開啟 · 雙指可縮放移動', 2600);
  } catch (err) {
    ar.stop();
    const name = err?.name || err?.code || '';
    if (name === 'UNSUPPORTED') {
      showState('此瀏覽器不支援相機存取', 3200);
    } else if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      showState('相機權限未允許，請在瀏覽器開啟', 3400);
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      showState('未偵測到可用相機鏡頭', 3200);
    } else if (name === 'NotReadableError') {
      showState('相機正被其他應用佔用', 3200);
    } else {
      showState('無法開啟相機，請檢查權限', 3200);
    }
  }
});

dom.flipCamBtn.addEventListener('click', async () => {
  showState('正在切換鏡頭…');
  try {
    await ar.flip();
    showState(ar.facingMode === 'user' ? '已切換前置鏡頭' : '已切換後置鏡頭', 1500);
  } catch {
    showState('無法切換鏡頭', 2000);
  }
});

dom.soundBtn.addEventListener('click', () => {
  const next = !audio.enabled;
  audio.setEnabled(next);
  if (next) audio.unlock();
  dom.soundBtn.setAttribute('aria-pressed', String(next));
  dom.soundIconOn.hidden = !next;
  dom.soundIconOff.hidden = next;
  dom.soundLabel.textContent = next ? '有聲' : '靜音';
});

function applyTheme(theme) {
  dom.root.setAttribute('data-theme', theme);
  const isLight = theme === 'light';
  dom.themeIconLight.hidden = isLight;
  dom.themeIconDark.hidden = !isLight;
  dom.themeLabel.textContent = isLight ? '淺色' : '深色';
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isLight ? '#fafafa' : '#0a0a0a');
  try {
    localStorage.setItem('web-cat-play:theme', theme);
  } catch {}
}

dom.themeBtn.addEventListener('click', () => {
  const current = dom.root.getAttribute('data-theme') || 'dark';
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

function syncFullscreenIcon() {
  const isFs = Boolean(document.fullscreenElement);
  dom.fsIconEnter.hidden = isFs;
  dom.fsIconExit.hidden = !isFs;
  dom.fullscreenBtn.classList.toggle('is-active', isFs);
}

dom.fullscreenBtn.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {}
  syncFullscreenIcon();
});
document.addEventListener('fullscreenchange', syncFullscreenIcon);

function openCredits() {
  dom.creditsModal.hidden = false;
  dom.closeCreditsBtn.focus();
}

function closeCredits() {
  dom.creditsModal.hidden = true;
}

dom.creditsBtn.addEventListener('click', openCredits);
dom.footerCreditsBtn.addEventListener('click', openCredits);
dom.closeCreditsBtn.addEventListener('click', closeCredits);
dom.creditsModal.addEventListener('click', (e) => {
  if (e.target === dom.creditsModal) closeCredits();
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dom.creditsModal.hidden) {
    closeCredits();
    return;
  }
  if (!dom.creditsModal.hidden) return;
  if (e.code === 'Space' || e.key.toLowerCase() === 'n') {
    e.preventDefault();
    loadNextCat();
  } else if (e.key.toLowerCase() === 'm') {
    dom.soundBtn.click();
  } else if (e.key.toLowerCase() === 'g') {
    dom.modeBtn.click();
  } else if (e.key.toLowerCase() === 'a') {
    dom.arBtn.click();
  } else if (e.key.toLowerCase() === 'r') {
    resetView(true);
  } else if (e.key.toLowerCase() === 'f') {
    dom.fullscreenBtn.click();
  }
});

// Init
try {
  const savedTheme = localStorage.getItem('web-cat-play:theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    applyTheme(savedTheme);
  }
} catch {}

loadNextCat();
