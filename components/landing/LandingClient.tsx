'use client';

import { useEffect } from 'react';

// Starts the home page once it has hydrated, as a separate chunk: the pre-rendered frame player (lib/landing/story.ts).
// `/?debug` runs the live 3D scene instead (lib/landing/scene.ts), which scripts/render-frames.mjs renders the frames
// from. Module-level flag: React StrictMode runs effects twice in development.
let started = false;

export default function LandingClient() {
  useEffect(() => {
    if (started) return;
    started = true;
    if (new URLSearchParams(location.search).has('debug')) import('@/lib/landing/scene').then(({ boot }) => boot());
    else import('@/lib/landing/story').then(({ boot }) => boot());
  }, []);
  return null;
}
