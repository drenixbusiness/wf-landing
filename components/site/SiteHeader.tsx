'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { COMPANY, NAV } from '@/lib/site';
import { Arrow } from '@/components/site/icons';
import './header.css';

// The design's top bar (logo, nav, phone, "Apply in 90 sec") with the site's pages in the nav, plus a
// full-screen menu below the nav breakpoint. Used on every page, the home page included (`home`: the bar
// carries the id the home page's intro animation and scroll story look for).
export default function SiteHeader({ home = false }: { home?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  const burger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  // same rule as the home page: the bar turns solid once the page has scrolled 40px
  useEffect(() => {
    const on = () => setSolid(scrollY > 40);
    on();
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    document.documentElement.classList.toggle('menu-open', open);
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); burger.current?.focus(); return; }
      if (e.key !== 'Tab' || !menu.current || !burger.current) return;
      const items = [burger.current, ...menu.current.querySelectorAll<HTMLElement>('a')];
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const mq = matchMedia('(min-width: 1200px)');
    const onMq = (e: MediaQueryListEvent) => { if (e.matches) setOpen(false); };
    document.addEventListener('keydown', onKey);
    mq.addEventListener('change', onMq);
    return () => {
      document.removeEventListener('keydown', onKey);
      mq.removeEventListener('change', onMq);
      document.documentElement.classList.remove('menu-open');
    };
  }, [open]);

  const current = (href: string) => (pathname === href ? 'page' : undefined);
  const pages = NAV.filter((n) => n.href !== '/');

  return (
    <>
      <header className={`topbar site-topbar${solid || open ? ' solid' : ''}`} id={home ? 'topbar' : undefined}>
        {/* the home page has its own root layout: a plain link, so the browser loads it fresh */}
        <a href="/" className="brand" aria-label="Wildfire Express home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/3d/logo-white.png" alt="Wildfire Express" width={132} height={65} />
        </a>
        <nav className="nav" aria-label="Main">
          {pages.map((n) => <Link key={n.href} href={n.href} aria-current={current(n.href)}>{n.label}</Link>)}
        </nav>
        <a className="phone" href={`tel:${COMPANY.tel}`}>{COMPANY.phone}</a>
        <Link className="pill pill-sm" href="/apply" aria-current={current('/apply')}>Apply in 90 sec <Arrow /></Link>
        <button
          ref={burger}
          className="burger"
          type="button"
          aria-expanded={open}
          aria-controls="menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((v) => !v)}
        ><span /></button>
      </header>

      <div ref={menu} className={`menu${open ? ' open' : ''}`} id="menu" aria-hidden={!open} inert={!open} data-lenis-prevent="">
        <nav aria-label="Pages">
          <a href="/" onClick={close}><small>01</small>Home</a>
          {pages.map((n, i) => (
            <Link key={n.href} href={n.href} aria-current={current(n.href)} onClick={close}>
              <small>{String(i + 2).padStart(2, '0')}</small>{n.label}
            </Link>
          ))}
        </nav>
        <div className="menu-foot">
          <Link className="pill pill-block" href="/apply" onClick={close}>Apply in 90 seconds <Arrow /></Link>
          <a className="phone" href={`tel:${COMPANY.tel}`}>Dispatch 24/7 · {COMPANY.phone}</a>
        </div>
      </div>
    </>
  );
}
