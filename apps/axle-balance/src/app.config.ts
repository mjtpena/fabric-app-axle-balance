/**
 * App configuration. No React imports here: tools/seed-fabric.mjs loads this file in Node to export seed rows.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  { sub: 'demo-admin', name: 'Maren Lind', email: 'maren@freight.example', isAdmin: true, role: 'Transport planner' },
  { sub: 'demo-loader', name: 'Tomas Vega', email: 'tomas@freight.example', isAdmin: false, role: 'Loader' },
];

export const config: AppConfig<Schema> = {
  appId: 'axle-balance',
  title: 'Axle Balance',
  tagline: 'Trailer load plan, axle moments & LIFO sequence',
  accent: 'sea',
  logoPaths: [
    'M3 14h18',
    'M5 14V8h14v6',
    'M7 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
    'M17 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
    'M12 5v9',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Beam', end: true },
    { to: '/sheet', label: "Loader's sheet" },
    { to: '/weighbridge', label: 'Weighbridge' },
    { to: '/stops', label: 'Stop board' },
    { to: '/manifest', label: 'Manifest' },
    { to: '/about', label: 'About' },
  ],
};
