// Renders the home page's 3D story offline, at full quality with supersampling, and encodes it as H.264 for the
// scroll player on / (components/landing/frames.ts). Drives the installed Chrome (or Edge) headless over the
// DevTools protocol and encodes with WebCodecs inside the page, so nothing has to be downloaded or installed.
//
//   npm run dev                      (in another terminal)
//   node scripts/render-frames.mjs --orient land
//   node scripts/render-frames.mjs --orient port
//
// Options: --story N (scroll frames, default 600) --intro N (intro frames at 30 fps, default 225) --q Q (H.264
// quantizer, lower = better, default 20) --gop N (frames per keyframe, default 15) --only story|intro
// Output: public/assets/3d/seq/<orient>/<seq>-<W>x<H>.bin (H.264 access units, back to back) + .json (index,
// decoder config) + <seq>-<W>x<H>.webp (first frame, shown while the video loads), and manifest.json.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ORIENT = arg('orient', 'land');
const STORY = +arg('story', 600), INTRO = +arg('intro', 225);
const ONLY = arg('only');
const URL_ = arg('url', 'http://localhost:3010');
const OUT = path.resolve(arg('out', 'public/assets/3d/seq'), ORIENT);
const Q = +arg('q', 20), GOP = +arg('gop', 15);
const SW_BPP = +arg('bpp', 0); // --bpp B: software encoder at B bits per pixel per frame instead of the hardware quantizer
const INTRO_S = 7.5;

// viewport (CSS px) × supersampling = the internal render; every output size is a high-quality downscale of it
const CONF = {
  land: { w: 1920, h: 1080, ss: 2, sizes: [[1920, 1080], [2560, 1440], [3840, 2160]] },
  port: { w: 540, h: 960, ss: 4, sizes: [[1080, 1920], [1440, 2560]] },
}[ORIENT];
if (arg('ss')) CONF.ss = +arg('ss');

const BROWSERS = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
const exe = BROWSERS.find(existsSync);
const profile = path.join(tmpdir(), 'wf-render-' + process.pid);
const port = 9333 + (ORIENT === 'port' ? 1 : 0), SINK_PORT = port + 100;
const chrome = spawn(exe, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--force-device-scale-factor=1',
  '--no-first-run', '--no-default-browser-check', `--window-size=${CONF.w},${CONF.h}`, 'about:blank',
], { stdio: 'ignore' });
const cleanup = () => { try { chrome.kill(); } catch {} };
process.on('exit', cleanup);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 60 && !ver; i++) { await sleep(250); ver = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).catch(() => null); }
if (!ver) throw new Error('browser did not start');

const ws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') console.log('page error:', m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
  if (m.method === 'Runtime.consoleAPICalled' && /error|warn/.test(m.params.type)) console.log('page', m.params.type + ':', m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
const evaluate = async (expression) => {
  const r = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

// files come back from the page over a local HTTP sink (far too big for DevTools messages)
mkdirSync(OUT, { recursive: true });
const sink = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.end(); return; }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const name = path.basename(decodeURIComponent(req.url));
    writeFileSync(path.join(OUT, name), Buffer.concat(chunks));
    res.end('ok');
  });
});
await new Promise((r) => sink.listen(SINK_PORT, '127.0.0.1', r));

await S('Runtime.enable');
await S('Emulation.setDeviceMetricsOverride', { width: CONF.w, height: CONF.h, deviceScaleFactor: 1, mobile: false });
console.log('loading', `${URL_}/?debug&full`, `${CONF.w}x${CONF.h} ×${CONF.ss}`);
await S('Page.navigate', { url: `${URL_}/?debug&full` });
for (let i = 0; ; i++) {
  await sleep(500);
  const st = await evaluate(`({ wf: !!window.__wf, done: !!document.querySelector('#loader.done') })`).catch((e) => ({ err: e.message }));
  if (st.wf && st.done) break;
  if (i > 240) throw new Error('page did not finish loading');
}
const gpu = await evaluate(`(() => { const gl = __wf.renderer.getContext(); const x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '?'; })()`);
console.log('GPU:', gpu);
if (/swiftshader/i.test(gpu)) throw new Error('software renderer: no GPU in headless mode');
// the rain is drawn live over the video by the player (it falls ~0.8 m between two frames, which no codec predicts)
const RAIN = process.argv.includes('--rain');
await evaluate(`__wf.stop(); __wf.setScale(${CONF.ss}); if (__wf.rain) __wf.rain.visible = ${RAIN}; document.documentElement.style.overflow = 'hidden'; true`);

// the encoder side, installed in the page once
await evaluate(`window.__enc = {
  sink: 'http://127.0.0.1:${SINK_PORT}/',
  start(name, sizes, q, gop) {
    this.name = name; this.q = q; this.gop = gop; this.n = 0;
    this.out = sizes.map(([w, h]) => {
      const o = { w, h, chunks: [], config: null, error: null, canvas: new OffscreenCanvas(w, h) };
      o.ctx = o.canvas.getContext('2d', { alpha: false });
      o.ctx.imageSmoothingEnabled = true; o.ctx.imageSmoothingQuality = 'high';
      o.enc = new VideoEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig && !o.config) {
            const d = meta.decoderConfig.description; const b = new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d);
            o.config = { codec: meta.decoderConfig.codec, codedWidth: w, codedHeight: h, description: btoa(String.fromCharCode(...b)) };
          }
          const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
          o.chunks.push({ key: chunk.type === 'key', data });
        },
        error: (e) => (o.error = String(e)),
      });
      o.enc.configure(${SW_BPP ? `{ codec: 'avc1.640034', width: w, height: h, framerate: 30, bitrate: Math.round(w * h * 30 * ${SW_BPP}), bitrateMode: 'variable', hardwareAcceleration: 'prefer-software', latencyMode: 'quality', avc: { format: 'avc' } }` : `{ codec: 'avc1.640034', width: w, height: h, framerate: 30, bitrateMode: 'quantizer', hardwareAcceleration: 'prefer-hardware', latencyMode: 'quality', avc: { format: 'avc' } }`});
      return o;
    });
  },
  // called in the same task as the render: the WebGL drawing buffer is gone once the page composites
  async add(src) {
    const i = this.n++, ts = Math.round(i * 1e6 / 30);
    for (const o of this.out) {
      o.ctx.drawImage(src, 0, 0, o.w, o.h);
      if (i === 0) o.poster = o.canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
      const f = new VideoFrame(o.canvas, { timestamp: ts, duration: 33333 });
      o.enc.encode(f, ${SW_BPP ? `{ keyFrame: i % this.gop === 0 }` : `{ keyFrame: i % this.gop === 0, avc: { quantizer: this.q } }`});
      f.close();
    }
    // backpressure: keep the encoders' queues short
    for (const o of this.out) while (o.enc.encodeQueueSize > 3) await new Promise((r) => setTimeout(r, 2));
    const err = this.out.find((o) => o.error); if (err) throw new Error(err.error);
  },
  async finish() {
    const sizes = [];
    for (const o of this.out) {
      await o.enc.flush(); o.enc.close();
      if (o.error) throw new Error(o.error);
      let off = 0; const index = o.chunks.map((c) => { const e = [off, c.data.byteLength, c.key ? 1 : 0]; off += c.data.byteLength; return e; });
      const bin = new Blob(o.chunks.map((c) => c.data));
      const base = this.name + '-' + o.w + 'x' + o.h;
      await fetch(this.sink + base + '.bin', { method: 'POST', body: bin });
      await fetch(this.sink + base + '.json', { method: 'POST', body: JSON.stringify({ ...o.config, frames: index.length, gop: this.gop, index }) });
      await fetch(this.sink + base + '.webp', { method: 'POST', body: await o.poster });
      sizes.push({ size: o.w + 'x' + o.h, bytes: off });
      o.chunks = null;
    }
    return sizes;
  },
}; true`);

async function sequence(name, n, at) {
  const t0 = Date.now();
  await evaluate(`__enc.start(${JSON.stringify(name)}, ${JSON.stringify(CONF.sizes)}, ${Q}, ${GOP}); true`);
  const limit = Math.min(n, +arg('limit', n)); // --limit: test the first frames of a sequence only
  for (let i = 0; i < limit; i++) {
    const { p, it, time } = at(i);
    await evaluate(`(() => { __wf.frame(${p}, ${it}, ${time}, 1 / 30); return __enc.add(document.getElementById('scene')); })()`);
    if (i % 50 === 0) console.log(`${name} ${i}/${n}  ${((Date.now() - t0) / 1000 / (i + 1)).toFixed(2)} s/frame`);
  }
  const sizes = await evaluate(`__enc.finish()`);
  for (const s of sizes) console.log(`${name} ${s.size}: ${(s.bytes / 1e6).toFixed(1)} MB`);
  console.log(`${name} done in ${Math.round((Date.now() - t0) / 1000)} s`);
}

// intro: the truck rolls in (7.5 s, played by time); story: one frame per step of scroll progress
if (!ONLY || ONLY === 'intro') await sequence('intro', INTRO, (i) => ({ p: 0, it: i / (INTRO - 1), time: (i / (INTRO - 1)) * INTRO_S }));
if (!ONLY || ONLY === 'story') await sequence('story', STORY, (i) => ({ p: i / (STORY - 1), it: 1, time: INTRO_S + i / 30 }));

const mf = path.join(OUT, 'manifest.json');
const prev = existsSync(mf) ? JSON.parse(readFileSync(mf, 'utf8')) : {};
writeFileSync(mf, JSON.stringify({
  ...prev, orient: ORIENT, sizes: CONF.sizes.map(([w, h]) => `${w}x${h}`), introSeconds: INTRO_S,
  ...(!ONLY || ONLY === 'intro' ? { intro: INTRO } : {}), ...(!ONLY || ONLY === 'story' ? { story: STORY } : {}),
}, null, 2));

ws.close(); cleanup(); sink.close();
// the browser may still hold its profile for a moment after it is told to quit
try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { console.log('could not remove', profile); }
console.log('done');
