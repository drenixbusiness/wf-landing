'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Lenis from 'lenis';

/**
 * Inner pages' scrolling: Lenis tuned like the home page (lerp .07, wheel .85, native touch), smooth in-page
 * anchor jumps, and `.reveal` fade-ups (staggered inside `[data-stagger]`) as blocks enter the view.
 */
let lenis: Lenis | null = null;

export default function SiteEffects() {
  const pathname = usePathname();

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    lenis = new Lenis({ lerp: 0.07, wheelMultiplier: 0.85, smoothWheel: true, syncTouch: false, autoRaf: true });
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      const id = a?.getAttribute('href')?.slice(1);
      const target = id ? document.getElementById(decodeURIComponent(id)) : null;
      if (!target) return;
      e.preventDefault();
      lenis?.scrollTo(target, { offset: -100, duration: 1.6, easing: (x) => 1 - Math.pow(1 - x, 4) });
      history.replaceState(history.state, '', `#${id}`);
    };
    document.addEventListener('click', onClick);
    return () => { document.removeEventListener('click', onClick); lenis?.destroy(); lenis = null; };
  }, []);

  useEffect(() => {
    // a new page: drop any glide still running from the previous one and take the position Next.js set
    lenis?.stop();
    lenis?.start();
    const reveals = [...document.querySelectorAll<HTMLElement>('.reveal')];
    document.querySelectorAll<HTMLElement>('[data-stagger]').forEach((g) =>
      g.querySelectorAll<HTMLElement>('.reveal').forEach((el, i) => el.style.setProperty('--d', `${(i % 4) * 70}ms`)),
    );
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    reveals.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pathname]);

  return null;
}
