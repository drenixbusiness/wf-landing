// @ts-nocheck — the wildfire-3d design's scene engine (js/app.js), kept line-for-line close to the original so
// the home page renders exactly like the design. Changes: npm imports instead of CDN globals, asset paths,
// the apply form moved to its own page (/apply), allocation-free hot paths, one combined finishing pass, a light
// set that never changes (no shader compiles mid-scroll), a warm-up of the whole story while the intro plays, one
// render resolution per device that never changes while anything moves (see "quality"), and temporal
// anti-aliasing with motion vectors for the moving parts (no stair-stepped edges, at rest or in motion).
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* =====================================================================
   Wildfire Express — night yard → dock A (loading) → highway → dock B
   (unloading) → horizon. One scroll value drives every moving part.
   ===================================================================== */

const MOBILE = matchMedia('(max-width: 720px)').matches || matchMedia('(pointer: coarse)').matches;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEBUG = new URLSearchParams(location.search).has('debug');

// three.js runs the full lighting maths (BRDF) of every point and spot light at every pixel, even where the light
// adds exactly nothing (beyond its range, outside its cone: its colour there is 0). Skipping those pixels gives the
// same image and saves 1–3 ms a frame on an Intel UHD 730: the lamp, dock and headlight lights each reach a small
// part of the screen. Only the point and spot loops; directional lights reach everything.
{
  let n = 0;
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
    /RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);/g,
    (m) => (++n <= 2 ? 'if ( directLight.visible ) ' + m : m));
  if (n < 3) console.warn('lights_fragment_begin changed: invisible-light skip not applied as expected');
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const inOut = (t) => -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;
const outCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const inQuad = (t) => clamp(t, 0, 1) ** 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ------------------------------------------------------------------ renderer */
const canvas = document.getElementById('scene');
// no MSAA on the canvas: the scene is drawn into the composer's targets, so canvas multisampling only cost bandwidth
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
// The canvas always has the screen's own resolution (capped at 2x), so edges, logos and grain land on real screen
// pixels. Only the 3D scene is drawn at the render scale (the design's sharpness on strong GPUs; lowered by the boot
// benchmark and the pacer when a GPU cannot hold 60 fps, see "quality" below), and the last pass scales it up with
// FXAA + contrast-adaptive sharpening, instead of the browser stretching a small canvas (which looked blurry).
const NATIVE = Math.min(devicePixelRatio || 1, 2);
const MAX_SCALE = Math.min(devicePixelRatio || 1, MOBILE ? 1.4 : 1.75);
// the floor: below it the picture reads as pixelated, whatever the frame rate (a phone's CSS pixel is already small)
// (with TAA, below; edges stay smooth at 0.55, where FXAA alone needed 0.6 and still showed stair-steps)
const MIN_SCALE = MOBILE ? 0.8 : DEBUG && new URLSearchParams(location.search).get('taa') === '0' ? 0.6 : 0.55;
let renderScale = MAX_SCALE;
renderer.setPixelRatio(NATIVE);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x070e22, 0.0036);
const camera = new THREE.PerspectiveCamera(MOBILE ? 50 : 36, innerWidth / innerHeight, 0.1, 4000);
camera.position.set(150, 24, 26);

// the composer's targets (the 3D scene) use the render scale; its last pass draws to the full-resolution canvas
// Edges: temporal anti-aliasing (TAA). Each frame the scene is drawn shifted by a different fraction of a pixel and
// blended with the frames before it, moved to where the camera now sees them (from the depth buffer). Edges get the
// coverage of 16 samples per pixel, at rest and while scrolling, for one pass at the render scale (~1 ms on an Intel
// UHD 730). FXAA alone only guessed edges from finished pixels and, on a scene drawn below screen resolution and
// scaled up, left stair-steps on the truck outlines; 4x multisampling cost ~20 fps on that GPU and still left some.
// What the history cannot follow (the moving truck, lights switching) is limited to the colours around each pixel in
// the new frame, so it does not leave trails. ?debug&taa=0 draws without it.
const QS = new URLSearchParams(location.search);
const TAA = !(DEBUG && QS.get('taa') === '0');
const composer = new EffectComposer(renderer);
composer.setPixelRatio(renderScale);
const HALTON = Array.from({ length: 16 }, (_, i) => {
  const h = (n, b) => { let f = 1, r = 0; for (n += 1; n > 0; n = Math.floor(n / b)) { f /= b; r += f * (n % b); } return r; };
  return [h(i, 2) - 0.5, h(i, 3) - 0.5];
});
class TaaPass extends Pass {
  constructor() {
    super();
    const rt = (depth) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: depth, depthTexture: depth ? new THREE.DepthTexture(1, 1) : null });
    this.vp = new THREE.Matrix4(); this.prevVP = new THREE.Matrix4(); this.invVP = new THREE.Matrix4();
    this.cur = rt(true);
    this.hist = [rt(false), rt(false)];
    // Screen motion of what moves by itself (the driving truck, the forklift, the pallets): each moving group is drawn
    // again as one merged shape into this target, against the scene's own depth, so the history follows it too, not
    // only the camera. (Drawing every moving part on its own, ~210 of them for the truck, cost ~9 fps.)
    this.vel = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true, depthTexture: this.cur.depthTexture });
    this.prev = new WeakMap(); // object → its placement on the last frame
    this.moved = new Set(); this.movedList = []; this.roots = new Set(); this.proxies = new Map();
    this.velScene = new THREE.Scene(); this.velScene.matrixWorldAutoUpdate = false;
    this.velMat = new THREE.ShaderMaterial({
      uniforms: { uCurVP: { value: null }, uPrevVP: { value: null }, uPrevModel: { value: new THREE.Matrix4() } },
      vertexShader: `uniform mat4 uCurVP; uniform mat4 uPrevVP; uniform mat4 uPrevModel; varying vec4 vCur; varying vec4 vPrev;
        void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          vCur = uCurVP * modelMatrix * vec4(position, 1.0); vPrev = uPrevVP * uPrevModel * vec4(position, 1.0); }`,
      fragmentShader: `varying vec4 vCur; varying vec4 vPrev;
        void main(){ gl_FragColor = vec4((vCur.xy / vCur.w - vPrev.xy / vPrev.w) * 0.5, 0.0, 1.0); }`,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide,
    });
    this.clearCol = new THREE.Color();
    this.known = new Set(); this.sweep = 0; this.jobs = new Map();
    this.idx = 0; this.read = 0; this.reset = true;
    this.texel = new THREE.Vector2();
    const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.resolve = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: {
        tCur: { value: this.cur.texture }, tDepth: { value: this.cur.depthTexture }, tHist: { value: null },
        tVel: { value: this.vel.texture }, uHasVel: { value: 0 },
        uInvVP: { value: this.invVP }, uPrevVP: { value: this.prevVP }, uTexel: { value: this.texel }, uAlpha: { value: 1 },
      },
      vertexShader: vert,
      fragmentShader: `uniform sampler2D tCur; uniform sampler2D tDepth; uniform sampler2D tHist; uniform sampler2D tVel; uniform float uHasVel;
        uniform mat4 uInvVP; uniform mat4 uPrevVP; uniform vec2 uTexel; uniform float uAlpha;
        varying vec2 vUv;
        // HDR compressed into 0..1 (reversibly) so bright lights do not dominate the blend and the clamp
        vec3 squash(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); }
        vec3 unsquash(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
        vec3 ycocg(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
        vec3 rgb(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
        // history with a Catmull-Rom filter (five bilinear reads), so it stays sharp as it moves
        vec3 history(vec2 uv){
          vec2 pos = uv / uTexel, t1 = floor(pos - 0.5) + 0.5, f = pos - t1;
          vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
          vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
          vec2 w12 = w1 + w2, t12 = (t1 + w2 / w12) * uTexel, t0 = (t1 - 1.0) * uTexel, t3 = (t1 + 2.0) * uTexel;
          vec3 s = texture2D(tHist, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y) + texture2D(tHist, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y)
                 + texture2D(tHist, t12).rgb * (w12.x * w12.y) + texture2D(tHist, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y)
                 + texture2D(tHist, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
          return max(s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0);
        }
        vec3 mn, mx; float dmin; vec2 duv;
        void tap(vec2 o){
          vec2 uv = vUv + o * uTexel;
          vec3 s = ycocg(squash(texture2D(tCur, uv).rgb)); mn = min(mn, s); mx = max(mx, s);
          float d = texture2D(tDepth, uv).r; if (d < dmin) { dmin = d; duv = uv; }
        }
        void main(){
          vec3 cur = squash(texture2D(tCur, vUv).rgb);
          if (uAlpha >= 1.0) { gl_FragColor = vec4(unsquash(cur), 1.0); return; }
          // the four direct neighbours: half the reads of the full 3x3, nearly the same clamp
          mn = mx = ycocg(cur); dmin = texture2D(tDepth, vUv).r; duv = vUv;
          tap(vec2(0.0, -1.0)); tap(vec2(-1.0, 0.0)); tap(vec2(1.0, 0.0)); tap(vec2(0.0, 1.0));
          // where this pixel's nearest surface was on the last frame's screen
          vec4 wp = uInvVP * vec4(duv * 2.0 - 1.0, dmin * 2.0 - 1.0, 1.0); wp /= wp.w;
          vec4 pp = uPrevVP * wp;
          vec2 prev = pp.xy / pp.w * 0.5 + 0.5 + (vUv - duv);
          float a = uAlpha;
          if (uHasVel > 0.0) { vec4 mv = texture2D(tVel, duv); if (mv.a > 0.5) prev = vUv - mv.xy; else if (pp.w <= 0.0) a = 1.0; }
          else if (pp.w <= 0.0) a = 1.0;
          if (any(lessThan(prev, vec2(0.0))) || any(greaterThan(prev, vec2(1.0)))) a = 1.0;
          vec3 h = ycocg(squash(history(prev)));
          // clip the history towards the new frame's neighbourhood
          vec3 c = 0.5 * (mx + mn), e = 0.5 * (mx - mn) + 1e-4, v = h - c, r = abs(v / e);
          float m = max(r.x, max(r.y, r.z));
          if (m > 1.0) h = c + v / m;
          gl_FragColor = vec4(unsquash(mix(rgb(h), cur, a)), 1.0);
        }`,
      depthTest: false, depthWrite: false, toneMapped: false,
    }));
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: vert,
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }',
      depthTest: false, depthWrite: false, toneMapped: false,
    }));
  }
  // one shape for a moving group, in the group's own space (built once, the first time the group moves: behind the
  // loader, in the warm-up). Groups that would be most of the scene are left to the camera's reprojection.
  // built a part at a time, within ~2 ms a frame (built at once, the truck's cost a 0.5 s frame mid-scroll); until it
  // is ready the group is left to the camera's reprojection and the history clamp
  *buildProxy(root) {
    const parts = []; let nv = 0, ni = 0;
    root.traverseVisible((o) => {
      const p = o.isMesh && !o.isInstancedMesh && o.geometry && o.geometry.attributes.position;
      if (!p) return;
      parts.push(o); nv += p.count; ni += o.geometry.index ? o.geometry.index.count : p.count;
    });
    let mesh = null;
    if (parts.length && parts.length <= 600 && nv <= 1500000) {
      // each part's place in the group, all taken now (the group moves while the shape is built)
      const inv = root.matrixWorld.clone().invert(), v = new THREE.Vector3();
      const rels = parts.map((o) => new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      const pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let vo = 0, io = 0;
      for (let k = 0; k < parts.length; k++) {
        yield;
        const rel = rels[k], g = parts[k].geometry, p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(rel); pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
          if ((i & 16383) === 16383) yield;
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo;
        else for (let i = 0; i < p.count; i++) idx[io++] = vo + i;
        vo += p.count;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      const mat = this.velMat.clone();
      mat.uniforms.uCurVP.value = this.vp; mat.uniforms.uPrevVP.value = this.prevVP;
      mesh = new THREE.Mesh(geo, mat); mesh.matrixAutoUpdate = false;
      this.velScene.add(mesh);
    }
    this.proxies.set(root, mesh);
  }
  setSize(w, h) {
    // whole pixels: the composer passes the scaled size as is (1150.8), the GPU truncates it, and a texel size off
    // by that fraction moved the history by up to a pixel each frame
    w = Math.max(1, Math.floor(w)); h = Math.max(1, Math.floor(h));
    this.cur.setSize(w, h); this.vel.setSize(w, h); this.hist[0].setSize(w, h); this.hist[1].setSize(w, h);
    this.texel.set(1 / w, 1 / h); this.reset = true;
  }
  render(r, writeBuffer) {
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const still = this.vp.equals(this.prevVP);
    this.invVP.copy(this.vp).invert();
    // this frame's sub-pixel shift, in the projection only (culling and the view stay the same)
    const pm = camera.projectionMatrix.elements, e8 = pm[8], e9 = pm[9], j = HALTON[this.idx++ & 15];
    pm[8] += (2 * j[0]) / this.cur.width; pm[9] += (2 * j[1]) / this.cur.height;
    r.setRenderTarget(this.cur); r.clear(); r.render(scene, camera);
    // what moved since the last frame (matrices are current after the render), grouped by the outermost moving parent
    const prev = this.prev, moved = this.moved, list = this.movedList, roots = this.roots;
    moved.clear(); list.length = 0; roots.clear();
    const check = (o) => {
      if (o === scene) return;
      let pm = prev.get(o);
      if (!pm) { prev.set(o, o.matrixWorld.clone()); return; }
      if (pm.equals(o.matrixWorld)) return;
      moved.add(o); list.push(o); this.known.add(o);
      if (o.isMesh && !o.isInstancedMesh) {
        let r = o;
        while (r.parent && (moved.has(r.parent) || (this.known.has(r.parent) && !prev.get(r.parent).equals(r.parent.matrixWorld)))) r = r.parent;
        roots.add(r);
      }
    };
    // the whole scene every 30th frame (and the first); otherwise only what has ever moved
    if ((this.sweep++ % 30) === 0) scene.traverseVisible(check);
    else for (const o of this.known) if (o.visible) check(o);
    let any = false;
    for (const m of this.proxies.values()) if (m) m.visible = false;
    for (const root of roots) {
      const m = this.proxies.get(root);
      if (m === undefined) { if (!this.jobs.has(root)) this.jobs.set(root, this.buildProxy(root)); continue; }
      if (!m) continue;
      m.visible = true; any = true;
      m.matrixWorld.copy(root.matrixWorld); m.material.uniforms.uPrevModel.value.copy(prev.get(root));
    }
    if (this.jobs.size) {
      const t0 = performance.now();
      for (const [root, job] of this.jobs) {
        while (performance.now() - t0 < 2) if (job.next().done) { this.jobs.delete(root); break; }
        if (performance.now() - t0 >= 2) break;
      }
    }
    const u = this.resolve.material.uniforms;
    u.uHasVel.value = any && !this.reset ? 1 : 0;
    if (u.uHasVel.value) {
      const ac = r.autoClear;
      r.getClearColor(this.clearCol); const ca = r.getClearAlpha();
      r.autoClear = false; r.setRenderTarget(this.vel); r.setClearColor(0x000000, 0); r.clear(true, false, false);
      r.render(this.velScene, camera);
      r.autoClear = ac; r.setClearColor(this.clearCol, ca);
    }
    for (const o of list) prev.get(o).copy(o.matrixWorld); // the others have not moved
    pm[8] = e8; pm[9] = e9;
    const out = this.hist[this.read ^ 1];
    u.tHist.value = this.hist[this.read].texture;
    // at rest the running mean of the 16 shifts; in motion more weight to the new frame
    u.uAlpha.value = this.reset ? 1 : still ? 1 / 16 : 0.12;
    r.setRenderTarget(out); this.resolve.render(r);
    this.copy.material.uniforms.tDiffuse.value = out.texture;
    r.setRenderTarget(writeBuffer); this.copy.render(r);
    this.read ^= 1; this.prevVP.copy(this.vp); this.reset = false;
  }
}
const renderPass = TAA ? new TaaPass() : new RenderPass(scene, camera);
// a new start for the history (after the boot benchmarks, which draw unrelated views)
const taaReset = () => { if (TAA) renderPass.reset = true; };
composer.addPass(renderPass);
// bloom only on real light sources (HDR values well above white), not on lit paint or concrete
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.27, 0.32, 1.6);
composer.addPass(bloom);
// Tone mapping + FXAA in one pass at the render scale. Before, three passes followed the bloom (three's OutputPass,
// FXAA, the lens finish), each writing and reading the whole picture again; now FXAA reads the HDR scene and tone-maps
// as it samples (the renderer's ACES + sRGB, exactly as OutputPass), which saves one of them. FXAA runs on the
// scene's own texels (at screen resolution, between texels, it left dashed stair-steps along edges after the
// scale-up). It finds edges from a cheap estimate of each neighbour's displayed brightness (HDR luminance through a
// smooth curve and gamma); only the colour it finally picks gets the full tone mapping.
const fxaaCode = FXAAShader.fragmentShader
  .replace('uniform vec2 resolution;', '')
  .replace('return texture( tex2D, uv );', 'return vec4( display( texture( tex2D, uv ).rgb ), 1.0 );')
  .replace('return dot( Sample( tex2D, uv ).rgb, vec3( 0.3, 0.59, 0.11 ) );', 'return shownLuma( texture( tex2D, uv ).rgb );')
  .replace(/void main\(\) \{[\s\S]*$/, '');
if (!fxaaCode.includes('display( texture') || !fxaaCode.includes('shownLuma') || fxaaCode.includes('void main')) console.warn('FXAAShader changed: check the tone mapping + FXAA pass');
const aaPass = new ShaderPass(new THREE.ShaderMaterial({
  name: 'ToneMapFXAA',
  toneMapped: false, // tone mapping happens in the shader, per sample
  uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() }, uAA: { value: 1 }, uSharp: { value: 0 }, toneMappingExposure: { value: renderer.toneMappingExposure } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform vec2 uTexel; uniform float uAA; uniform float uSharp;
    #include <tonemapping_pars_fragment>
    // a scene texel as it is shown: tone-mapped, sRGB
    vec3 display(vec3 c){ return sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.0)).rgb; }
    float shownLuma(vec3 c){ float l = dot(c, vec3(0.2126, 0.7152, 0.0722)) * toneMappingExposure * 1.6; return sqrt(l / (1.0 + l)); }
    ${fxaaCode}
    float lumaAt(vec2 uv){ return shownLuma(texture2D(tDiffuse, uv).rgb); }
    void main(){
      vec4 col = uAA > 0.0 ? ApplyFXAA(tDiffuse, uTexel, vUv) : vec4(display(texture2D(tDiffuse, vUv).rgb), 1.0);
      if (uSharp > 0.0) {
        // below screen resolution: sharpening after AMD FidelityFX CAS, here on the scene's own texels (between
        // them, after the scale-up, it left a periodic dashed pattern along edges). The cross of neighbours is
        // weighted by the texel's contrast headroom, so flat areas and hard edges get less (no halos, no boosted
        // noise); the change in brightness goes to all three channels.
        float m = lumaAt(vUv), b = lumaAt(vUv - vec2(0.0, uTexel.y)), h = lumaAt(vUv + vec2(0.0, uTexel.y));
        float d = lumaAt(vUv - vec2(uTexel.x, 0.0)), f = lumaAt(vUv + vec2(uTexel.x, 0.0));
        float mn = min(m, min(min(b, h), min(d, f))), mx = max(m, max(max(b, h), max(d, f)));
        float w = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0)) * (-1.0 / mix(8.0, 5.0, uSharp));
        col.rgb = clamp(col.rgb + ((m + (b + h + d + f) * w) / (1.0 + 4.0 * w) - m), 0.0, 1.0);
      }
      gl_FragColor = col;
    }`,
}));
composer.addPass(aaPass);
// camera finish, at screen resolution: bicubic scale-up (below screen resolution), soft vignette, a hint of lens
// fringing at the edges, fine film grain
const lensPass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) },
    uTexel: { value: new THREE.Vector2() }, uSharp: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform vec2 uTexel; uniform float uSharp;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    // Catmull-Rom (bicubic) scale-up from five bilinear reads: as sharp as the scene texels allow, without the
    // blur of a plain bilinear stretch. (A sharpening filter on top of the bilinear one left a periodic dashed
    // pattern along edges at fractional scales.)
    vec3 catmullRom(vec2 uv){
      vec2 size = 1.0 / uTexel, pos = uv * size, t1 = floor(pos - 0.5) + 0.5, f = pos - t1;
      vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
      vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
      vec2 w12 = w1 + w2, t12 = (t1 + w2 / w12) * uTexel, t0 = (t1 - 1.0) * uTexel, t3 = (t1 + 2.0) * uTexel;
      vec3 s = texture2D(tDiffuse, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y)
             + texture2D(tDiffuse, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y)
             + texture2D(tDiffuse, t12).rgb * (w12.x * w12.y)
             + texture2D(tDiffuse, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y)
             + texture2D(tDiffuse, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
      return clamp(s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0, 1.0);
    }
    void main(){
      vec2 c = vUv - 0.5; float r2 = dot(c, c);
      vec3 e = uSharp > 0.0 ? catmullRom(vUv) : texture2D(tDiffuse, vUv).rgb;
      vec3 col = e;
      #ifndef NO_FRINGE
      vec2 off = c * r2 * 0.006;
      col.r += texture2D(tDiffuse, vUv + off).r - e.r;
      col.b += texture2D(tDiffuse, vUv - off).b - e.b;
      #endif
      float vig = smoothstep(0.85, 0.18, length(c * vec2(1.0, 1.25)));
      col *= mix(0.58, 1.0, vig);
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float n = hash(floor(vUv * uRes) + fract(uTime) * 91.7) - 0.5;
      col += n * mix(0.055, 0.018, lum);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(lensPass);
// the horizon lights are points sized in pixels of the scene target: kept at the design's 2.2 screen px
let starMat = null;
// everything that follows the render scale: texel size for FXAA and sharpening, sharpening strength, star size
function syncScale() {
  const w = Math.max(1, Math.floor(innerWidth * renderScale)), h = Math.max(1, Math.floor(innerHeight * renderScale));
  const ratio = renderScale / NATIVE;
  lensPass.uniforms.uTexel.value.set(1 / w, 1 / h);
  lensPass.uniforms.uSharp.value = ratio < 0.98 ? 1 : 0; // bicubic scale-up only when scaling up
  aaPass.uniforms.uTexel.value.set(1 / w, 1 / h);
  aaPass.uniforms.uAA.value = !TAA && ratio < 1.15 ? 1 : 0; // FXAA only without TAA, below 1.15x supersampling
  aaPass.uniforms.uSharp.value = ratio >= 0.98 ? 0 : clamp((1.15 - ratio) / 0.6, 0.05, 1);
  if (starMat) starMat.size = (2.2 * renderScale) / NATIVE;
}
syncScale();

/* ------------------------------------------------------------------ sky + env */
const skyFrag = `
varying vec3 vDir; uniform vec3 uWest; uniform float uGlow;
void main(){
  vec3 d = normalize(vDir); float h = d.y;
  vec3 zen = vec3(0.004,0.010,0.034), mid = vec3(0.012,0.030,0.090), hor = vec3(0.050,0.085,0.180);
  vec3 c = mix(hor, mid, smoothstep(0.0, 0.16, h));
  c = mix(c, zen, smoothstep(0.16, 0.75, h));
  float w = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), uWest), 0.0);
  float hp = max(h, 0.0);
  c += vec3(1.0, 0.36, 0.10) * pow(w, 6.0) * exp(-hp * 10.0) * 0.55 * uGlow;
  c += vec3(0.9, 0.45, 0.22) * pow(w, 2.0) * exp(-hp * 26.0) * 0.16 * uGlow;
  if (h < 0.0) c = mix(c, vec3(0.008, 0.012, 0.028), smoothstep(0.0, -0.04, h));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const skyVert = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
function makeSky(radius, glow = 1) {
  const m = new THREE.ShaderMaterial({
    vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uWest: { value: V3(-1, 0, 0.12).normalize() }, uGlow: { value: glow } },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), m);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return mesh;
}
const sky = makeSky(3000);
scene.add(sky);

function buildEnvironment() {
  const env = new THREE.Scene();
  env.add(makeSky(80, 1.6));
  const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.55, 0.22).multiplyScalar(9) });
  const cool = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.8, 1.0).multiplyScalar(3) });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, el = 0.25 + (i % 3) * 0.12;
    const s = new THREE.Mesh(new THREE.SphereGeometry(1.2 + (i % 2), 12, 8), i % 4 === 0 ? cool : hot);
    s.position.set(Math.cos(a) * 40 * Math.cos(el), 40 * Math.sin(el), Math.sin(a) * 40 * Math.cos(el));
    env.add(s);
  }
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(60, 4), cool);
  strip.position.set(0, 38, 0); strip.rotation.x = Math.PI / 2; env.add(strip);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.02).texture;
  pm.dispose();
  return tex;
}
scene.environment = buildEnvironment();
scene.environmentIntensity = 0.55;
// real night environment for reflections (Poly Haven "Rooftop Night", CC0): a rooftop car park under sodium lamps.
// The sky shader stays as the visible background; the HDRI only feeds paint, chrome, glass and wet asphalt.
const ASSETS = '/assets/3d/';
const envReady = new RGBELoader().loadAsync(ASSETS + 'env/rooftop_night_1k.hdr').then((hdr) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.35;
  scene.environmentRotation.set(0, 1.9, 0);
  hdr.dispose(); pm.dispose();
}).catch((e) => console.warn('HDRI not loaded, keeping the procedural environment', e));

/* ------------------------------------------------------------------ canvas textures */
function canvasTex(w, h, draw, { repeat = [1, 1], srgb = true, flipY = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.flipY = flipY;
  return t;
}
function rand(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

const asphaltRough = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = 'rgb(0,205,0)'; g.fillRect(0, 0, w, h);
  const r = rand(11);
  for (let i = 0; i < 40; i++) {
    const x = r() * w, y = r() * h, rad = 18 + r() * 70;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(0,80,0,0.9)'); gr.addColorStop(1, 'rgba(0,205,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}, { repeat: [220, 220], srgb: false });
const glowTex = canvasTex(256, 256, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
}, { srgb: false });
const streakTex = canvasTex(64, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.08, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const side = g.createLinearGradient(0, 0, w, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)'); side.addColorStop(0.5, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = side; g.fillRect(0, 0, w, h);
}, { srgb: false });
const doorTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#b9c0cb'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 22) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, y + 4, w, 2); }
});

/* ------------------------------------------------------------------ scanned PBR sets (ambientCG, CC0) */
const texReady = [];
const texLoader = new THREE.TextureLoader();
// decoded off the main thread while downloading (as an <img>, each 1k image was decoded at its upload: ~100 ms apiece
// of the loader); flipped and colour-managed at decode exactly as WebGL would have done at upload
const HAS_BITMAP = typeof createImageBitmap === 'function';
const bitmapLoaders = HAS_BITMAP && [false, true].map((srgb) => new THREE.ImageBitmapLoader().setOptions({
  imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: srgb ? 'default' : 'none',
}));
function tex(url, srgb) {
  let done;
  texReady.push(new Promise((res) => { done = res; setTimeout(res, 15000); }));
  let t;
  if (HAS_BITMAP) {
    t = new THREE.Texture(); t.flipY = false;
    bitmapLoaders[srgb ? 1 : 0].load(url, (bmp) => { t.image = bmp; t.needsUpdate = true; done(); }, undefined, () => done());
  } else t = texLoader.load(url, () => done(), undefined, () => done());
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const PBR = {};
for (const k of ['steel', 'concrete', 'asphalt']) {
  PBR[k] = { map: tex(`${ASSETS}tex/${k}_color.webp`, true), normalMap: tex(`${ASSETS}tex/${k}_normal.webp`), orm: tex(`${ASSETS}tex/${k}_orm.webp`) };
}
// orm = R: ambient occlusion, G: roughness, B: metalness
const pbrMat = (k, opts = {}) => new THREE.MeshStandardMaterial({
  map: PBR[k].map, normalMap: PBR[k].normalMap, aoMap: PBR[k].orm, roughnessMap: PBR[k].orm, metalnessMap: PBR[k].orm, ...opts,
});
// box-projected UVs in metres, so every wall/slab gets the same texel density regardless of its size
function worldUV(geo, ox, oy, oz, tile) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + ox, y = p.getY(i) + oy, z = p.getZ(i) + oz;
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, x / tile, z / tile);
    else if (ax >= az) uv.setXY(i, z / tile, y / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  uv.needsUpdate = true;
}
// ground planes: fine asphalt grain on uv, big wet-patch roughness on uv1
function planeUV(geo, ox, oy, tile, tile1 = 32) {
  const p = geo.attributes.position, uv = geo.attributes.uv, uv1 = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + ox, y = p.getY(i) + oy;
    uv.setXY(i, x / tile, y / tile); uv1[i * 2] = x / tile1; uv1[i * 2 + 1] = y / tile1;
  }
  uv.needsUpdate = true; geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
}
asphaltRough.channel = 1; asphaltRough.repeat.set(1, 1);

/* ------------------------------------------------------------------ world: ground, roads, markings */
const groundMat = new THREE.MeshStandardMaterial({ color: 0x6a6e76, map: PBR.asphalt.map, normalMap: PBR.asphalt.normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughnessMap: asphaltRough, roughness: 1, metalness: 0, envMapIntensity: 0.3 });
const groundGeo = new THREE.PlaneGeometry(7000, 7000); planeUV(groundGeo, 0, 0, 5);
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
// The ground and road planes cover most of the screen and are expensive to shade (PBR maps, lights, shadows, IBL).
// Sorted by their centres they were drawn first, so every pixel later hidden by a truck or a building was shaded for
// nothing. Drawn after the other opaque objects, the depth test discards those pixels before shading: the image is
// the same (checked pixel by pixel), 2–7 ms less per frame on an Intel UHD 730 at 1x.
const LATE = 2;
ground.renderOrder = LATE;
scene.add(ground);

const roadMat = new THREE.MeshStandardMaterial({ color: 0x4a4e56, map: PBR.asphalt.map, normalMap: PBR.asphalt.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: asphaltRough, roughness: 0.9, metalness: 0, envMapIntensity: 0.4 });
function slab(x0, x1, z0, z1, mat, y = 0.01) {
  const geo = new THREE.PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0)); planeUV(geo, (x0 + x1) / 2, -(z0 + z1) / 2, 4);
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true;
  m.renderOrder = LATE; // see the ground
  scene.add(m); return m;
}
slab(420, -2500, -8.2, 8.2, roadMat);
slab(140, 18, -62, -8.2, roadMat, 0.008);        // truck-stop lot
for (const dx of [0, -760]) slab(-104 + dx, -250 + dx, -62, -8.2, roadMat, 0.008); // dock yards

const stripeGeos = { white: [], yellow: [] };
function stripe(kind, x0, x1, z, w = 0.16) {
  const g = new THREE.PlaneGeometry(Math.abs(x1 - x0), w); g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0.02, z); stripeGeos[kind].push(g);
}
function stripeZ(kind, x, z0, z1, w = 0.16) {
  const g = new THREE.PlaneGeometry(w, Math.abs(z1 - z0)); g.rotateX(-Math.PI / 2);
  g.translate(x, 0.02, (z0 + z1) / 2); stripeGeos[kind].push(g);
}
for (let x = 420; x > -2500; x -= 12) { stripe('white', x, x - 3.2, 3.75, 0.14); stripe('white', x, x - 3.2, -3.75, 0.14); }
stripe('yellow', 420, -2500, 0.18, 0.12); stripe('yellow', 420, -2500, -0.18, 0.12);
stripe('white', 420, 150, -7.6); stripe('white', 0, -100, -7.6); stripe('white', -250, -860, -7.6); stripe('white', -1010, -2500, -7.6);
stripe('white', 420, -2500, 7.6);
for (const z of [-22.5, -27.1, -31.7, -36.3, -40.9, -45.5, -50.1, -54.7]) stripe('white', 96, 44, z, 0.14);
for (const dx of [0, -760]) {
  for (let k = -3; k <= 5; k++) { const x = -176 + dx + k * 8; stripeZ('yellow', x - 4, -61.8, -44, 0.14); }
}
const markMat = {
  white: new THREE.MeshStandardMaterial({ color: 0xd8dce3, roughness: 0.55, emissive: 0x15181e }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xe0a92c, roughness: 0.55, emissive: 0x1c1404 }),
};
for (const k of ['white', 'yellow']) {
  const m = new THREE.Mesh(mergeGeometries(stripeGeos[k]), markMat[k]); m.receiveShadow = true; scene.add(m);
}

/* ------------------------------------------------------------------ lamps (instanced) + light pools + wet streaks */
const lamps = [];
for (let x = 400; x > -2480; x -= 46) lamps.push(V3(x, 10, 10.2));
for (const [x, z] of [[34, -20], [74, -20], [114, -20], [34, -44], [74, -44], [114, -44], [54, -60], [100, -60]]) lamps.push(V3(x, 10, z));
for (const dx of [0, -760]) for (const [x, z] of [[-112, -14], [-150, -14], [-196, -14], [-236, -14], [-130, -40], [-215, -38]]) lamps.push(V3(x + dx, 10, z));
const lampTop = (p) => p.clone();

(function buildLamps() {
  const poleG = new THREE.CylinderGeometry(0.11, 0.16, 10, 10); poleG.translate(0, 5, 0);
  const armG = new THREE.BoxGeometry(2.2, 0.14, 0.14); armG.translate(1.0, 9.9, 0);
  const headG = new THREE.BoxGeometry(0.9, 0.16, 0.42); headG.translate(1.9, 9.8, 0);
  const pole = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: 0x3a404a, metalness: 0.6, roughness: 0.4 }), lamps.length);
  const arm = new THREE.InstancedMesh(armG, pole.material, lamps.length);
  const head = new THREE.InstancedMesh(headG, new THREE.MeshStandardMaterial({ color: 0xffd9a8, emissive: 0xffb062, emissiveIntensity: 2.5 }), lamps.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  lamps.forEach((p, i) => {
    const ang = p.z > 0 ? Math.PI / 2 : -Math.PI / 2; // arms reach over the road / lot
    q.setFromAxisAngle(V3(0, 1, 0), ang);
    m.compose(V3(p.x, 0, p.z), q, V3(1, 1, 1));
    pole.setMatrixAt(i, m); arm.setMatrixAt(i, m); head.setMatrixAt(i, m);
    const dir = p.z > 0 ? -1 : 1; p.z += dir * 1.9; p.y = 9.7; // light source = lamp head
  });
  pole.castShadow = true;
  scene.add(pole, arm, head);

  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff9a4a, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }), lamps.length);
  lamps.forEach((p, i) => { m.compose(V3(p.x, 0.03, p.z), new THREE.Quaternion(), V3(26, 1, 26)); pool.setMatrixAt(i, m); });
  scene.add(pool);
})();

const streaks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ map: streakTex, color: 0xffa35a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), lamps.length);
streaks.frustumCulled = false; scene.add(streaks);
const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _sUp = V3(0, 1, 0), _sPos = V3(), _sScale = V3();
function updateStreaks() {
  for (let i = 0; i < lamps.length; i++) {
    const p = lamps[i];
    const dx = camera.position.x - p.x, dz = camera.position.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    const len = clamp(d * 0.55, 6, 26);
    _sq.setFromAxisAngle(_sUp, Math.atan2(dx, dz));
    _sm.compose(_sPos.set(p.x + (dx / d) * len * 0.5, 0.035, p.z + (dz / d) * len * 0.5), _sq, _sScale.set(1.6, 1, len));
    streaks.setMatrixAt(i, _sm);
  }
  streaks.instanceMatrix.needsUpdate = true;
}

/* wet asphalt: a real mirror of the scene (lamps, trucks, headlights), smeared into vertical streaks and
   broken up by the asphalt grain and puddle mask. Desktop only — it renders the scene a second time at half size. */
let wet = null;
if (!MOBILE) {
  wet = new Reflector(new THREE.PlaneGeometry(520, 520), {
    textureWidth: Math.round(innerWidth * 0.5 * Math.min(1, renderScale)), textureHeight: Math.round(innerHeight * 0.5 * Math.min(1, renderScale)), clipBias: 0.003, multisample: 0,
    shader: {
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
        tWet: { value: asphaltRough }, tNrm: { value: PBR.asphalt.normalMap }, uStrength: { value: 0.75 }, uCam: { value: V3() } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        void main(){ vUv = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform sampler2D tWet; uniform sampler2D tNrm; uniform float uStrength; uniform vec3 uCam;
        varying vec4 vUv; varying vec3 vW;
        void main(){
          float puddle = 1.0 - smoothstep(0.25, 0.8, texture2D(tWet, vW.xz / 32.0).g / 0.8);
          float wetness = 0.38 + 0.62 * puddle;
          vec2 nrm = texture2D(tNrm, vW.xz / 4.0).xy - 0.5;
          vec2 uv = vUv.xy / vUv.w + nrm * 0.035 * (1.0 - puddle);
          // streak blur: long vertical smear on damp asphalt, nearly sharp in puddles
          float len = mix(0.06, 0.008, puddle);
          vec3 r = vec3(0.0); float wsum = 0.0;
          for (int i = -4; i <= 4; i++) { float t = float(i) / 4.0; float w = 1.0 - abs(t) * 0.7; r += texture2D(tDiffuse, uv + vec2(0.0, t * len)).rgb * w; wsum += w; }
          r /= wsum;
          vec3 v = normalize(uCam - vW);
          float fres = 0.08 + 0.92 * pow(1.0 - clamp(v.y, 0.0, 1.0), 4.0);
          float d = length(uCam.xz - vW.xz);
          float fade = 1.0 - smoothstep(120.0, 250.0, d);
          gl_FragColor = vec4(r * color * wetness * fres * uStrength * fade, 1.0);
        }`,
    },
  });
  wet.material.transparent = true; wet.material.blending = THREE.AdditiveBlending; wet.material.depthWrite = false;
  wet.rotation.x = -Math.PI / 2; wet.position.y = 0.04; wet.renderOrder = 1;
  wet.material.uniforms.color.value.setRGB(1, 1, 1);
  // the mirror pass reuses this frame's shadow maps instead of re-rendering them
  const mirror = wet.onBeforeRender;
  wet.onBeforeRender = (...a) => { const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; mirror(...a); renderer.shadowMap.autoUpdate = au; };
  scene.add(wet);
  streaks.material.opacity = 0.22; // the mirror now carries most of the lamp reflections
}
function updateWet() {
  if (!wet) return;
  wet.position.x = Math.round(camera.position.x / 4) * 4; wet.position.z = Math.round(camera.position.z / 4) * 4;
  wet.material.uniforms.uCam.value.copy(camera.position);
}

const lightPool = [];
for (let i = 0; i < (MOBILE ? 2 : 4); i++) { const l = new THREE.PointLight(0xffa255, 1400, 46, 2); scene.add(l); lightPool.push(l); }
// the pool's lights sit on the lamps nearest to `focus`, nearest first (same result as sorting all lamps,
// without allocating every frame)
const _near = lightPool.map(() => ({ p: null, d: Infinity }));
function assignLampLights(focus) {
  for (const n of _near) { n.p = null; n.d = Infinity; }
  for (const p of lamps) {
    const d = p.distanceToSquared(focus);
    if (d >= _near[_near.length - 1].d) continue;
    let k = _near.length - 1;
    while (k > 0 && _near[k - 1].d > d) { _near[k].p = _near[k - 1].p; _near[k].d = _near[k - 1].d; k--; }
    _near[k].p = p; _near[k].d = d;
  }
  for (let i = 0; i < lightPool.length; i++) lightPool[i].position.copy(_near[i].p);
}

const hemi = new THREE.HemisphereLight(0x22386e, 0x0a0b10, 0.65); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x9db2e6, 0.9);
moon.castShadow = true; moon.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(moon.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 });
moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.04;
scene.add(moon, moon.target);

/* ------------------------------------------------------------------ horizon: hills + city lights */
(function horizon() {
  const segs = 220, R = 1900, v = [], idx = [];
  const r = rand(5);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const hgt = 18 + 26 * Math.abs(Math.sin(a * 3.1) * Math.cos(a * 1.7)) + r() * 10;
    v.push(Math.cos(a) * R - 900, -2, Math.sin(a) * R, Math.cos(a) * R - 900, hgt, Math.sin(a) * R);
    if (i < segs) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx);
  const hills = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x050a1a, fog: false, side: THREE.DoubleSide }));
  scene.add(hills);
  const pts = [], cols = [];
  const c1 = new THREE.Color(1.0, 0.62, 0.3), c2 = new THREE.Color(0.85, 0.9, 1.0);
  for (let i = 0; i < 2600; i++) {
    const a = r() * Math.PI * 2, rr = 1500 + r() * 300;
    if (Math.abs(Math.sin(a)) < 0.25 && r() < 0.3) continue;
    pts.push(Math.cos(a) * rr - 900, 1 + r() * 7, Math.sin(a) * rr);
    const c = r() < 0.75 ? c1 : c2; cols.push(c.r, c.g, c.b);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  pg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  starMat = new THREE.PointsMaterial({ size: (2.2 * renderScale) / NATIVE, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, opacity: 0.85 });
  scene.add(new THREE.Points(pg, starMat));
})();

/* (no falling rain: its 2,400 one-pixel lines shimmered with jagged edges and kept the view from ever being still;
   the wet asphalt, puddle streaks and lamp haze carry the rainy night) */

/* ------------------------------------------------------------------ warehouses */
const DOCK_Z = -62, DOCK_H = 1.25;
const docks = {};
function buildWarehouse(cx, key) {
  const W0 = cx - 64, W1 = cx + 60, BACK = -124, H = 11.5;
  const g = new THREE.Group(); scene.add(g);
  const wallMat = pbrMat('steel', { color: 0xb4bfd0, roughness: 1, metalness: 0.55 }); wallMat.userData.tile = 2.6;
  const concrete = pbrMat('concrete', { color: 0x6c717a, roughness: 1, metalness: 0, envMapIntensity: 0.5 }); concrete.userData.tile = 3;
  const dark = new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.9 });
  const box = (x0, x1, y0, y1, z0, z1, mat, parent = g) => {
    const geo = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
    if (mat.userData.tile) worldUV(geo, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat.userData.tile);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const doorsX = []; for (let k = -3; k <= 5; k++) doorsX.push(cx + k * 8);
  const DW = 3.0, DH = 3.1, top = DOCK_H + DH;
  box(W0, W1, 0, DOCK_H, DOCK_Z, DOCK_Z - 0.3, concrete);
  box(W0, W1, top, H, DOCK_Z, DOCK_Z - 0.3, wallMat);
  let x = W0;
  for (const dx of doorsX) { box(x, dx - DW / 2, DOCK_H, top, DOCK_Z, DOCK_Z - 0.3, wallMat); x = dx + DW / 2; }
  box(x, W1, DOCK_H, top, DOCK_Z, DOCK_Z - 0.3, wallMat);
  box(W0 - 0.3, W0, 0, H, DOCK_Z, BACK, wallMat); box(W1, W1 + 0.3, 0, H, DOCK_Z, BACK, wallMat);
  box(W0 - 0.3, W1 + 0.3, H, H + 0.4, DOCK_Z + 0.4, BACK, new THREE.MeshStandardMaterial({ color: 0x1c2230, roughness: 0.8 }));
  box(W0 - 0.3, W1 + 0.3, H - 0.9, H, DOCK_Z + 0.02, DOCK_Z - 0.05, new THREE.MeshStandardMaterial({ color: 0x0c1d45, roughness: 0.5, metalness: 0.3 }));
  box(W0 - 0.3, W1 + 0.3, H - 0.95, H - 0.88, DOCK_Z + 0.05, DOCK_Z - 0.02, new THREE.MeshStandardMaterial({ color: 0xff7a3a, emissive: 0xff6a2a, emissiveIntensity: 2.2 }));

  // interior shell, floor, racks, high bays
  const innerGeo = new THREE.BoxGeometry(W1 - W0, H, BACK - DOCK_Z); worldUV(innerGeo, (W0 + W1) / 2, H / 2, (DOCK_Z + BACK) / 2, 2.6);
  const inner = new THREE.Mesh(innerGeo, pbrMat('steel', { color: 0x6c7686, roughness: 1, metalness: 0.4, side: THREE.BackSide }));
  inner.position.set((W0 + W1) / 2, H / 2, (DOCK_Z + BACK) / 2 - 0.31); g.add(inner);
  const floorGeo = new THREE.PlaneGeometry(W1 - W0, Math.abs(BACK - DOCK_Z)); planeUV(floorGeo, (W0 + W1) / 2, -(DOCK_Z + BACK) / 2, 3.5);
  // sealed warehouse floor: same concrete, but the roughness map is scaled down so the bay lights reflect
  const floor = new THREE.Mesh(floorGeo, pbrMat('concrete', { color: 0x80868e, roughness: 0.62, metalness: 0, envMapIntensity: 0.45 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set((W0 + W1) / 2, DOCK_H, (DOCK_Z + BACK) / 2 - 0.3); floor.receiveShadow = true; g.add(floor);
  const bay = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.08, 0.5), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xeaf1ff, emissiveIntensity: 3 }), 60);
  let bi = 0; const m4 = new THREE.Matrix4();
  for (let ix = 0; ix < 10; ix++) for (let iz = 0; iz < 6; iz++) { m4.makeTranslation(W0 + 8 + ix * 12, H - 0.5, DOCK_Z - 6 - iz * 9.5); bay.setMatrixAt(bi++, m4); }
  g.add(bay);

  // dock hardware for every door
  const sealMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.95 });
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xc5ccd6, map: doorTex, roughness: 0.5, metalness: 0.4 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffc27a, emissiveIntensity: 9 });
  const doorPanels = {};
  for (const dx of doorsX) {
    box(dx - DW / 2 - 0.42, dx - DW / 2, DOCK_H - 0.2, top + 0.2, DOCK_Z + 0.45, DOCK_Z, sealMat);
    box(dx + DW / 2, dx + DW / 2 + 0.42, DOCK_H - 0.2, top + 0.2, DOCK_Z + 0.45, DOCK_Z, sealMat);
    box(dx - DW / 2 - 0.42, dx + DW / 2 + 0.42, top, top + 0.62, DOCK_Z + 0.45, DOCK_Z, sealMat);
    box(dx - 1.45, dx - 1.1, 0.75, 1.15, DOCK_Z + 0.2, DOCK_Z, sealMat); box(dx + 1.1, dx + 1.45, 0.75, 1.15, DOCK_Z + 0.2, DOCK_Z, sealMat);
    const p = box(dx - DW / 2, dx + DW / 2, DOCK_H, top, DOCK_Z - 0.4, DOCK_Z - 0.46, panelMat);
    doorPanels[dx] = p;
    box(dx + 1.9, dx + 2.2, top + 0.9, top + 1.05, DOCK_Z + 0.9, DOCK_Z, dark);
    box(dx + 1.95, dx + 2.25, top + 0.78, top + 0.9, DOCK_Z + 0.95, DOCK_Z + 0.65, lampMat);
  }
  // racks inside
  const upright = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 6.6, 0.1), new THREE.MeshStandardMaterial({ color: 0x1f4fb8, roughness: 0.5, metalness: 0.4 }), 400);
  const beam = new THREE.InstancedMesh(new THREE.BoxGeometry(2.7, 0.14, 0.08), new THREE.MeshStandardMaterial({ color: 0xf07a28, roughness: 0.5, metalness: 0.3 }), 800);
  let ui = 0, bi2 = 0;
  const rackSlots = [];
  for (const rz of [-84, -86.4, -98, -100.4, -112, -114.4]) {
    for (let k = 0; k < 30; k++) {
      const x0 = W0 + 8 + k * 2.8;
      if (ui < 400) { m4.makeTranslation(x0, DOCK_H + 3.3, rz); upright.setMatrixAt(ui++, m4); }
      for (const lv of [0.15, 2.3, 4.45]) {
        for (const zz of [rz + 0.05, rz - 0.05]) if (bi2 < 800 && k < 29) { m4.makeTranslation(x0 + 1.4, DOCK_H + lv + 0.9, zz + (zz > rz ? 0.5 : -0.5) * 0); beam.setMatrixAt(bi2++, m4); }
        if (k < 29 && (k + lv * 3) % 5 !== 0) rackSlots.push(V3(x0 + 1.4, DOCK_H + lv + (lv > 0.2 ? 0.98 : 0), rz + (rz % 1 === 0 ? 0.6 : -0.6)));
      }
    }
  }
  upright.count = ui; beam.count = bi2; g.add(upright, beam);

  // forklift + staging
  docks[key] = { cx, doorPanels, rackSlots, group: g, stage: [V3(cx - 1.7, DOCK_H, -70.5), V3(cx, DOCK_H, -70.5), V3(cx + 1.7, DOCK_H, -70.5)] };
  return docks[key];
}
buildWarehouse(-176, 'A');
buildWarehouse(-936, 'B');

const dockLights = [new THREE.PointLight(0xe6efff, 900, 40, 2), new THREE.PointLight(0xe6efff, 600, 34, 2)];
dockLights.forEach((l) => scene.add(l));
const dockSpot = new THREE.SpotLight(0xffc68a, 2600, 40, 0.75, 0.6, 1.6); scene.add(dockSpot, dockSpot.target);

/* ------------------------------------------------------------------ truck assets */
const NAME_DYNAMIC = /^(wheel_(FL|FR|D[01][LR])|twheel_[01][LR]|door_[LR]|fork_carriage|fk_wheel[FR]_[LR])$/;
const MAT = {};
function makeMaterials(img) {
  const trailerSide = canvasTex(4096, 640, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#f4f6f8'); bg.addColorStop(1, '#e3e7ec');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const lh = h * 0.74, lw = lh * (img.color.width / img.color.height);
    g.drawImage(img.color, w * 0.40 - lw / 2, h * 0.13, lw, lh);
    const sw = g.createLinearGradient(w * 0.62, 0, w, 0); sw.addColorStop(0, 'rgba(243,163,58,0)'); sw.addColorStop(0.3, '#f3a33a'); sw.addColorStop(1, '#ff6a3d');
    g.fillStyle = sw; g.beginPath(); g.moveTo(w * 0.62, h * 0.86); g.bezierCurveTo(w * 0.8, h * 0.84, w * 0.9, h * 0.62, w, h * 0.3); g.lineTo(w, h * 0.46); g.bezierCurveTo(w * 0.9, h * 0.74, w * 0.8, h * 0.9, w * 0.62, h * 0.9); g.fill();
    // Montserrat is self-hosted by next/font under a generated family name: read it from the CSS variable
    const wide = getComputedStyle(document.documentElement).getPropertyValue('--font-montserrat').trim() || 'Montserrat';
    g.fillStyle = '#0c1d45'; g.font = `800 46px ${wide}, Arial, sans-serif`; g.textAlign = 'left';
    g.fillText('OTR · DRY VAN · 48 STATES', w * 0.035, h * 0.9);
    g.textAlign = 'right'; g.fillText('+1 (513) 206-5093', w * 0.975, h * 0.15);
  }, { flipY: false });
  const cabLogo = canvasTex(1024, 512, (g, w, h) => {
    const lw = w * 0.92, lh = lw * (img.color.height / img.color.width);
    g.drawImage(img.color, (w - lw) / 2, (h - lh) / 2, lw, lh);
  }, { flipY: false });
  const badge = canvasTex(512, 512, (g, w) => {
    const r = w / 2;
    const ring = g.createLinearGradient(0, 0, w, w); ring.addColorStop(0, '#f4f6f9'); ring.addColorStop(0.5, '#8d96a3'); ring.addColorStop(1, '#eef1f5');
    g.fillStyle = ring; g.beginPath(); g.arc(r, r, r, 0, 7); g.fill();
    g.fillStyle = '#0c1d45'; g.beginPath(); g.arc(r, r, r * 0.88, 0, 7); g.fill();
    const mw = w * 0.66, mh = mw * (img.mark.height / img.mark.width);
    g.drawImage(img.mark, r - mw / 2, r - mh / 2, mw, mh);
  }, { flipY: false });
  Object.assign(MAT, {
    paint_pearl: new THREE.MeshPhysicalMaterial({ color: 0xe7eaee, metalness: 0.22, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.09, side: THREE.DoubleSide }),
    badge: new THREE.MeshStandardMaterial({ map: badge, metalness: 0.55, roughness: 0.25, polygonOffset: true, polygonOffsetFactor: -2 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xeef1f5, metalness: 1, roughness: 0.06, side: THREE.DoubleSide }),
    bumper: new THREE.MeshStandardMaterial({ color: 0xcfd4db, metalness: 0.92, roughness: 0.16 }),
    alu: new THREE.MeshStandardMaterial({ color: 0xcfd4db, metalness: 0.92, roughness: 0.24, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x05080f, metalness: 0.3, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.0, emissive: 0x000000 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.86, side: THREE.DoubleSide }),
    trim_dark: new THREE.MeshStandardMaterial({ color: 0x191c23, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide }),
    steel_dark: new THREE.MeshStandardMaterial({ color: 0x2b2f37, roughness: 0.5, metalness: 0.55, side: THREE.DoubleSide }),
    headlight: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d6, emissiveIntensity: 3.2, side: THREE.DoubleSide }),
    marker_amber: new THREE.MeshStandardMaterial({ color: 0xffae3a, emissive: 0xff9226, emissiveIntensity: 9 }),
    tail_red: new THREE.MeshStandardMaterial({ color: 0xc4141a, emissive: 0xff1a12, emissiveIntensity: 3.5 }),
    trailer_white: new THREE.MeshPhysicalMaterial({ color: 0xeef0f3, metalness: 0.06, roughness: 0.44, clearcoat: 0.2, clearcoatRoughness: 0.2 }),
    trailer_side: new THREE.MeshPhysicalMaterial({ map: trailerSide, metalness: 0.15, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.1 }),
    cab_logo: new THREE.MeshStandardMaterial({ map: cabLogo, transparent: true, roughness: 0.25, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
    trailer_interior: new THREE.MeshStandardMaterial({ color: 0x9a9da2, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }),
    trailer_floor: new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.8, side: THREE.DoubleSide }),
    wrap: new THREE.MeshPhysicalMaterial({ color: 0xe6edf5, roughness: 0.2, transparent: true, opacity: 0.5, clearcoat: 0.6, depthWrite: false }),
    fork_orange: new THREE.MeshStandardMaterial({ color: 0xf08a2a, roughness: 0.42, metalness: 0.15 }),
  });
}

function bake(node) {
  node.updateMatrixWorld(true);
  const inv = node.matrixWorld.clone().invert();
  const groups = new Map(), drop = [];
  (function walk(o) {
    for (const c of [...o.children]) {
      if (NAME_DYNAMIC.test(c.name)) { bake(c); continue; }
      if (c.isMesh) {
        const src = c.material;
        const mat = MAT[src.name] || src;
        if (!MAT[src.name] && /trim|steel|skirt|tape|rubber/.test(src.name)) mat.side = THREE.DoubleSide;
        const geo = c.geometry.clone();
        geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld));
        for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
        if (!mat.map) geo.deleteAttribute('uv');
        const key = mat.uuid;
        if (!groups.has(key)) groups.set(key, { mat, geos: [] });
        groups.get(key).geos.push(geo.index ? geo : geo);
        drop.push(c);
      }
      walk(c);
    }
  })(node);
  drop.forEach((c) => c.parent.remove(c));
  for (const { mat, geos } of groups.values()) {
    const merged = mergeGeometries(geos.map((g) => (g.index ? g : g)), false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = !mat.transparent; mesh.receiveShadow = true;
    node.add(mesh);
  }
  // prune empty non-dynamic groups
  const empties = [];
  node.traverse((o) => { if (!o.isMesh && o !== node && !NAME_DYNAMIC.test(o.name) && o.children.length === 0) empties.push(o); });
  empties.forEach((o) => o.removeFromParent());
}

/* ------------------------------------------------------------------ rig: tractor + trailer pose from a path */
const KP = 0;           // tractor origin sits on the fifth-wheel centre (Volvo build)
const TRACTOR_Y = -0.06; // seat the 1.37 m fifth wheel under the trailer's 1.32 m deck (tyres squat 6 cm)
const R_TRACTOR = 0.554, R_TRAILER = 0.528;
const AXLE = 12.8;      // kingpin → trailer tandem centre
class Rig {
  constructor(tractor, trailer) {
    this.tractor = tractor; this.trailer = trailer;
    this.wheels = []; this.steer = []; this.twheels = [];
    tractor.traverse((o) => { if (/^wheel_/.test(o.name)) { o.rotation.order = 'YXZ'; (/F[LR]$/.test(o.name) ? this.steer : this.wheels).push(o); } });
    trailer.traverse((o) => { if (/^twheel_/.test(o.name)) { o.rotation.order = 'YXZ'; this.twheels.push(o); } });
    this.doors = ['door_L', 'door_R'].map((n) => trailer.getObjectByName(n));
    this.dist = 0; this.tdist = 0; this.hasPrev = false; this.prevK = V3(); this.prevA = V3();
    this.K = V3(); this.h = V3(1, 0, 0); this.t = V3(1, 0, 0);
    this._d = V3(); this._e = V3(); // scratch: setPose runs every frame and allocates nothing
  }
  setPose(K, h, A, steer = 0) {
    if (this.hasPrev) {
      this.dist += this._d.subVectors(K, this.prevK).dot(h);
      const tdir = this._d.subVectors(K, A).normalize();
      this.tdist += this._e.subVectors(A, this.prevA).dot(tdir);
    }
    this.prevK.copy(K); this.prevA.copy(A); this.hasPrev = true;
    this.K.copy(K); this.h.copy(h).normalize();
    this.tractor.position.copy(K).addScaledVector(this.h, -KP); this.tractor.position.y = TRACTOR_Y;
    this.tractor.rotation.y = Math.atan2(-this.h.z, this.h.x);
    this.t.copy(K).sub(A).setY(0).normalize();
    this.trailer.position.copy(K);
    this.trailer.rotation.y = Math.atan2(-this.t.z, this.t.x);
    const spin = -this.dist / R_TRACTOR, tspin = -this.tdist / R_TRAILER;
    for (const w of this.wheels) w.rotation.z = spin;
    for (const w of this.steer) { w.rotation.z = spin; w.rotation.y = steer; }
    for (const w of this.twheels) w.rotation.z = tspin;
  }
  setDoors(open) { // 0 closed → 1 folded flat against the sides
    const a = sstep(0, 1, open) * Math.PI * 1.5;
    if (this.doors[0]) this.doors[0].rotation.y = -a;
    if (this.doors[1]) this.doors[1].rotation.y = a;
  }
}

/* ------------------------------------------------------------------ paths */
const P = (pts) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => V3(x, 0, z)), false, 'centripetal');
const shift = (pts, dx) => pts.map(([x, z]) => [x + dx, z]);
// The per-frame path helpers write into the vector they are given (three's Curve.getTangent allocates two points
// per call; tangentAt is the same computation into scratch vectors), so a frame allocates nothing for the GC.
const _ta = V3(), _tb = V3(), _pt = V3();
function tangentAt(c, u, target) {
  const t = c.getUtoTmapping(u), d = 0.0001;
  const t1 = t - d < 0 ? 0 : t - d, t2 = t + d > 1 ? 1 : t + d;
  return target.copy(c.getPoint(t2, _tb)).sub(c.getPoint(t1, _ta)).normalize();
}
function pointAtS(c, s, target = V3()) {
  const L = c.getLength();
  if (s < 0) return c.getPointAt(0, target).addScaledVector(tangentAt(c, 0, _pt), s);
  if (s > L) return c.getPointAt(1, target).addScaledVector(tangentAt(c, 1, _pt), s - L);
  return c.getPointAt(s / L, target);
}
function tangentAtS(c, s, target = V3()) { return tangentAt(c, clamp(s / c.getLength(), 0, 1), target); }
function sOf(c, x, z) {
  const L = c.getLength(); let best = 0, bd = Infinity;
  for (let i = 0; i <= 4000; i++) { const p = c.getPointAt(i / 4000); const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i / 4000; } }
  return best * L;
}
const DX = -760;
const lotApproach = [[-100, -5.6], [-118, -8], [-128, -16], [-138, -24], [-150, -27], [-168, -27], [-186, -26], [-198, -21], [-206, -14]];
const dockLane = (cx) => [[cx - 8, -30], [cx - 2.5, -38], [cx - 0.3, -46], [cx, -54], [cx, -62], [cx, -75], [cx, -95]];
const pullOut = (cx) => [[cx, -95], [cx, -75], [cx, -60], [cx, -46.8], [cx, -34], [cx - 1.5, -22], [cx - 6, -12.5], [cx - 15, -6.6], [cx - 30, -5.6]];

const F1 = P([[330, -5.6], [200, -5.6], [150, -5.6], [132, -9], [124, -18], [114, -28], [100, -33.6], [80, -34], [62, -34], [48, -34], [38, -31], [30, -24], [24, -14], [16, -7], [4, -5.6], [-60, -5.6], ...lotApproach]);
function retrace(curve, len = 14) { const L = curve.getLength(), out = []; for (let d = 0; d <= len; d += 2) { const p = curve.getPointAt((L - d) / L); out.push([p.x, p.z]); } return out; }
const R1 = P([...retrace(F1), ...dockLane(-176)]);
const F2 = P([...pullOut(-176), [-400, -5.6], [-700, -5.6], ...shift(lotApproach, DX)]);
const R2 = P([...retrace(F2), ...dockLane(-936)]);
const F3 = P([...pullOut(-936), [-1200, -5.6], [-1700, -5.6], [-2300, -5.6]]);

const S = {
  park: sOf(F1, 62, -34),
  dockA: sOf(R1, -176, -46.8), startA: sOf(F2, -176, -46.8),
  dockB: sOf(R2, -936, -46.8), startB: sOf(F3, -936, -46.8),
};
S.introFrom = S.park - 150;
S.far = sOf(F3, -1480, -5.6);

const SEG = [
  { p0: 0.0, p1: 0.165, c: F1, s0: S.park, s1: F1.getLength(), dir: 1, e: inOut },
  { p0: 0.17, p1: 0.232, c: R1, s0: 0, s1: S.dockA, dir: -1, e: inOut },
  { p0: 0.378, p1: 0.64, c: F2, s0: S.startA, s1: F2.getLength(), dir: 1, e: inOut },
  { p0: 0.645, p1: 0.69, c: R2, s0: 0, s1: S.dockB, dir: -1, e: inOut },
  { p0: 0.835, p1: 1.0, c: F3, s0: S.startB, s1: S.far, dir: 1, e: inQuad },
];
// both return shared objects that are overwritten by the next call: read them before calling again
const _st = { c: null, s: 0, dir: 1 };
function truckState(p, introS = null) {
  if (introS !== null) { _st.c = F1; _st.s = introS; _st.dir = 1; return _st; }
  let seg = SEG[0];
  for (const sg of SEG) if (p >= sg.p0) seg = sg;
  const t = (p - seg.p0) / (seg.p1 - seg.p0);
  _st.c = seg.c; _st.s = lerp(seg.s0, seg.s1, seg.e(clamp(t, 0, 1))); _st.dir = seg.dir;
  return _st;
}
const _pose = { K: V3(), h: V3(), A: V3(), steer: 0 }, _t1 = V3(), _t2 = V3();
function poseFrom({ c, s, dir }, out = _pose) {
  pointAtS(c, s, out.K);
  tangentAtS(c, s, out.h).multiplyScalar(dir);
  pointAtS(c, s - dir * AXLE, out.A);
  const t2 = tangentAtS(c, s + 1.5, _t2), t1 = tangentAtS(c, s - 1.5, _t1);
  const dth = Math.atan2(t1.x * t2.z - t1.z * t2.x, t1.x * t2.x + t1.z * t2.z) / 3;
  out.steer = clamp(-Math.atan(6.4 * dth) * dir, -0.6, 0.6);
  return out;
}

/* ------------------------------------------------------------------ camera: shot list
   Each shot runs over a slice of the story and is joined to the next one by a hard cut, like an edit.
   Key kinds (positions are [forward, up, left] in metres, relative to the truck's fifth wheel):
     f  — car-mount: camera and target ride with the truck
     at — tripod: camera planted where the truck will be at story point `at`; `t` = look at the live truck
     w  — tripod in world coordinates (with `t`: pans to follow the live truck)
   fov is the vertical lens angle on a 16:10 screen; narrow screens get a wider lens automatically. */
const SHOTS = [
  // PAY — leaving the truck stop
  { p0: 0.0, name: 'hero push-in', A: { f: [[15, 2.1, 9.5], [1, 3.2, 0]] }, B: { f: [[10.5, 0.85, 5.6], [3, 2.4, 0]] }, fov: [36, 40] },
  { p0: 0.055, name: 'drive-by', A: { at: 0.098, o: [7, 0.9, 6.5], t: [4, 2.2, 0] }, B: { at: 0.098, o: [6, 0.8, 7.2], t: [-3, 2.4, 0] }, fov: [30, 38], ease: 'lin' },
  { p0: 0.105, name: 'helicopter follow', A: { f: [[-30, 17, 15], [8, 0, -2]] }, B: { f: [[-12, 10, 19], [10, 1, 0]] }, fov: [40, 40], ease: 'lin' },
  // HOOK & DROP — back in, load, pull out
  { p0: 0.168, name: 'dock POV, trailer backs in', A: { w: [[-171.2, 0.75, -57.2], [-176.2, 2.4, -38]] }, B: { w: [[-172, 0.95, -57.8], [-176, 2.4, -48]] }, fov: [44, 40], roll: [0.05, 0.02] },
  { p0: 0.232, name: 'door rises (inside)', A: { w: [[-170.6, 1.75, -66.4], [-176, 3.0, -61]] }, B: { w: [[-171.3, 1.95, -67.8], [-176, 2.7, -61]] }, fov: [42, 40] },
  { p0: 0.29, name: 'crane over the forklift', A: { w: [[-171, 2.9, -74], [-176, 2.0, -62]] }, B: { w: [[-171.6, 6.2, -79], [-176, 1.6, -63]] }, fov: [40, 42] },
  { p0: 0.37, name: 'wheel-level tracking', A: { f: [[-3, 0.6, 3.3], [7, 1.4, 0.4]] }, B: { f: [[2, 0.55, 3.1], [11, 1.6, 0]] }, fov: [50, 46], shake: 0.025 },
  // WHY — the highway
  { p0: 0.44, name: 'long-lens side tracking', A: { f: [[9, 2.4, 40], [-1, 2.2, 0]] }, B: { f: [[2, 2.0, 37], [-3, 2.2, 0]] }, fov: [14, 15], ease: 'lin' },
  { p0: 0.5, name: 'helicopter sweep', A: { f: [[20, 15, 17], [0, 1.5, 0]] }, B: { f: [[-8, 9, 21], [4, 1.5, 0]] }, fov: [36, 38], ease: 'lin' },
  // 24/7 — warm cab at night, then the chase
  { p0: 0.555, name: 'cab glide', A: { f: [[10, 3.8, 7.5], [3, 2.6, 0]] }, B: { f: [[5.5, 3.5, 8], [1.5, 2.8, 0]] }, fov: [32, 30], shake: 0.01 },
  { p0: 0.6, name: 'low rear chase', A: { f: [[-26, 1.1, -2.6], [0, 2.6, 0]] }, B: { f: [[-21, 0.9, -2.0], [4, 2.7, 0]] }, fov: [30, 32], shake: 0.02, ease: 'lin' },
  // NO CHASING — unload at B
  { p0: 0.643, name: 'high three-quarter backing', A: { w: [[-936 + 16, 12, -28]], t: [-6, 1.5, 0] }, B: { w: [[-936 + 11, 8.5, -35]], t: [-8, 1.5, 0] }, fov: [40, 38] },
  { p0: 0.69, name: 'dock floor profile', A: { w: [[-927, 2.4, -76], [-936.5, 1.9, -64]] }, B: { w: [[-928.5, 2.2, -74.5], [-936.5, 2.1, -63.5]] }, fov: [40, 40] },
  { p0: 0.815, name: 'pull-away past the lens', A: { w: [[-936 - 10, 1.2, -38]], t: [4, 2.2, 0] }, B: { w: [[-936 - 7, 1.0, -31]], t: [-2, 2.4, 0] }, fov: [40, 46], cones: 0 },
  // POWER — the road home
  { p0: 0.86, name: 'bumper-cam at speed', A: { f: [[9.5, 0.5, 2.7], [0, 1.7, 0.6]] }, B: { f: [[8.4, 0.55, 3.0], [-4, 1.9, 0.4]] }, fov: [46, 44], shake: 0.03 },
  { p0: 0.93, name: 'roadside pass, whip-pan into the sunset', A: { w: [[-1432, 1.1, -1.6]], t: [4, 2.0, 0] }, B: { w: [[-1432, 1.6, -1.8]], t: [-6, 2.6, 0] }, fov: [26, 22], ease: 'lin' },
];
SHOTS.forEach((sh, i) => (sh.p1 = SHOTS[i + 1] ? SHOTS[i + 1].p0 : 1));
const INTRO_CAM = { w: [[168, 26, 22], [120, 0, -16]] };

const anchors = new Map();
function anchorAt(pA) {
  if (!anchors.has(pA)) { const ps = poseFrom(truckState(pA), { K: V3(), h: V3(), A: V3(), steer: 0 }); anchors.set(pA, { K: ps.K, h: ps.h }); }
  return anchors.get(pA);
}
// a point in the truck's frame ([forward, up, left] from K along h), written into `out`
const _left = V3();
function inFrame(K, h, v, out) {
  _left.set(h.z, 0, -h.x);
  out.copy(K).addScaledVector(h, v[0]); out.y += v[1];
  return out.addScaledVector(_left, v[2]);
}
// camera position + look-at point of a shot key, written into `out` ({ o, l })
function keyPose(key, rig, out) {
  if (key.w) {
    out.o.fromArray(key.w[0]);
    if (key.t) inFrame(rig.K, rig.h, key.t, out.l); else out.l.fromArray(key.w[1]);
    return out;
  }
  if (key.f) { inFrame(rig.K, rig.h, key.f[0], out.o); inFrame(rig.K, rig.h, key.f[1], out.l); return out; }
  const an = anchorAt(key.at);
  inFrame(an.K, an.h, key.o, out.o);
  if (key.t) inFrame(rig.K, rig.h, key.t, out.l); else inFrame(an.K, an.h, key.l, out.l);
  return out;
}
function shotAt(p) { let sh = SHOTS[0]; for (const s2 of SHOTS) if (p >= s2.p0) sh = s2; return sh; }
// narrow (portrait) screens get a wider lens so the truck still fits across
function lensFor(fov) { const a = camera.aspect; return Math.min(72, fov * lerp(1.55, 1, clamp((a - 0.46) / (1.6 - 0.46), 0, 1))); }
const _kA = { o: V3(), l: V3() }, _kB = { o: V3(), l: V3() }, _kI = { o: V3(), l: V3() }, _kJ = { o: V3(), l: V3() };
const _cam = { shot: null, t: 0, o: null, l: null, fov: 0, roll: 0 };
// the camera target for story point p (a shared object, rewritten every frame)
function cameraFor(p, rig) {
  const sh = shotAt(p);
  const raw = clamp((p - sh.p0) / (sh.p1 - sh.p0), 0, 1);
  const t = sh.ease === 'lin' ? raw : inOut(raw);
  const A = keyPose(sh.A, rig, _kA), B = keyPose(sh.B, rig, _kB);
  _cam.shot = sh; _cam.t = t; _cam.o = A.o.lerp(B.o, t); _cam.l = A.l.lerp(B.l, t);
  _cam.fov = lerp(sh.fov[0], sh.fov[1], t); _cam.roll = sh.roll ? lerp(sh.roll[0], sh.roll[1], t) : 0;
  return _cam;
}

/* ------------------------------------------------------------------ forklift + pallets */
const PALLET_OFF = 1.0;  // forklift origin → pallet centre along forks
function slotLocal(row, side) { return V3(0.25 - 1.2 * row, 1.46, -side * 0.52); }
const DYN_SLOTS = [slotLocal(11, 1), slotLocal(12, -1), slotLocal(12, 1)];
const STATIC_SLOTS = []; for (let r = 0; r <= 10; r++) STATIC_SLOTS.push(slotLocal(r, 1), slotLocal(r, -1)); STATIC_SLOTS.push(slotLocal(11, -1));
const LOAD = { p0: 0.255, p1: 0.358 }, UNLOAD = { p0: 0.708, p1: 0.808 };

const _fkFrom = V3(), _fkTo = V3(), _fork = { fk: V3(), lift: 0, carry: false };
function forkCycle(t, from, to, loaded) {
  // from = pallet centre at start, to = pallet centre at end. Forklift faces +Z (into the trailer).
  // returns { fk: origin, lift, carry } (a shared object, rewritten by the next call)
  const fkFrom = _fkFrom.copy(from).setZ(from.z - PALLET_OFF), fkTo = _fkTo.copy(to).setZ(to.z - PALLET_OFF);
  const pos = _fork.fk;
  let lift, carry;
  if (t < 0.1) { pos.copy(fkFrom); lift = loaded ? sstep(0, 0.1, t) * 0.22 : 0; carry = loaded; }
  else if (t < 0.45) { const u = inOut((t - 0.1) / 0.35); pos.copy(fkFrom).lerp(fkTo, u); pos.x = lerp(fkFrom.x, fkTo.x, sstep(0, 0.6, u)); lift = loaded ? 0.22 : 0.0; carry = loaded; }
  else if (t < 0.55) { pos.copy(fkTo); const u = (t - 0.45) / 0.1; lift = loaded ? 0.22 * (1 - u) : 0.22 * u; carry = true; }
  else if (t < 0.9) { const u = inOut((t - 0.55) / 0.35); pos.copy(fkTo).lerp(fkFrom, u); pos.x = lerp(fkTo.x, fkFrom.x, sstep(0.4, 1, u)); lift = loaded ? 0 : 0.22; carry = !loaded; }
  else { pos.copy(fkFrom); const u = (t - 0.9) / 0.1; lift = loaded ? 0 : 0.22 * (1 - u); carry = !loaded && u < 1; }
  pos.y = lerp(DOCK_H, 1.46, sstep(-62.6, -61.7, pos.z + PALLET_OFF * 0.5)); // the dock floor meets the trailer bed
  _fork.lift = lift; _fork.carry = carry;
  return _fork;
}

/* ------------------------------------------------------------------ assemble the world once assets load */
let rig = null, traffic = [], forks = {}, pallets = [], cargoInst = null, headCones = [], spot = [];
const world = { ready: false };
// background props that the lower quality tiers simplify (parked + oncoming rigs, rack pallets)
const lod = { tractors: [], trailers: [], racks: [], mats: new Map(), swap: new Map() };
// Background rigs on tiers 0–1: the same tractor simplified to a quarter of its triangles (tractor-lod.glb, made
// with gltf-transform simplify; its textures are 8 px placeholders, the full model's materials are used instead).
// Six full tractors are ~2.1M triangles, drawn again for the shadow map and the wet mirror (~10 ms of the opening
// shot on an Intel UHD 730), but on tier 2 the simplified fairing shows on the parked rigs next to the hero truck.
// Loaded with the other assets, so lowering the tier during the boot benchmark does not wait for the network.
let lodGltf = null;
const dynName = (o) => { for (let a = o.parent; a; a = a.parent) if (NAME_DYNAMIC.test(a.name)) return a.name; return ''; };
function useLodTractors(gltf) {
  const t = gltf.scene.getObjectByName('Tractor'); t.removeFromParent(); t.position.set(0, 0, 0);
  t.traverse((m) => { if (m.isMesh && lod.mats.has(m.material.name)) m.material = lod.mats.get(m.material.name); });
  bake(t);
  const geo = new Map();
  t.traverse((m) => m.isMesh && geo.set(dynName(m) + '|' + m.material.uuid, m.geometry));
  for (const tr of lod.tractors) tr.traverse((m) => {
    if (!m.isMesh) return;
    const g = geo.get(dynName(m) + '|' + (lod.swap.get(m.material) || m.material).uuid);
    if (g) { detailSwaps.push({ mesh: m, full: m.geometry, lite: g }); m.geometry = g; }
  });
}
// meshes the lower tiers draw simplified
const detailSwaps = [];
// detail nobody can see, dropped on every tier: background cab interiors are hidden behind opaque tinted glass, and
// the parked, docked and oncoming trailers stay closed (their cargo instances are only the hero trailer's business)
function hideUnseen() {
  for (const tr of lod.tractors) tr.traverse((m) => { if (m.isMesh && m.material?.name === 'interior') m.visible = false; });
  for (const tl of lod.trailers) tl.traverse((m) => { if (m.isInstancedMesh) m.visible = false; });
}

function cone(len = 26, rad = 4.2) {
  const g = new THREE.ConeGeometry(rad, len, 28, 1, true);
  g.translate(0, -len / 2, 0); g.rotateZ(Math.PI / 2 - 0.05);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uLen: { value: len }, uI: { value: 1 } },
    vertexShader: `varying float vA; varying vec3 vN; varying vec3 vV; void main(){ vA = position.x; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uLen; uniform float uI; varying float vA; varying vec3 vN; varying vec3 vV;
      void main(){ float a = clamp(vA/uLen,0.,1.); float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
      float al = pow(1.-a, 2.2) * f * 0.035 * uI; gl_FragColor = vec4(vec3(1.0,0.86,0.66)*al, al); }`,
  });
  return new THREE.Mesh(g, m);
}

function assemble(gltf, tractorGltf, imgs) {
  makeMaterials(imgs);
  const root = gltf.scene;
  const tractor = tractorGltf.scene.getObjectByName('Tractor'), trailer = root.getObjectByName('Trailer');
  const forklift = root.getObjectByName('Forklift'), pallet = root.getObjectByName('Pallet');
  tractorGltf.scene.traverse((m) => m.isMesh && lod.mats.set(m.material.name, m.material));
  for (const o of [tractor, trailer, forklift, pallet]) { o.removeFromParent(); o.position.set(0, 0, 0); bake(o); }

  // contact shadows: soft dark footprints so the rigs sit on the asphalt instead of floating (cloned with every copy)
  const shadowTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.shadowColor = '#000'; g.shadowBlur = 46;
    g.beginPath(); g.roundRect(56, 56, w - 112, h - 112, 40); g.fill();
  }, { srgb: false });
  const shadowMat = (o) => new THREE.MeshBasicMaterial({ map: shadowTex, color: 0x000000, transparent: true, opacity: o, depthWrite: false });
  const footprint = (parent, x0, x1, half, y, o) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat(o));
    m.scale.set((x1 - x0) * 1.5, 1, half * 2 * 1.5); m.position.set((x0 + x1) / 2, y, 0); m.renderOrder = 2; parent.add(m);
  };
  const ty = 0.05 - TRACTOR_Y;
  footprint(tractor, -1.3, 7.1, 1.35, ty, 0.55);   // whole cab footprint
  footprint(tractor, 5.0, 6.4, 1.3, ty, 0.5);      // steer axle
  footprint(tractor, -1.4, 1.2, 1.35, ty, 0.6);    // drive tandem
  footprint(trailer, -15.15, 0.9, 1.3, 0.05, 0.38); // trailer body
  footprint(trailer, -14.1, -11.5, 1.35, 0.05, 0.6); // trailer tandem

  rig = new Rig(tractor, trailer); scene.add(tractor, trailer);

  // cargo already on board (shipper-loaded)
  const pMeshes = []; pallet.traverse((o) => o.isMesh && pMeshes.push(o));
  cargoInst = pMeshes.map((pm) => { const im = new THREE.InstancedMesh(pm.geometry, pm.material, STATIC_SLOTS.length); STATIC_SLOTS.forEach((sl, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(sl.x, sl.y, sl.z))); trailer.add(im); return im; });
  // racks inside both warehouses
  for (const key of ['A', 'B']) {
    const slots = docks[key].rackSlots;
    pMeshes.forEach((pm) => { const im = new THREE.InstancedMesh(pm.geometry, pm.material, slots.length); slots.forEach((sl, i) => im.setMatrixAt(i, new THREE.Matrix4().compose(sl, new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI / 2), V3(1, 1, 1)))); docks[key].group.add(im); lod.racks.push(im); });
  }
  // the three pallets the forklifts move
  for (let i = 0; i < 3; i++) { const p = pallet.clone(); scene.add(p); pallets.push(p); }

  // forklifts
  for (const key of ['A', 'B']) {
    const f = forklift.clone(); f.rotation.y = -Math.PI / 2; scene.add(f);
    f.traverse((o) => o.isMesh && (o.castShadow = true));
    forks[key] = { obj: f, carriage: f.getObjectByName('fork_carriage'), beacon: null };
  }

  // parked rigs, docked trailers, oncoming traffic
  // parked rigs sit with their lights off (only the amber markers stay lit)
  const lampsOff = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.6, roughness: 0.15 });
  const tailOff = new THREE.MeshStandardMaterial({ color: 0x5a0c0e, roughness: 0.3 });
  lod.swap.set(lampsOff, MAT.headlight); lod.swap.set(tailOff, MAT.tail_red);
  const parked = [[64, -24.8], [60, -38.6], [68, -43.2], [62, -52.4]];
  for (const [x, z] of parked) {
    const tr = tractor.clone(), tl = trailer.clone();
    tr.position.set(x - KP, TRACTOR_Y, z); tr.rotation.y = Math.PI; tl.position.set(x, 0, z); tl.rotation.y = Math.PI;
    for (const o of [tr, tl]) o.traverse((m) => { if (m.material === MAT.headlight) m.material = lampsOff; else if (m.material === MAT.tail_red) m.material = tailOff; });
    scene.add(tr, tl); lod.tractors.push(tr); lod.trailers.push(tl);
  }
  for (const dx of [0, DX]) for (const k of [2, 3, 4]) {
    const tl = trailer.clone(); tl.position.set(-176 + dx + k * 8, 0, -46.8); tl.rotation.y = -Math.PI / 2; scene.add(tl); lod.trailers.push(tl);
  }
  for (let i = 0; i < 2; i++) {
    const tr = tractor.clone(), tl = trailer.clone(); scene.add(tr, tl);
    traffic.push({ tr, tl, off: i * 1300 }); lod.tractors.push(tr); lod.trailers.push(tl);
  }

  // hero truck only: real headlight spots + soft volumetric cones + cab glow (added after cloning so copies stay cheap)
  for (const z of [-0.95, 0.95]) {
    const s = new THREE.SpotLight(0xfff1d8, MOBILE ? 1600 : 2400, 90, 0.42, 0.55, 1.5);
    s.position.set(6.95, 1.0, z); s.target.position.set(30, 0, z * 3); tractor.add(s, s.target); spot.push(s);
    const c = cone(); c.position.set(7.0, 1.0, z); tractor.add(c); headCones.push(c);
  }
  const cabGlow = new THREE.PointLight(0xff9a40, 0, 6, 2); cabGlow.position.set(4.3, 2.5, 0); tractor.add(cabGlow); world.cabGlow = cabGlow;
  world.ready = true;
}

/* ------------------------------------------------------------------ per-frame state */
let pStory = 0, pTarget = 0, intro = { t: REDUCED ? 1 : 0, active: false };
const camPos = V3(), camLook = V3(), mouse = { x: 0, y: 0, tx: 0, ty: 0 };
let firstFrame = true, lastShot = null, storyMotion = 0, lastTarget = 0, targetAge = 0;

const night = (p) => sstep(0.54, 0.562, p) * (1 - sstep(0.62, 0.643, p));
// The set of lights never changes once the boot is done. three compiles one shader per material for every count
// of visible lights, so switching the dock lights or the cab glow on used to compile ~20 shaders in the middle of a
// scroll: the page froze for 3–4 s at the docks and at the night chapter (Intel UHD 730). A light that is "off"
// stays in the scene at zero intensity instead; the shader skips a light whose colour is zero (see
// lights_fragment_begin above), so it costs next to nothing.
function update(dt, time) {
  if (!world.ready) return;
  // story progress, smoothed
  // the truck follows the scroll with a soft lag, and never jumps more than a sliver of story per second; once the
  // scrolling has stopped for a moment the last stretch settles faster, so the view comes to rest (and turns into a
  // sharp still frame) within about a second instead of easing out for several
  if (pTarget !== lastTarget) { lastTarget = pTarget; targetAge = 0; } else targetAge += dt;
  const step = (pTarget - pStory) * (1 - Math.exp(-dt * (targetAge > 0.15 ? 6 : 2.4)));
  pStory += clamp(step, -0.06 * dt * 4, 0.06 * dt * 4);
  if (Math.abs(pTarget - pStory) < 1e-5) pStory = pTarget;
  let p = pStory;
  if (REDUCED) p = quantize(pTarget);

  // truck
  const introRunning = intro.t < 1;
  const introS = introRunning ? lerp(S.introFrom, S.park, outCubic(intro.t)) : null;
  const st = truckState(p, introRunning && p < 0.002 ? introS : null);
  const pose = poseFrom(st);
  rig.setPose(pose.K, pose.h, pose.A, pose.steer);
  rig.setDoors(Math.max(sstep(0.145, 0.165, p) * (1 - sstep(0.366, 0.378, p)), sstep(0.64, 0.646, p) * (1 - sstep(0.824, 0.836, p))));

  // dock roller doors
  const openA = sstep(0.236, 0.252, p) * (1 - sstep(0.358, 0.37, p));
  const openB = sstep(0.692, 0.705, p) * (1 - sstep(0.81, 0.824, p));
  docks.A.doorPanels[-176].position.y = DOCK_H + 1.55 + openA * 3.05;
  docks.B.doorPanels[-936].position.y = DOCK_H + 1.55 + openB * 3.05;

  // forklifts + moving pallets
  const fA = forks.A, fB = forks.B;
  const lt = clamp((p - LOAD.p0) / (LOAD.p1 - LOAD.p0), 0, 1) * 3;
  const ut = clamp((p - UNLOAD.p0) / (UNLOAD.p1 - UNLOAD.p0), 0, 1) * 3;
  // loading at A: pallet k goes staging → slot k
  {
    const k = Math.min(2, Math.floor(lt)), t = lt >= 3 ? 1 : lt - k;
    const c = forkCycle(t, docks.A.stage[k], trailerSlotWorld(k, _slot), true);
    placeFork(fA, c);
    for (let i = 0; i < 3; i++) {
      const pl = pallets[i];
      pl.rotation.set(0, Math.PI / 2, 0);
      if (p < LOAD.p0 || (i > k && lt < 3)) pl.position.copy(docks.A.stage[i]);
      else if (i === k && lt < 3 && c.carry) { pl.position.copy(c.fk); pl.position.y += fA.carriage.position.y - 0.13; pl.position.z += PALLET_OFF; }
      else { trailerSlotWorld(i, pl.position); pl.rotation.y = rig.trailer.rotation.y; }
    }
  }
  // unloading at B: pallet (2-k) goes slot → staging
  {
    const k = Math.min(2, Math.floor(ut)), t = ut >= 3 ? 1 : ut - k, i = 2 - k;
    const c = forkCycle(t, docks.B.stage[i], trailerSlotWorld(i, _slot), false);
    placeFork(fB, c);
    if (p >= UNLOAD.p0) {
      for (let j = 0; j < 3; j++) {
        const kj = 2 - j, pl = pallets[j];
        if (ut >= 3 || kj < k) { pl.position.copy(docks.B.stage[j]); pl.rotation.set(0, Math.PI / 2, 0); }
        else if (kj === k && c.carry && t >= 0.45) { pl.position.copy(c.fk); pl.position.y += fB.carriage.position.y - 0.13; pl.position.z += PALLET_OFF; pl.rotation.set(0, Math.PI / 2, 0); }
      }
    }
  }
  if (p < LOAD.p0) { fA.obj.position.copy(docks.A.stage[0]); fA.obj.position.z += -PALLET_OFF - 1.6; fA.carriage.position.y = 0.1; }

  // lights follow the action
  const focus = _focus.copy(pose.K);
  const inA = p > 0.16 && p < 0.39, inB = p > 0.64 && p < 0.845;
  const dockX = inB ? -936 : -176;
  dockLights[0].position.set(dockX, 9, -70); dockLights[1].position.set(dockX + 6, 8, -86);
  for (let i = 0; i < dockLights.length; i++) dockLights[i].intensity = inA || inB ? (i ? 150 : 250) : 0;
  dockSpot.position.set(dockX + 2, 6.3, -61); dockSpot.target.position.set(dockX, 0, -48); dockSpot.intensity = inA || inB ? 650 : 0;
  assignLampLights(_lampFocus.copy(camera.position).lerp(focus, 0.6));
  moon.position.copy(focus).add(MOON_OFFSET); moon.target.position.copy(focus);

  // 24/7 chapter: warm cab glow + soft pulse in the glass
  const nt = night(p);
  world.cabGlow.intensity = nt * 18 * (0.75 + 0.25 * Math.sin(time * 5));
  MAT.glass.emissive.setRGB(0.25 * nt, 0.11 * nt, 0.03 * nt);
  // hazards blink once when the intro truck stops
  const blink = intro.blink > 0 ? (Math.sin(time * 14) > 0 ? 1.6 : 0.4) : 1;
  MAT.marker_amber.emissiveIntensity = 9 * blink;
  if (intro.blink > 0) intro.blink -= dt;

  // oncoming traffic on the eastbound lanes (time based)
  for (const tf of traffic) {
    const x = -2300 + ((time * 26 + tf.off) % 2700);
    tf.tl.position.set(x, 0, 5.6); tf.tl.rotation.y = 0;
    tf.tr.position.set(x + KP, TRACTOR_Y, 5.6); tf.tr.rotation.y = 0;
  }

  // camera
  const target = cameraFor(p, rig);
  if (introRunning && p < 0.002) {
    const a = keyPose(INTRO_CAM, rig, _kI), b = keyPose(SHOTS[0].A, rig, _kJ);
    const u = inOut(sstep(0.0, 1.0, intro.t));
    target.o = a.o.lerp(b.o, u); target.l = a.l.lerp(b.l, u); target.fov = SHOTS[0].fov[0]; target.roll = 0;
  }
  mouse.x += (mouse.tx - mouse.x) * (1 - Math.exp(-dt * 3)); mouse.y += (mouse.ty - mouse.y) * (1 - Math.exp(-dt * 3));
  // the easings end exactly on their targets (below a hair's breadth), so a view at rest is truly still (see "still")
  if (Math.abs(mouse.tx - mouse.x) < 5e-3) mouse.x = mouse.tx; // ≤1.25 mm of parallax: a fraction of a pixel
  if (Math.abs(mouse.ty - mouse.y) < 5e-3) mouse.y = mouse.ty;
  // hard cut when the edit moves to a new shot; inside a shot only a light damping against scroll jitter
  const cut = target.shot !== lastShot; lastShot = target.shot;
  const k = firstFrame || cut ? 1 : 1 - Math.exp(-dt * 10);
  camPos.lerp(target.o, k); camLook.lerp(target.l, k);
  if (camPos.distanceToSquared(target.o) < 1e-4) camPos.copy(target.o);
  if (camLook.distanceToSquared(target.l) < 1e-4) camLook.copy(target.l);
  firstFrame = false;
  camera.position.copy(camPos);
  // vehicle-mounted shots shake while the rig drives (the story moves) and settle when the scrolling stops
  storyMotion += ((targetAge < 0.15 || introRunning ? 1 : 0) - storyMotion) * (1 - Math.exp(-dt * 8));
  if (storyMotion < 1e-3) storyMotion = 0;
  const shake = REDUCED ? 0 : (target.shot.shake || 0) * storyMotion;
  if (shake) camera.position.add(_shake.set(Math.sin(time * 23.1) + Math.sin(time * 37.7) * 0.5, Math.sin(time * 29.3) + Math.sin(time * 51.9) * 0.4, 0).multiplyScalar(shake * 0.6));
  camera.lookAt(camLook);
  if (target.roll) camera.rotateZ(target.roll);
  const fov = lensFor(target.fov);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (parallax()) { camera.translateX(mouse.x * 0.25); camera.translateY(mouse.y * 0.12); }
  sky.position.copy(camera.position);
  updateStreaks();
  updateWet();
  lensPass.uniforms.uTime.value = time;
  const coneK = lastShot && lastShot.cones !== undefined ? lastShot.cones : 1;
  const coneI = ((p > 0.17 && p < 0.378) || (p > 0.645 && p < 0.835) ? 0.35 : 1) * coneK;
  for (const c of headCones) c.material.uniforms.uI.value = coneI;
}
// scratch for update(): it runs every frame, so it allocates nothing (no garbage-collection hitches while scrolling)
const _slot = V3(), _focus = V3(), _lampFocus = V3(), _shake = V3(), MOON_OFFSET = V3(-30, 60, 24);
// a pallet slot of the hero trailer in world space, written into `out`
function trailerSlotWorld(i, out) { return rig.trailer.localToWorld(out.copy(DYN_SLOTS[i])); }
function placeFork(f, c) { f.obj.position.copy(c.fk); f.carriage.position.y = 0.1 + c.lift; }

function quantize(p) {
  const keys = [0, 0.13, 0.2, 0.32, 0.47, 0.58, 0.67, 0.75, 0.9, 1];
  return keys.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a), 0);
}

/* ------------------------------------------------------------------ loop */
const clock = new THREE.Clock();
let raf = 0;
// once the solid sections (positions, FAQ, form, footer) cover the scene, it only shows through a 95% scrim:
// the last frame stays on screen and nothing is drawn, so scrolling and typing there leave the GPU to the page
let covered = false;
/* ------------------------------------------------------------------ quality
   The full design needs a strong GPU (an integrated Intel GPU draws it at ~10–20 fps in 1080p). While the loader
   is up, a short benchmark picks the tier and the render scale that fit a 60 fps frame in the heaviest shot; that
   scale then holds for the whole scroll and is only corrected while the view is at rest (see below), so the
   picture never changes sharpness in motion. Every tier skips the detail nobody can see (hideUnseen). Tier 2 = the design as made;
   1 = without the wet-asphalt mirror (a second scene render), with simplified background tractors; 0 = also two
   lamp lights instead of four, cheaper shadows updated at 30 Hz, and simple boxes for the rack pallets in the
   warehouses. */
const FRAME_BUDGET = 13.5; // ms of GPU time per frame, the rest of 16.7 ms is left to the page itself
let tier = 2, scaleCap = MAX_SCALE, frameNo = 0;
const gl = renderer.getContext(), _px = new Uint8Array(4);
function setScale(s) {
  renderScale = s;
  composer.setPixelRatio(s); syncScale();
  if (wet) wet.getRenderTarget().setSize(Math.round(innerWidth * 0.5 * Math.min(1, s)), Math.round(innerHeight * 0.5 * Math.min(1, s)));
}
function allMaterials(fn) { scene.traverse((o) => o.material && (Array.isArray(o.material) ? o.material : [o.material]).forEach(fn)); }
function setTier(t) {
  tier = t;
  if (t <= 1) {
    if (wet) { scene.remove(wet); wet.dispose(); wet = null; streaks.material.opacity = 0.55; }
  }
  if (t === 0) {
    lightPool.slice(2).forEach((l) => (l.visible = false));
    dockLights[1].visible = false;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    moon.shadow.mapSize.set(1024, 1024); moon.shadow.map?.dispose(); moon.shadow.map = null;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
    for (const im of lod.racks) {
      const g = im.geometry; if ((g.index ? g.index.count : g.attributes.position.count) / 3 <= 12) continue;
      g.computeBoundingBox(); const b = g.boundingBox, size = b.getSize(V3()), c = b.getCenter(V3());
      im.geometry = new THREE.BoxGeometry(size.x, size.y, size.z).translate(c.x, c.y, c.z);
      detailSwaps.push({ mesh: im, full: g, lite: im.geometry });
    }
    allMaterials((m) => (m.needsUpdate = true));
    lensPass.material.defines.NO_FRINGE = ''; lensPass.material.needsUpdate = true; // one texture read, not three
    document.documentElement.classList.add('lowfx');
  }
}
// GPU time of one finished frame over the story's typical shots (yard, dock, highway, night, dock B): the mean,
// pulled towards the heaviest shot (the resolution stays the same through the whole scroll, so the expensive views
// may run only a little over the budget)
const BENCH_SHOTS = [0.02, 0.2, 0.45, 0.58, 0.75];
const HEAVY_SHOTS = [0.58, 0.75]; // the night chapter and dock B: the most expensive views
function gpuMs(shots = BENCH_SHOTS) {
  const sp = pStory, st = pTarget, sf = firstFrame;
  let worst = 0, sum = 0;
  for (const p of shots) {
    pTarget = pStory = p; firstFrame = true; update(0.016, 1);
    composer.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _px); // first use: uploads, caches
    if (tier === 0) renderer.shadowMap.needsUpdate = true; // one shadow refresh per two frames, as at runtime
    const t0 = performance.now();
    composer.render(); composer.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _px);
    const ms = (performance.now() - t0) / 2;
    worst = Math.max(worst, ms); sum += ms;
  }
  pStory = sp; pTarget = st; firstFrame = sf; taaReset();
  return Math.max(sum / shots.length, worst / 1.12);
}
// the largest render scale whose frame fits the budget, from two timings (time ≈ fixed + per-pixel · scale²)
function fitScale() {
  setScale(MAX_SCALE);
  const hi = gpuMs();
  if (hi <= FRAME_BUDGET || MAX_SCALE <= 0.6) return MAX_SCALE;
  const lo = 0.5; setScale(lo);
  const t = gpuMs();
  const perPx = Math.max(0.001, (hi - t) / (MAX_SCALE * MAX_SCALE - lo * lo)), fixed = t - perPx * lo * lo;
  return Math.sqrt(Math.max(0, FRAME_BUDGET - fixed) / perPx);
}
async function lowerTier() {
  if (tier === 2 && lodGltf) useLodTractors(lodGltf);
  setTier(tier - 1);
}
// ?debug&scale=0.8 holds that render scale (tests)
const FIXED_SCALE = DEBUG ? parseFloat(new URLSearchParams(location.search).get('scale')) || 0 : 0;
async function pickQuality() {
  if (DEBUG && new URLSearchParams(location.search).has('full')) return;
  if (FIXED_SCALE) { // with &tier=N (default 0)
    const t = +(new URLSearchParams(location.search).get('tier') || 0);
    while (tier > t) await lowerTier();
    setScale(FIXED_SCALE); return;
  }
  // the tier: the richest one whose heaviest shots fit the budget at the screen's own resolution (sharpness comes
  // before the extras); a quick test on two shots each, the full five-shot fit only for the tier that stays (the
  // full fit on every tier made the loader wait ~16 s on an Intel UHD 730)
  if (saved) { setScale(scaleCap = clamp(saved.scale, MIN_SCALE, MAX_SCALE)); return; }
  // the GPUs named in WEAK_GPU always ended the fit at the floor; the fit itself held the loader ~7 s on an Intel UHD
  // 730 (every first draw of a shader is slow there). They start at the floor; the pacer raises the scale at rest
  // if the GPU timing shows room.
  if (weakGpu) { setScale(scaleCap = MIN_SCALE); return; }
  setScale(Math.min(1, MAX_SCALE));
  // the timed shots draw the whole story: every shader first, in parallel (else each compiles at its first draw)
  await compileAsyncFor(SCENE_TARGET(), scene, scene);
  while (tier > 0 && gpuMs(HEAVY_SHOTS) > FRAME_BUDGET * 1.1) {
    await lowerTier();
    await compileAsyncFor(SCENE_TARGET(), scene, scene);
  }
  scaleCap = clamp(fitScale(), MIN_SCALE, MAX_SCALE);
  setScale(scaleCap);
  try { localStorage.setItem(QUALITY_KEY, JSON.stringify({ id: deviceId, tier, scale: +scaleCap.toFixed(3) })); } catch {}
}
/* The quality choice, before anything is compiled. Every first draw of a shader costs (on Windows the browser
   translates it for Direct3D only then), and lowering the tier recompiles them all: measuring the richest tier on a
   GPU that cannot hold it cost ~8 s of the loader on an Intel UHD 730. So: a GPU's earlier result (same browser,
   same GPU, same window size) is reused, and integrated GPUs of the kind that never hold the richer tiers start at
   the simplest one. Any other GPU is measured from the richest tier down, as before. */
const QUALITY_KEY = 'wf-quality-v1';
let saved = null, deviceId = '', weakGpu = false;
const WEAK_GPU = /Intel\(R\) (UHD|HD) Graphics|Intel.*(UHD|HD) Graphics|Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Basic Render|Radeon\(TM\) (R\d|Vega \d)/i;
async function presetTier() {
  if (FIXED_SCALE || (DEBUG && new URLSearchParams(location.search).has('full'))) return;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = (ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '';
  deviceId = [gpu, innerWidth, innerHeight, devicePixelRatio, MOBILE ? 'm' : 'd'].join('|');
  if (!(DEBUG && new URLSearchParams(location.search).has('nocache'))) {
    try { const s = JSON.parse(localStorage.getItem(QUALITY_KEY) || 'null'); if (s && s.id === deviceId) saved = s; } catch {}
  }
  weakGpu = WEAK_GPU.test(gpu);
  const target = saved ? saved.tier : weakGpu ? 0 : MOBILE ? 1 : 2;
  while (tier > target) await lowerTier();
}
/* GPU timing. Where the browser exposes it (Chrome and Edge on desktop), the pacer reads how long the GPU really
   spends on each frame and steers the scale by that. Frame gaps also grow with main-thread work (loading, scrolling,
   garbage collection); read as a slow GPU, they used to cost resolution that never came back. Browsers without the
   extension (or while its first results are pending) keep the frame-gap pacer below. */
// ?debug&notimer tests the frame-gap pacer in a browser that has the extension
const timerExt = DEBUG && new URLSearchParams(location.search).has('notimer') ? null : gl.getExtension('EXT_disjoint_timer_query_webgl2');
const gpuFree = [], gpuPending = [];
let gpuLive = false, gpuSum = 0, gpuN = 0, gpuSkip = 0, gpuFrameMs = 0, lastScaleChange = 0;
function gpuBegin() {
  if (!timerExt || gpuPending.length > 4) return null;
  const q = gpuFree.pop() || gl.createQuery();
  gl.beginQuery(timerExt.TIME_ELAPSED_EXT, q);
  return q;
}
function gpuEnd(q) { if (q) { gl.endQuery(timerExt.TIME_ELAPSED_EXT); gpuPending.push(q); } }
function gpuPoll() {
  if (!gpuPending.length) return;
  const disjoint = gl.getParameter(timerExt.GPU_DISJOINT_EXT);
  while (gpuPending.length && gl.getQueryParameter(gpuPending[0], gl.QUERY_RESULT_AVAILABLE)) {
    const q = gpuPending.shift();
    const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
    gpuFree.push(q);
    if (disjoint) continue;
    gpuLive = true;
    if (gpuSkip > 0) { gpuSkip--; continue; } // measured at the previous scale
    gpuSum += ms; gpuN++;
  }
}
/* Resolution changes only while the view is at rest. A change in the middle of a scroll is what the eye catches
   (the picture going soft and sharp again), so while anything moves the render scale stays exactly as it is. The
   frames drawn meanwhile are measured (the GPU's own timing where the browser offers it, frame gaps elsewhere); when
   the view next comes to rest, the scale is corrected once: down if the moving frames ran over budget, up if they
   had room to spare (the boot benchmark runs while the page is still loading and can read low). */
const MOTION_SAMPLES = 45; // frames of movement before a decision
let gapSum = 0, gapN = 0, gapSlow = 0, lastRaise = -100, probeWait = 6;
function correctScaleAtRest() {
  if (FIXED_SCALE) return;
  const time = clock.elapsedTime;
  let s = renderScale;
  if (gpuLive && gpuN >= MOTION_SAMPLES) {
    const ms = (gpuFrameMs = gpuSum / gpuN);
    if (ms > FRAME_BUDGET) s *= clamp(Math.sqrt((FRAME_BUDGET * 0.92) / ms), 0.75, 0.96);
    else if (ms < FRAME_BUDGET * 0.8) s *= Math.min(1.2, Math.sqrt((FRAME_BUDGET * 0.92) / ms));
  } else if (!gpuLive && gapN >= MOTION_SAMPLES) {
    // without GPU timing only the frame gaps tell: over 10 % of them slower than ~52 fps means too many pixels; a
    // long run without one means there may be room, probed one step at a time (twice as patiently after a probe
    // that went one step too far)
    if (gapSlow / gapN > 0.1) {
      if (time - lastRaise < probeWait * 2) probeWait = Math.min(60, probeWait * 2);
      s *= 0.88;
    } else if (gapSlow === 0 && gapSum > probeWait) { s *= 1.1; lastRaise = time; }
    else return;
  } else return;
  gpuSum = gpuN = 0; gapSum = gapN = gapSlow = 0;
  s = clamp(s, MIN_SCALE, MAX_SCALE);
  if (Math.abs(s - renderScale) < renderScale * 0.03) return;
  setScale(s);
  gpuSkip = gpuPending.length;
  if (TAA) { resting = false; stillFrames = 0; } // draw on until the new resolution has settled again
  else composer.render(); // the corrected still frame
  // the next visit starts from the corrected scale
  if (deviceId) try { localStorage.setItem(QUALITY_KEY, JSON.stringify({ id: deviceId, tier, scale: +s.toFixed(3) })); } catch {}
}
/* ------------------------------------------------------------------ at rest
   While nothing moves (no scrolling, the pointer at rest, the intro over), the last frame stays on screen and
   nothing is drawn: same picture, no GPU work. Time-based motion (the oncoming traffic, the cab glow) pauses
   meanwhile and goes on with the next movement. */
// identical frames in a row before the view counts as at rest: with TAA, until the 16 shifts have all been blended in
const STILL_AFTER = TAA ? 24 : 3;
let stillFrames = 0, resting = false, _lastFov = 0, _lastP = -1, _restP = 0, _restTx = 0, _restTy = 0;
const _lastView = new THREE.Matrix4();
// true when this frame's view is exactly the last one and nothing is easing towards a new one
function viewSettled() {
  const same = camera.matrixWorld.equals(_lastView) && camera.fov === _lastFov && pStory === _lastP;
  _lastView.copy(camera.matrixWorld); _lastFov = camera.fov; _lastP = pStory;
  return same && pTarget === pStory && !intro.active && intro.t >= 1 && intro.blink <= 0 && storyMotion === 0 && mouse.x === mouse.tx && mouse.y === mouse.ty;
}
function frame() {
  raf = requestAnimationFrame(frame);
  if (covered) return;
  const raw = clock.getDelta();
  if (timerExt) gpuPoll();
  if (resting) {
    if (pTarget === _restP && mouse.tx === _restTx && mouse.ty === _restTy) return;
    resting = false; stillFrames = 0; gpuSkip = gpuPending.length;
  } else if (raw < 0.25) { gapSum += raw; gapN++; if (raw > 1 / 52) gapSlow++; }
  // tier 0 refreshes the shadow map every other frame
  if (tier === 0) renderer.shadowMap.needsUpdate = (++frameNo & 1) === 0;
  const dt = Math.min(raw, 0.05);
  const time = clock.elapsedTime;
  if (intro.active && intro.t < 1) {
    intro.t = Math.min(1, intro.t + dt / 7.5);
    if (intro.t >= 1) { intro.active = false; intro.blink = 1.2; }
  }
  update(dt, time);
  const q = gpuBegin();
  composer.render();
  gpuEnd(q);
  if (viewSettled()) {
    if (++stillFrames >= STILL_AFTER) {
      resting = true; _restP = pTarget; _restTx = mouse.tx; _restTy = mouse.ty;
      correctScaleAtRest();
    }
  } else stillFrames = 0;
}
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else { clock.getDelta(); frame(); } });
addEventListener('resize', () => {
  resting = false; stillFrames = 0;
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
  lensPass.uniforms.uRes.value.set(innerWidth, innerHeight); syncScale();
  if (wet) wet.getRenderTarget().setSize(Math.round(innerWidth * 0.5 * Math.min(1, renderScale)), Math.round(innerHeight * 0.5 * Math.min(1, renderScale)));
});
// pointer parallax, as in the design (the picture is the same at rest and in motion, so it can move freely)
const parallax = () => !REDUCED;
addEventListener('pointermove', (e) => { if (!parallax()) return; mouse.tx = (e.clientX / innerWidth - 0.5) * 2; mouse.ty = -(e.clientY / innerHeight - 0.5) * 2; }, { passive: true });

/* ------------------------------------------------------------------ UI: loader, intro text, scroll, form */
function splitChars() {
  document.querySelectorAll('[data-split]').forEach((el) => {
    const text = el.textContent; el.textContent = '';
    el.setAttribute('aria-label', text);
    // letters are grouped per word so lines only break between words
    text.split(' ').forEach((word, wi) => {
      if (wi) el.appendChild(document.createTextNode(' '));
      const w = document.createElement('span'); w.className = 'word'; w.setAttribute('aria-hidden', 'true');
      for (const ch of word) { const s = document.createElement('span'); s.className = 'ch'; s.textContent = ch; w.appendChild(s); }
      el.appendChild(w);
    });
  });
}
splitChars();
function fitGradientLetters() {
  document.querySelectorAll('.h-fire').forEach((el) => {
    const box = el.getBoundingClientRect();
    el.querySelectorAll('.ch').forEach((s) => {
      const prev = s.style.transform; s.style.transform = 'none';
      const r = s.getBoundingClientRect(); s.style.transform = prev;
      s.style.backgroundSize = `${box.width}px ${box.height}px`;
      s.style.backgroundPosition = `${box.left - r.left}px ${box.top - r.top}px`;
    });
  });
}
fitGradientLetters();
document.fonts?.ready.then(fitGradientLetters);
addEventListener('resize', fitGradientLetters);

gsap.registerPlugin(ScrollTrigger);

/* inertial smooth scrolling (wheel/trackpad); touch keeps the native momentum scroll */
let lenis = null;
if (!REDUCED) {
  lenis = new Lenis({ lerp: 0.07, wheelMultiplier: 0.85, smoothWheel: true, syncTouch: false });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2) return;
    const target = document.querySelector(a.getAttribute('href'));
    if (!target) return;
    e.preventDefault();
    lenis.scrollTo(target, { duration: 2.4, easing: (x) => 1 - Math.pow(1 - x, 4) });
  });
}

function setupScroll() {
  const story = document.getElementById('story');
  const chapters = [...document.querySelectorAll('.chapter')];
  // chapter heights (story = 12 viewport heights, 11 on phones) are set in landing.css from data-range
  let skipping = false;
  ScrollTrigger.create({
    trigger: story, start: 'top bottom', end: 'bottom bottom',
    onUpdate: (self) => {
      pTarget = self.progress;
      if (!skipping && intro.t < 1 && self.progress > 0.004) { skipping = true; gsap.to(intro, { t: 1, duration: 1.4, ease: 'power2.inOut', onComplete: () => (intro.active = false) }); }
    },
  });
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (self) => gsap.set('#progress', { scaleX: self.progress }) });
  ScrollTrigger.create({ start: 40, end: 'max', onToggle: (self) => document.getElementById('topbar').classList.toggle('solid', self.isActive) });
  ScrollTrigger.create({ trigger: '.after', start: 'top -60%', end: 'max', onToggle: (self) => (covered = self.isActive) });

  if (!REDUCED) {
    chapters.forEach((c) => {
      const items = c.querySelectorAll('.panel > *');
      // finish fading out while the sticky panel is still pinned (it unpins at "bottom bottom")
      gsap.timeline({ scrollTrigger: { trigger: c, start: 'top 70%', end: 'bottom 105%', scrub: 1 } })
        .fromTo(items, { y: 60, opacity: 0, filter: 'blur(6px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.04, duration: 0.18, ease: 'power3.out' })
        .to(items, { opacity: 1, duration: 0.64 })
        .to(items, { y: -40, opacity: 0, stagger: 0.02, duration: 0.18, ease: 'power2.in' });
    });
    // stat counters (94%, 300+, $2.20+ …)
    document.querySelectorAll('[data-count]').forEach((el) => {
      const to = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0), pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
      const o = { v: 0 };
      gsap.to(o, { v: to, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' }, onUpdate: () => (el.textContent = pre + o.v.toFixed(dec) + suf) });
    });
  }
}

function introText() {
  const tl = gsap.timeline();
  if (REDUCED) { gsap.set('.hero h1 .ch, .hero-tag, .hero-cta, .topbar, .scroll-cue', { opacity: 1 }); return; }
  gsap.set('.hero h1 .ch', { yPercent: 115, opacity: 0, rotate: 8 });
  gsap.set('.hero-tag, .hero-cta, .topbar, .scroll-cue', { opacity: 0, y: 18 });
  tl.to('.h-white .ch', { yPercent: 0, opacity: 1, rotate: 0, stagger: 0.045, duration: 1.0, ease: 'expo.out' }, 3.2)
    .to('.h-fire .ch', { yPercent: 0, opacity: 1, rotate: 0, stagger: 0.035, duration: 1.0, ease: 'expo.out' }, 3.5)
    .to('.hero-tag', { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out' }, 4.2)
    .to('.hero-cta, .topbar', { opacity: 1, y: 0, duration: 1, ease: 'expo.out', stagger: 0.1 }, 5.2)
    .to('.scroll-cue', { opacity: 1, y: 0, duration: 1 }, 7);
}

/* ------------------------------------------------------------------ boot */
// Everything the story will ever draw goes to the GPU once, right after the loader lifts, while the intro plays:
// every shader (compiled in parallel where the browser can), then every mesh, texture and point cloud drawn once into
// a tiny offscreen target with culling off, a few at a time within ~3 ms a frame. Without it the first sight of a part
// of the scene (the yard gate, the warehouse, the night chapter) paid for that in the middle of a scroll: frames of
// 0.25–4 s on an Intel UHD 730. Done behind the loader, as before, it held the loader 3–4 s; nothing in the scene
// swaps shaders, meshes or visibility while it runs, so drawing each object once covers the whole story.
let warmed = false;
/* Shaders compile in parallel (KHR_parallel_shader_compile, on the browser's worker threads) only for the variant that
   is then drawn: three.js picks tone mapping and colour space by the render target bound at compile time, and the scene
   is drawn into the TAA (or composer) target, never to the screen. Compiled with no target bound, as before, every
   shader was built twice: once in parallel for nothing, then again one by one at its first draw (~250 ms each on an
   Intel UHD 730, ~5.5 s in all). Behind the loader: the shaders of what the first view sees and of the effect passes,
   with the textures uploading meanwhile; the rest compiles after the loader lifts, still on the worker threads. */
const _fr = new THREE.Frustum(), _m4 = new THREE.Matrix4();
const SCENE_TARGET = () => (TAA ? renderPass.cur : composer.renderTarget1);
function compileAsyncFor(target, root, lightsFrom = null) {
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  const ready = renderer.compileAsync(root, camera, lightsFrom).catch(() => {});
  renderer.setRenderTarget(prev);
  return ready;
}
// the effect passes' materials, each on a quad (the last pass draws to the screen); a pass draws its quad alone,
// with no lights or fog, so it is compiled as its own scene. They depend on nothing the models bring: compiled from
// the start, on the worker threads, while the files download.
function compilePasses(target) {
  const post = new THREE.Group(), screen = new THREE.Group(), quad = new THREE.PlaneGeometry(2, 2);
  composer.passes.forEach((pass, i) => {
    const mats = new Set();
    for (const v of Object.values(pass)) {
      if (v && v.isMaterial) mats.add(v);
      else if (Array.isArray(v)) v.forEach((m) => m && m.isMaterial && mats.add(m));
      else if (v && v.material && v.material.isMaterial && !v.isObject3D) mats.add(v.material); // FullScreenQuad
    }
    for (const m of mats) (i === composer.passes.length - 1 ? screen : post).add(new THREE.Mesh(quad, m));
  });
  return Promise.all([compileAsyncFor(target, post), compileAsyncFor(null, screen)]);
}
async function prepareGpu(target) {
  // stand-ins for what the first view sees (same geometry, material and flags, so the same shader variant)
  camera.updateMatrixWorld();
  _fr.setFromProjectionMatrix(_m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const first = new THREE.Group(), texs = new Set();
  scene.traverseVisible((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
    if (o.frustumCulled && o.geometry && !_fr.intersectsObject(o)) return;
    first.add(o.clone(false));
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const v of Object.values(m)) if (v && v.isTexture && !v.isRenderTargetTexture) texs.add(v);
  });
  // (the effect passes again: a no-op for those compiled at the start, the lens pass's tier variant otherwise)
  const ready = Promise.all([compileAsyncFor(target, first, scene), compilePasses(target)]);
  for (const t of texs) renderer.initTexture(t);
  await ready;
}
async function warmInBackground() {
  await compileAsyncFor(SCENE_TARGET(), scene, scene);
  const objs = [], lights = [];
  scene.traverseVisible((o) => { if (o.isLight) lights.push(o); else if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material) objs.push(o); });
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const LAYER = 30;
  let i = 0;
  await new Promise((done) => {
    const step = () => {
      if (i >= objs.length) { done(); return; }
      if (!covered && !document.hidden) {
        const t0 = performance.now(), mask = camera.layers.mask, prev = renderer.getRenderTarget();
        const au = renderer.shadowMap.autoUpdate, nu = renderer.shadowMap.needsUpdate;
        renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
        for (const l of lights) l.layers.enable(LAYER); // the same lights as on screen, so the same shader variants
        camera.layers.set(LAYER);
        renderer.setRenderTarget(rt);
        while (i < objs.length && performance.now() - t0 < 3) {
          const o = objs[i++], fc = o.frustumCulled;
          o.frustumCulled = false; o.layers.enable(LAYER);
          renderer.render(scene, camera);
          o.frustumCulled = fc; o.layers.disable(LAYER);
        }
        for (const l of lights) l.layers.disable(LAYER);
        camera.layers.mask = mask; renderer.setRenderTarget(prev);
        renderer.shadowMap.autoUpdate = au; renderer.shadowMap.needsUpdate = nu;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  rt.dispose();
  warmed = true; lap('warmed');
}
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
const loaderFill = document.getElementById('loaderFill'), loaderPct = document.getElementById('loaderPct');
const bootTimes = {}; let _bt = performance.now();
const lap = (k) => { const n = performance.now(); bootTimes[k] = Math.round(n - _bt); _bt = n; };
async function run() {
  lap('script');
  const [color, mark] = await Promise.all([loadImg(ASSETS + 'logo-color.png'), loadImg(ASSETS + 'mark.png'), document.fonts?.ready]);
  compilePasses(SCENE_TARGET());
  const draco = new DRACOLoader().setDecoderPath(ASSETS + 'draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const prog = { a: [0, 1], b: [0, 1] };
  const onProg = (k) => (e) => {
    prog[k] = [e.loaded, e.total || e.loaded * 2];
    const pct = Math.round(((prog.a[0] + prog.b[0]) / (prog.a[1] + prog.b[1])) * 100);
    loaderFill.style.transform = `scaleX(${pct / 100})`; loaderPct.textContent = pct;
  };
  const [gltf, tractorGltf, lodModel] = await Promise.all([
    loader.loadAsync(ASSETS + 'wildfire.glb', onProg('a')),
    loader.loadAsync(ASSETS + 'tractor.glb', onProg('b')),
    loader.loadAsync(ASSETS + 'tractor-lod.glb').catch((e) => (console.warn('LOD tractor not loaded', e), null)),
    Promise.all(texReady),
    envReady,
  ]);
  lap('download');
  draco.dispose();
  lodGltf = lodModel;
  assemble(gltf, tractorGltf, { color, mark });
  hideUnseen();
  setupScroll();
  const skipIntro = REDUCED || scrollY > 40;
  if (skipIntro) intro.t = 1; else intro.active = true;
  update(0.016, 0);
  await presetTier();
  lap('assemble');
  await pickQuality();
  lap('benchmark');
  // every shader, compiled for the target the scene is really drawn into, and every texture uploaded meanwhile
  await prepareGpu(SCENE_TARGET());
  lap('compile');
  firstFrame = true; update(0.016, 0); taaReset();
  composer.render();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _px);
  lap('first');
  document.getElementById('loader').classList.add('done');
  bootTimes.shownAt = Math.round(performance.now()); // since navigation start
  warmInBackground();
  introText();
  if (skipIntro) gsap.set('.hero h1 .ch, .hero-tag, .hero-cta, .topbar, .scroll-cue', { opacity: 1, yPercent: 0, y: 0, rotate: 0 });
  clock.getDelta();
  frame();
}

let booted = false;
export function boot() {
  if (booted) return;
  booted = true;
  run().catch((err) => {
    console.error(err);
    document.getElementById('loader').classList.add('done');
    gsap.set('.hero h1 .ch, .hero-tag, .hero-cta, .topbar', { opacity: 1 });
  });
}

if (DEBUG) window.__wf = {
  taa: renderPass, get warmed() { return warmed; },
  // n frames of a scroll at a steady speed (dp of the story a frame), for pictures in motion
  motion: (p0, dp, n) => { intro.t = 1; intro.active = false; for (let i = 0; i < n; i++) { pTarget = pStory = p0 + dp * i; update(1 / 60, i / 60); composer.render(); } },
  setP: (p) => { pTarget = pStory = p; intro.t = 1; },
  // render one story point synchronously (works while the tab is throttled in the background)
  snap: (p, it = 1) => { intro.t = it; intro.active = false; pTarget = pStory = p; firstFrame = true; update(0.016, 1); firstFrame = true; update(0.016, 1); for (let i = 0; i < (TAA ? STILL_AFTER : 1); i++) composer.render(); return { cam: camera.position.toArray().map((v) => +v.toFixed(1)), K: rig.K.toArray().map((v) => +v.toFixed(1)), calls: renderer.info.render.calls }; },
  get p() { return pStory; }, get dpr() { return renderScale; }, NATIVE, get still() { return resting ? 'rest' : 'live'; }, bootTimes, fullDetail: (on) => detailSwaps.forEach((d) => (d.mesh.geometry = on ? d.full : d.lite)), get swaps() { return detailSwaps.length; }, get gpuTimer() { return gpuLive; }, get gpuFrameMs() { return gpuFrameMs; }, get tier() { return tier; }, get scaleCap() { return scaleCap; }, gpuMs, setScale, S, renderer, camera, scene, intro, rig: () => rig, SHOTS, bloom, MAT, wet, lensPass, THREE,
};
