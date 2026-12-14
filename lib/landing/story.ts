// The home page's backdrop: the 3D story pre-rendered offline at full quality (scripts/render-frames.mjs) and played
// here frame by frame, so every device shows the same crisp image without rendering anything.
// - Each sequence is H.264 (access units back to back in a .bin, offsets in a .json). It streams in, and the
//   browser's own video decoder (WebCodecs) turns one group of pictures at a time into bitmaps.
// - The intro (the truck rolling into the yard, 7.5 s) plays by time; the story follows the scroll.
// - Two neighbouring frames are blended by the fractional position, so slow scrolling stays smooth.
// - The rain is drawn live on top (a codec cannot compress rain that moves 0.8 m between two frames).
import { initUI, setupScroll, introText, showEverything, loaderProgress, loaderDone, REDUCED, gsap } from './ui';

const BASE = '/assets/3d/seq/';
const FPS = 30;
const FEED_PER_TICK = 3;
const STATS = new URLSearchParams(location.search).has('stats'); // frames handed to the decoder per display frame: decoding a whole group at once stutters
type Index = { codec: string; codedWidth: number; codedHeight: number; description: string; frames: number; gop: number; index: [number, number, number][] };
type Pic = CanvasImageSource & { close(): void };

/* ------------------------------------------------------------------ one sequence: data, decoder, cache */
class Seq {
  idx!: Index;
  data!: Uint8Array;
  loaded = 0;
  total = 0;
  done = false;
  cache = new Map<number, Pic>();
  maxCache = 30;
  inflight = new Set<number>();
  dec!: VideoDecoder;
  want = 0; // the frame the player is showing, for eviction
  stored: number[] = []; // when frames were decoded (?stats)
  onData: () => void = () => {};
  onFrame: () => void = () => {};

  constructor(public url: string) {}

  async open() {
    this.idx = await fetch(this.url + '.json').then((r) => r.json());
    const last = this.idx.index[this.idx.index.length - 1];
    this.total = last[0] + last[1];
    this.data = new Uint8Array(this.total);
    const px = this.idx.codedWidth * this.idx.codedHeight * 4;
    this.maxCache = Math.max(this.idx.gop * 2 + 2, Math.floor(400e6 / px));
    if (typeof VideoDecoder === 'undefined' || !(await this.supported())) throw new Error('no H.264 decoder');
    this.makeDecoder();
  }

  makeDecoder() {
    const bin = atob(this.idx.description), desc = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) desc[i] = bin.charCodeAt(i);
    this.dec = new VideoDecoder({
      output: (f) => this.store(f),
      error: (e) => { console.warn('frame decoder', e); this.inflight.clear(); this.makeDecoder(); },
    });
    this.dec.configure(this.config(desc));
  }

  // software decoding where the browser offers it: an integrated GPU's video engine shares the GPU with the page's
  // compositing, and decoding a group of pictures there made frames stutter (Intel UHD 730, 1080p: ~5% late frames
  // with the hardware decoder vs 0.3% in software; the 1440×2560 phone variant: ~36 fps vs ~128 fps)
  software = false;
  config(description?: Uint8Array): VideoDecoderConfig {
    return { codec: this.idx.codec, codedWidth: this.idx.codedWidth, codedHeight: this.idx.codedHeight, description, optimizeForLatency: true, ...(this.software ? { hardwareAcceleration: 'prefer-software' as const } : {}) };
  }
  async supported() {
    this.software = !!(await VideoDecoder.isConfigSupported({ ...this.config(), hardwareAcceleration: 'prefer-software' }).catch(() => null))?.supported;
    return this.software || !!(await VideoDecoder.isConfigSupported(this.config()).catch(() => null))?.supported;
  }

  async stream() {
    const res = await fetch(this.url + '.bin');
    const reader = res.body!.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const n = Math.min(value.byteLength, this.total - this.loaded);
      this.data.set(value.subarray(0, n), this.loaded); this.loaded += n;
      this.onData();
    }
    this.done = true; this.onData();
  }

  get frames() { return this.idx.frames; }
  has(i: number) { const e = this.idx.index[i]; return !!e && e[0] + e[1] <= this.loaded; }

  async store(f: VideoFrame) {
    const i = Math.round(f.timestamp / 1000);
    let pic: Pic;
    // copied out at once: the decoder has only a few output buffers and stalls while they are held
    try { pic = await createImageBitmap(f); f.close(); } catch { pic = f; }
    if (STATS) this.stored.push(performance.now());
    const old = this.cache.get(i); if (old) old.close();
    this.cache.set(i, pic);
    // keep the frames nearest to what is shown
    if (this.cache.size > this.maxCache) {
      let far = -1, d = -1;
      for (const k of this.cache.keys()) { const dk = Math.abs(k - this.want); if (dk > d) { d = dk; far = k; } }
      this.cache.get(far)!.close(); this.cache.delete(far);
    }
    this.onFrame();
  }

  /** decode the group of pictures holding frame i, from its keyframe, as far as the data has arrived */
  request(i: number) {
    if (i < 0 || i >= this.frames) return;
    const G = this.idx.gop, g = Math.floor(i / G);
    if (this.inflight.has(g) || this.dec.state !== 'configured' || this.dec.decodeQueueSize > G * 2) return;
    const start = g * G, end = Math.min(start + G, this.frames);
    let last = start - 1, missing = false;
    for (let k = start; k < end && this.has(k); k++) { last = k; if (!this.cache.has(k)) missing = true; }
    if (last < start || !missing) return;
    this.inflight.add(g);
    this.feed.push({ g, next: start, last });
  }

  // a few frames per display frame go to the decoder, nearest group first
  feed: { g: number; next: number; last: number }[] = [];
  active: { g: number; next: number; last: number } | null = null;
  pump() {
    for (let n = FEED_PER_TICK; n > 0; n--) {
      if (this.dec.state !== 'configured') { this.feed.length = 0; this.active = null; this.inflight.clear(); return; }
      // a group that has started goes on to its end (its frames depend on each other from the keyframe on);
      // the next one is the waiting group nearest to what is on screen
      if (!this.active) {
        if (!this.feed.length) return;
        const cur = Math.floor(this.want / this.idx.gop);
        this.feed.sort((a, b) => Math.abs(a.g - cur) - Math.abs(b.g - cur));
        this.active = this.feed.shift()!;
        // dropped if the screen has moved far away meanwhile
        if (Math.abs(this.active.g - cur) > 2) { this.inflight.delete(this.active.g); this.active = null; n++; continue; }
      }
      const job = this.active, k = job.next++;
      const [off, len, key] = this.idx.index[k];
      this.dec.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: k * 1000, data: this.data.subarray(off, off + len) }));
      if (job.next > job.last) {
        this.active = null;
        this.dec.flush().catch(() => {}).finally(() => this.inflight.delete(job.g));
      }
    }
  }

  /** the decoded frame nearest to i (within two groups), or null */
  nearest(i: number) {
    const lim = this.idx.gop * 2;
    for (let d = 0; d <= lim; d++) {
      const a = this.cache.get(i - d); if (a) return a;
      const b = this.cache.get(i + d); if (b) return b;
    }
    return null;
  }
}

/* ------------------------------------------------------------------ variant: orientation × size */
function pickVariant(m: { land: string[]; port: string[] }) {
  const dpr = Math.min(devicePixelRatio || 1, 3);
  const port = (innerHeight > innerWidth * 1.1 && m.port.length > 0) || !m.land.length;
  const list = port ? m.port : m.land;
  if (!list.length) throw new Error('no frame sequences');
  const sizes = list.map((s) => s.split('x').map(Number) as [number, number]).sort((a, b) => a[0] - b[0]);
  // the frame covers the screen: what the screen needs in frame pixels
  const [fw, fh] = sizes[0];
  const need = Math.max(innerWidth * dpr / fw, innerHeight * dpr / fh) * fw;
  const pick = sizes.find(([w]) => w >= need * 0.92) || sizes[sizes.length - 1];
  return { orient: port ? 'port' : 'land', size: `${pick[0]}x${pick[1]}`, w: pick[0], h: pick[1] };
}

/* ------------------------------------------------------------------ rain, drawn live over the frames */
function startRain(cv: HTMLCanvasElement) {
  const ctx = cv.getContext('2d')!;
  const r = (a: number, b: number) => a + Math.random() * (b - a);
  let W = 0, H = 0, k = 1;
  // soft streaks need no more than ~1600 px across: on big screens the layer is drawn smaller and scaled up
  const resize = () => { k = Math.min(devicePixelRatio || 1, 2, 1600 / innerWidth); W = cv.width = Math.round(innerWidth * k); H = cv.height = Math.round(innerHeight * k); };
  resize(); addEventListener('resize', resize);
  // two depths: far streaks are short and faint, near ones longer and brighter
  const drops = Array.from({ length: 320 }, (_, i) => {
    const near = i % 4 === 0;
    return { x: Math.random(), y: Math.random(), len: near ? r(38, 64) : r(16, 30), v: near ? r(1.5, 1.9) : r(0.9, 1.2), near };
  });
  let on = true;
  return {
    set visible(v: boolean) { on = v; cv.style.opacity = v ? '' : '0'; },
    tick(dt: number) {
      if (!on) return;
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = k; ctx.lineCap = 'round';
      for (const near of [false, true]) {
        ctx.strokeStyle = near ? 'rgba(159,180,220,.26)' : 'rgba(159,180,220,.16)';
        ctx.beginPath();
        for (const d of drops) {
          if (d.near !== near) continue;
          d.y += d.v * dt; if (d.y > 1.1) { d.y -= 1.2; d.x = Math.random(); }
          const x = d.x * W, y = d.y * H, l = d.len * k;
          ctx.moveTo(x, y); ctx.lineTo(x - l * 0.07, y - l);
        }
        ctx.stroke();
      }
    },
  };
}

/* ------------------------------------------------------------------ player */
async function run() {
  initUI();
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const manifest = {
    land: await fetch(BASE + 'land/manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    port: await fetch(BASE + 'port/manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  };
  const v = pickVariant({ land: manifest.land?.sizes || [], port: manifest.port?.sizes || [] });
  const dir = BASE + v.orient + '/';
  canvas.width = v.w; canvas.height = v.h;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  // until the first decoded frame is drawn, the canvas shows the intro's first frame as a still
  canvas.style.background = `#070e22 url(${dir}intro-${v.size}.webp) center / cover no-repeat`;

  const intro = new Seq(dir + 'intro-' + v.size), story = new Seq(dir + 'story-' + v.size);
  await Promise.all([intro.open(), story.open()]);

  // load: the intro first (it plays right away), then the story streams in behind it
  intro.onData = () => loaderProgress(intro.loaded / intro.total);
  const introLoaded = intro.stream();
  introLoaded.then(() => story.stream());

  const skipIntro = REDUCED || scrollY > 40;
  let mode: 'intro' | 'story' = skipIntro ? 'story' : 'intro';
  let introStart = 0, fade = 1, fadeFrom: Pic | null = null;
  let pTarget = 0, T = 0, covered = false, dirty = true;
  const rain = !REDUCED && v.orient === 'land' && !matchMedia('(pointer: coarse)').matches ? startRain(document.getElementById('rain') as HTMLCanvasElement) : null;

  setupScroll({
    story: (p) => {
      pTarget = p; dirty = true;
      // scrolling during the intro: cross-fade from the intro to the story
      if (mode === 'intro' && p > 0.004) { fadeFrom = intro.nearest(Math.floor((performance.now() - introStart) / 1000 * FPS)); mode = 'story'; fade = 0; }
    },
    covered: (on) => { covered = on; if (rain) rain.visible = !on; },
  });
  story.onFrame = () => (dirty = true); intro.onFrame = () => (dirty = true);
  gsap.ticker.add(() => { intro.pump(); story.pump(); });
  story.onData = () => { if (mode === 'story') dirty = true; };

  // ?stats: counts how often the exact frame was ready (scripts/test-scroll.mjs reads it)
  const stats = { exact: 0, near: 0, none: 0, tickMs: [] as number[] };
  if (STATS) (window as unknown as { __story: unknown }).__story = { stats, story, intro };
  // draws frame f (fractional: the two neighbours blended); asks the decoder for its group and the next one ahead
  const draw = (s: Seq, f: number, ahead: number) => {
    const i0 = Math.floor(f), a = f - i0;
    s.want = i0;
    s.request(i0); s.request(i0 + s.idx.gop * ahead);
    if (a > 0.001) s.request(i0 + 1);
    const p0 = s.cache.get(i0), p1 = a > 0.001 ? s.cache.get(i0 + 1) : null;
    if (p0 && (a <= 0.001 || p1)) stats.exact++; else if (p0 || s.nearest(Math.round(f))) stats.near++; else stats.none++;
    if (p0) {
      ctx.globalAlpha = 1; ctx.drawImage(p0, 0, 0, v.w, v.h);
      if (p1) { ctx.globalAlpha = a; ctx.drawImage(p1, 0, 0, v.w, v.h); ctx.globalAlpha = 1; }
      return true;
    }
    const n = s.nearest(Math.round(f));
    if (n) { ctx.globalAlpha = 1; ctx.drawImage(n, 0, 0, v.w, v.h); }
    return !!n;
  };

  let last = performance.now();
  const tick = () => {
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (STATS && stats.tickMs.length < 5000) queueMicrotask(() => stats.tickMs.push(performance.now() - now));
    rain?.tick(dt);
    if (mode === 'intro') {
      const f = Math.min(intro.frames - 1, (now - introStart) / 1000 * FPS);
      draw(intro, f, 1);
      if (f >= intro.frames - 1) { mode = 'story'; dirty = true; }
      return;
    }
    // the story follows the scroll with a soft lag, never faster than about a quarter of the story per second
    const target = pTarget * (story.frames - 1);
    if (REDUCED) T = target;
    else {
      const step = (target - T) * (1 - Math.exp(-dt * 6)), cap = 0.24 * (story.frames - 1) * dt;
      T += Math.max(-cap, Math.min(cap, step));
      if (Math.abs(target - T) < 0.01) T = target;
      if (step !== 0) dirty = true;
    }
    if (fade < 1) { fade = Math.min(1, fade + dt / 0.6); dirty = true; }
    if (!dirty || (covered && fade >= 1)) return;
    dirty = false;
    if (fadeFrom && fade < 1) {
      ctx.globalAlpha = 1; ctx.drawImage(fadeFrom, 0, 0, v.w, v.h);
      ctx.globalAlpha = fade;
      const p = story.nearest(Math.round(T)); story.want = Math.round(T); story.request(Math.round(T));
      if (p) ctx.drawImage(p, 0, 0, v.w, v.h);
      ctx.globalAlpha = 1;
      return;
    }
    fadeFrom = null;
    draw(story, T, target >= T ? 1 : -1);
  };

  if (skipIntro) {
    // a reload part-way down: wait for the story's data, then pick up where the page is
    await new Promise<void>((r) => { const t = setInterval(() => { if (story.has(0)) { clearInterval(t); r(); } }, 50); });
    story.request(0);
    loaderDone(); introText(true);
  } else {
    // the loader lifts once the intro has arrived and its first frame is on screen
    await introLoaded;
    intro.request(0);
    await new Promise<void>((r) => { const t = setInterval(() => { if (intro.cache.has(0)) { clearInterval(t); r(); } }, 16); });
    ctx.drawImage(intro.cache.get(0)!, 0, 0, v.w, v.h);
    loaderDone(); introText();
    introStart = performance.now();
  }
  gsap.ticker.add(tick);
}

let booted = false;
export function boot() {
  if (booted) return;
  booted = true;
  run().catch((err) => {
    console.error(err);
    // no decoder or no frames: the first frame as a still
    const c = document.getElementById('scene') as HTMLCanvasElement | null;
    if (c) { c.style.backgroundImage = 'url(/assets/3d/seq/land/intro-1920x1080.webp)'; c.style.backgroundSize = 'cover'; c.style.backgroundPosition = 'center'; }
    loaderDone(); showEverything();
  });
}
