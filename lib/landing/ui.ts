// The home page's DOM side, shared by the frame player (story.ts, what visitors get) and the live 3D scene
// (scene.ts, used only to render those frames): split headline letters, Lenis smooth scroll, the scroll story's
// chapter panels, stat counters, progress bar, top bar and the intro text timeline.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
export { gsap, ScrollTrigger };

function splitChars() {
  document.querySelectorAll<HTMLElement>('[data-split]').forEach((el) => {
    const text = el.textContent || ''; el.textContent = '';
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
function fitGradientLetters() {
  document.querySelectorAll<HTMLElement>('.h-fire').forEach((el) => {
    const box = el.getBoundingClientRect();
    el.querySelectorAll<HTMLElement>('.ch').forEach((s) => {
      const prev = s.style.transform; s.style.transform = 'none';
      const r = s.getBoundingClientRect(); s.style.transform = prev;
      s.style.backgroundSize = `${box.width}px ${box.height}px`;
      s.style.backgroundPosition = `${box.left - r.left}px ${box.top - r.top}px`;
    });
  });
}

export let lenis: Lenis | null = null;
let ready = false;
export function initUI() {
  if (ready) return;
  ready = true;
  splitChars();
  fitGradientLetters();
  document.fonts?.ready.then(fitGradientLetters);
  addEventListener('resize', fitGradientLetters);
  gsap.registerPlugin(ScrollTrigger);
  /* inertial smooth scrolling (wheel/trackpad); touch keeps the native momentum scroll */
  if (!REDUCED) {
    lenis = new Lenis({ lerp: 0.07, wheelMultiplier: 0.85, smoothWheel: true, syncTouch: false });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis!.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    document.addEventListener('click', (e) => {
      const a = (e.target as Element).closest?.('a[href^="#"]');
      if (!a || a.getAttribute('href')!.length < 2) return;
      const target = document.querySelector(a.getAttribute('href')!);
      if (!target) return;
      e.preventDefault();
      lenis!.scrollTo(target as HTMLElement, { duration: 2.4, easing: (x) => 1 - Math.pow(1 - x, 4) });
    });
  }
}

/** story: 0…1 along #story; covered: the solid sections below the story hide the backdrop */
export function setupScroll(h: { story: (p: number) => void; covered?: (on: boolean) => void }) {
  const story = document.getElementById('story');
  const chapters = [...document.querySelectorAll('.chapter')];
  // chapter heights (story = 12 viewport heights, 11 on phones) are set in landing.css from data-range
  ScrollTrigger.create({ trigger: story, start: 'top bottom', end: 'bottom bottom', onUpdate: (self) => h.story(self.progress) });
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (self) => gsap.set('#progress', { scaleX: self.progress }) });
  ScrollTrigger.create({ start: 40, end: 'max', onToggle: (self) => document.getElementById('topbar')?.classList.toggle('solid', self.isActive) });
  if (h.covered) ScrollTrigger.create({ trigger: '.after', start: 'top -60%', end: 'max', onToggle: (self) => h.covered!(self.isActive) });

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
    document.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
      const to = parseFloat(el.dataset.count!), dec = +(el.dataset.dec || 0), pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
      const o = { v: 0 };
      gsap.to(o, { v: to, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' }, onUpdate: () => { el.textContent = pre + o.v.toFixed(dec) + suf; } });
    });
  }
}

const INTRO_ITEMS = '.hero h1 .ch, .hero-tag, .hero-cta, .topbar, .scroll-cue';
/** the headline's letters, tag, CTAs and top bar come in while the truck rolls into the yard */
export function introText(skip = false) {
  if (REDUCED || skip) { gsap.set(INTRO_ITEMS, { opacity: 1, yPercent: 0, y: 0, rotate: 0 }); return; }
  const tl = gsap.timeline();
  gsap.set('.hero h1 .ch', { yPercent: 115, opacity: 0, rotate: 8 });
  gsap.set('.hero-tag, .hero-cta, .topbar, .scroll-cue', { opacity: 0, y: 18 });
  tl.to('.h-white .ch', { yPercent: 0, opacity: 1, rotate: 0, stagger: 0.045, duration: 1.0, ease: 'expo.out' }, 3.2)
    .to('.h-fire .ch', { yPercent: 0, opacity: 1, rotate: 0, stagger: 0.035, duration: 1.0, ease: 'expo.out' }, 3.5)
    .to('.hero-tag', { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out' }, 4.2)
    .to('.hero-cta, .topbar', { opacity: 1, y: 0, duration: 1, ease: 'expo.out', stagger: 0.1 }, 5.2)
    .to('.scroll-cue', { opacity: 1, y: 0, duration: 1 }, 7);
}
export function showEverything() { gsap.set(INTRO_ITEMS, { opacity: 1, yPercent: 0, y: 0, rotate: 0 }); }

const loaderFill = () => document.getElementById('loaderFill');
export function loaderProgress(f: number) {
  const pct = Math.round(Math.min(1, f) * 100);
  const el = loaderFill(); if (el) el.style.transform = `scaleX(${pct / 100})`;
  const t = document.getElementById('loaderPct'); if (t) t.textContent = String(pct);
}
export function loaderDone() { document.getElementById('loader')?.classList.add('done'); }
