'use client';

import { useEffect } from 'react';
import { setupApplyForm } from '@/lib/landing/form';

// Starts the home page once it has hydrated: the apply wizard right away, the 3D scene (three.js, gsap,
// lenis) as a separate chunk. Module-level flag: React StrictMode runs effects twice in development.
let started = false;

export default function LandingClient() {
  useEffect(() => {
    if (started) return;
    started = true;
    setupApplyForm();
    import('@/lib/landing/scene').then(({ boot }) => boot());
  }, []);
  return null;
}
