'use client';

import { useEffect } from 'react';

// Starts the home page's 3D scene (three.js, gsap, lenis) as a separate chunk once the page has hydrated.
// Module-level flag: React StrictMode runs effects twice in development.
let started = false;

export default function LandingClient() {
  useEffect(() => {
    if (started) return;
    started = true;
    import('@/lib/landing/scene').then(({ boot }) => boot());
  }, []);
  return null;
}
