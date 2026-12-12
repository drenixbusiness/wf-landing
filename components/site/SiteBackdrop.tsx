'use client';

import { usePathname } from 'next/navigation';

// Still frames rendered from the home page's 3D scene (public/assets/3d/frames): each inner page sits over
// one, darkened by the same scrims the home page uses, instead of running the live scene behind text.
const FRAMES: Record<string, string> = {
  '/about': 'dock',
  '/services': 'freight',
  '/company-drivers': 'tractor',
  '/owner-operators': 'pay',
  '/careers': 'road',
  '/contact': 'night',
};
// text-only pages: the frame stays almost fully covered
const DIM = ['/privacy', '/terms'];

export default function SiteBackdrop() {
  const path = usePathname();
  const shot = FRAMES[path] ?? 'calm';
  return (
    <div className={`backdrop${DIM.includes(path) ? ' backdrop-dim' : ''}`} aria-hidden="true">
      <picture key={shot}>
        <source media="(orientation: portrait)" srcSet={`/assets/3d/frames/${shot}-p.webp`} />
        <img src={`/assets/3d/frames/${shot}.webp`} alt="" width={1920} height={1080} fetchPriority="high" decoding="async" />
      </picture>
    </div>
  );
}
