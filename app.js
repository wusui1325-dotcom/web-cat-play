/**
 * web-cat-play — Immersive Cat Petting Simulator
 *
 * Audio Policy:
 * 100% real recorded cat audio files via native HTML5 HTMLAudioElement.
 * Strictly zero Web Audio API synthesis.
 */

const MEOW_CLIPS = [
  'audio/meow-1.mp3',
  'audio/meow-2.mp3',
  'audio/meow-3.mp3',
];

const PURR_CLIPS = [
  'audio/purr-1.mp3',
  'audio/purr-2.mp3',
  'audio/purr-3.mp3',
];

// ============================================================================
// 1. Real Recorded Cat Audio Controller (Native HTMLAudioElement Only)
// ============================================================================
class CatAudioEngine {
  constructor() {
    this.enabled = true;
    this.unlocked = false;
    this.lastMeowIdx = -1;

    this.meows = MEOW_CLIPS.map((src) => {
      const el = new Audio(src);
      el.preload = 'auto';
      return el;
    });

    this.purrs = PURR_CLIPS.map((src) => {
      const el = new Audio(src);
      el.preload = 'auto';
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

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    // Gently prime audio elements on first user gesture for mobile Safari/Chrome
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

  playMeow(volume = 0.78) {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastMeowTime < 260) return;
    this.lastMeowTime = now;

    let idx = Math.floor(Math.random() * this.meows.length);
    if (idx === this.lastMeowIdx && this.meows.length > 1) {
      idx = (idx + 1) % this.meows.length;
    }
    this.lastMeowIdx = idx;

    // Clone node so overlapping quick taps play smoothly without abrupt cutoffs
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
    if (purr) {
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
// 2. Live Cat Media Fetcher (CATAAS + TheCatAPI with Background Prefetch)
// ============================================================================
class CatMediaFetcher {
  constructor() {
    this.mode = 'photo'; // 'photo' | 'motion'
    this.toggleCounter = 0;
    this.prefetched = { photo: null, motion: null };
  }

  async _fetchFromTheCatAPI(gifOnly = false) {
    const url = gifOnly
      ? 'https://api.thecatapi.com/v1/images/search?mime_types=gif&limit=1'
      : 'https://api.thecatapi.com/v1/images/search?limit=1';
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`TheCatAPI ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data) || !data[0]?.url) throw new Error('Empty TheCatAPI response');
    return { url: data[0].url, source: 'TheCatAPI' };
  }

  async _fetchFromCataas(gifOnly = false) {
    const endpoint = gifOnly
      ? `https://cataas.com/cat/gif?json=true&_=${Date.now()}`
      : `https://cataas.com/cat?json=true&_=${Date.now()}`;
    const res = await fetch(endpoint, { cache: 'no-store' });
    if (!res.ok) throw new Error(`CATAAS ${res.status}`);
    const data = await res.json();
    const imgUrl = data.url
      ? (data.url.startsWith('http') ? data.url : `https://cataas.com${data.url}`)
      : (data._id || data.id ? `https://cataas.com/cat/${data._id || data.id}` : null);
    if (!imgUrl) throw new Error('Empty CATAAS response');
    return { url: imgUrl, source: 'CATAAS' };
  }

  async _fetchFresh(mode) {
    const isMotion = mode === 'motion';
    // Motion mode prefers CATAAS GIFs (richer library), photo mode alternates both APIs
    const order = isMotion
      ? [() => this._fetchFromCataas(true), () => this._fetchFromTheCatAPI(true)]
      : (this.toggleCounter++ % 2 === 0
        ? [() => this._fetchFromTheCatAPI(false), () => this._fetchFromCataas(false)]
        : [() => this._fetchFromCataas(false), () => this._fetchFromTheCatAPI(false)]);

    let lastErr;
    for (const attempt of order) {
      try {
        return await attempt();
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Failed to fetch cat media');
  }

  _preloadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(url);
      img.onerror = reject;
      img.src = url;
    });
  }

  async prefetch(mode = this.mode) {
    try {
      const item = await this._fetchFresh(mode);
      await this._preloadImage(item.url);
      this.prefetched[mode] = item;
    } catch {
      this.prefetched[mode] = null;
    }
  }

  async next(mode = this.mode) {
    this.mode = mode;
    const cached = this.prefetched[mode];
    this.prefetched[mode] = null;
    if (cached) {
      this.prefetch(mode);
      return cached;
    }
    const fresh = await this._fetchFresh(mode);
    this.prefetch(mode);
    return fresh;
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
      x,
      y,
      r: 10,
      maxR: maxRadius,
      alpha: 0.72,
      color,
      speed: 2.2,
    });
  }

  addPurrWave(x, y) {
    this.ripples.push({
      x,
      y,
      r: 14,
      maxR: 130,
      alpha: 0.52,
      color: 'rgba(255, 184, 134, 0.45)',
      speed: 1.35,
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

    // 1. Silky warm stroke trail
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

    // 2. Ripples & purr waves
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

    // 3. Floating warm particles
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
      if (p.shape === 'heart') {
        this._drawHeart(ctx, p.x, p.y, p.size, p.rot);
      } else {
        this._drawSparkle(ctx, p.x, p.y, p.size, p.rot);
      }
      ctx.restore();
    }

    requestAnimationFrame(this._render);
  }
}

// ============================================================================
// 4. Main App Wiring & Unified Pointer Interaction (Tap / Hold / Drag)
// ============================================================================
const dom = {
  root: document.documentElement,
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
  nextCatBtn: document.getElementById('nextCatBtn'),
  modeBtn: document.getElementById('modeBtn'),
  modeIconPhoto: document.getElementById('modeIconPhoto'),
  modeIconMotion: document.getElementById('modeIconMotion'),
  modeLabel: document.getElementById('modeLabel'),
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

async function loadNextCat() {
  if (isLoadingCat) return;
  isLoadingCat = true;
  dom.catError.hidden = true;
  dom.catLoader.classList.remove('is-hidden');
  dom.catMedia.classList.remove('is-loaded');
  dom.sourceBadge.textContent = '載入中';

  try {
    const { url, source } = await fetcher.next(fetcher.mode);
    await new Promise((resolve, reject) => {
      dom.catMedia.onload = () => resolve();
      dom.catMedia.onerror = () => reject(new Error('Image load error'));
      dom.catMedia.src = url;
    });
    audio.selectRandomPurrVoice();
    dom.catMedia.classList.add('is-loaded');
    dom.catLoader.classList.add('is-hidden');
    dom.sourceBadge.textContent = `${source} · ${fetcher.mode === 'motion' ? '動態' : '圖片'}`;
  } catch {
    dom.catLoader.classList.add('is-hidden');
    dom.catError.hidden = false;
    dom.sourceBadge.textContent = '連線異常';
  } finally {
    isLoadingCat = false;
  }
}

// ============================================================================
// Pointer Interaction State Machine (Click / Long Press / Drag)
// ============================================================================
const pointer = {
  active: false,
  id: null,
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

function triggerTapFeedback(x, y) {
  audio.playMeow(0.8);
  fx.addRipple(x, y, 92, 'rgba(255, 198, 152, 0.65)');
  fx.spawnParticles(x, y, 7, 'mixed');
  setAura(0.75, 1.04);
  dom.catFrame.style.setProperty('--press-scale', '0.965');
  showState('喵～', 950);

  setTimeout(() => {
    dom.catFrame.style.setProperty('--press-scale', '1.015');
  }, 90);
  setTimeout(() => {
    if (!pointer.active) {
      dom.catFrame.style.setProperty('--press-scale', '1');
      setAura(0, 0.92);
    }
  }, 280);
}

function startHoldFeedback() {
  if (!pointer.active || pointer.stroking) return;
  pointer.holding = true;
  dom.catFrame.classList.add('is-purring');
  dom.catFrame.style.setProperty('--press-scale', '0.985');
  audio.setPurr(0.74);
  setAura(0.92, 1.06);
  showState('呼嚕呼嚕中');

  fx.addPurrWave(pointer.lastX, pointer.lastY);
  fx.spawnParticles(pointer.lastX, pointer.lastY, 3, 'heart');

  clearInterval(pointer.purrWaveTimer);
  pointer.purrWaveTimer = setInterval(() => {
    if (!pointer.active || !pointer.holding) return;
    fx.addPurrWave(pointer.lastX, pointer.lastY);
    if (Math.random() < 0.6) {
      fx.spawnParticles(pointer.lastX, pointer.lastY, 2, 'heart');
    }
  }, 680);
}

function endPointerInteraction(isTapCandidate) {
  clearTimeout(pointer.holdTimer);
  clearInterval(pointer.purrWaveTimer);

  const elapsed = performance.now() - pointer.startTime;
  const wasTap = isTapCandidate && !pointer.moved && !pointer.holding && elapsed < 270;
  const x = pointer.lastX;
  const y = pointer.lastY;

  pointer.active = false;
  pointer.id = null;
  pointer.holding = false;
  pointer.stroking = false;
  pointer.moved = false;
  pointer.strokeDistance = 0;

  audio.stopPurr();
  resetFrameTransform();

  if (wasTap) {
    triggerTapFeedback(x, y);
  } else {
    hideState();
  }
}

dom.catFrame.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  if (!dom.catError.hidden) return;

  audio.unlock();
  dismissHint();

  dom.catFrame.setPointerCapture(e.pointerId);
  pointer.active = true;
  pointer.id = e.pointerId;
  pointer.startX = e.clientX;
  pointer.startY = e.clientY;
  pointer.lastX = e.clientX;
  pointer.lastY = e.clientY;
  pointer.startTime = performance.now();
  pointer.moved = false;
  pointer.holding = false;
  pointer.stroking = false;
  pointer.strokeDistance = 0;
  pointer.lastHappyMeowTime = performance.now();

  dom.catFrame.classList.add('is-interacting');
  dom.catFrame.style.setProperty('--press-scale', '0.985');
  updateTilt(e.clientX, e.clientY, 5);

  clearTimeout(pointer.holdTimer);
  pointer.holdTimer = setTimeout(() => {
    startHoldFeedback();
  }, 260);
});

dom.catFrame.addEventListener('pointermove', (e) => {
  if (!pointer.active || e.pointerId !== pointer.id) return;

  const dx = e.clientX - pointer.lastX;
  const dy = e.clientY - pointer.lastY;
  const step = Math.hypot(dx, dy);
  const totalDist = Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY);

  pointer.lastX = e.clientX;
  pointer.lastY = e.clientY;
  pointer.strokeDistance += step;

  updateTilt(e.clientX, e.clientY, 8);

  if (totalDist >= 14) {
    pointer.moved = true;
    if (!pointer.stroking) {
      pointer.stroking = true;
      pointer.holding = false;
      clearTimeout(pointer.holdTimer);
      clearInterval(pointer.purrWaveTimer);
      dom.catFrame.classList.add('is-purring');
      showState('撫摸呼嚕中');
    }

    fx.addTrailPoint(e.clientX, e.clientY);

    // Modulate real purr recording volume smoothly with petting speed
    const speedFactor = Math.min(1, step / 22);
    audio.setPurr(0.5 + speedFactor * 0.42);
    setAura(0.78 + speedFactor * 0.22, 1.03 + speedFactor * 0.05);

    const now = performance.now();
    if (now - pointer.lastParticleTime > 75 && step > 3) {
      pointer.lastParticleTime = now;
      fx.spawnParticles(e.clientX, e.clientY, 2, 'mixed');
    }

    // Affectionate real meow after sustained gentle petting
    if (pointer.strokeDistance > 750 && now - pointer.lastHappyMeowTime > 3200) {
      pointer.lastHappyMeowTime = now;
      pointer.strokeDistance = 0;
      audio.playMeow(0.68);
      fx.spawnParticles(e.clientX, e.clientY, 5, 'heart');
    }
  }
});

dom.catFrame.addEventListener('pointerup', (e) => {
  if (!pointer.active || e.pointerId !== pointer.id) return;
  endPointerInteraction(true);
});

dom.catFrame.addEventListener('pointercancel', (e) => {
  if (!pointer.active || e.pointerId !== pointer.id) return;
  endPointerInteraction(false);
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
// 5. Controls, Theme, Fullscreen & Credits Modal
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
