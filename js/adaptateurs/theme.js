// Thème : Auto (comme le téléphone), Clair ou Sombre. Le choix n'est pas une
// donnée personnelle : il est gardé en clair pour colorer l'écran de déverrouillage.

import { lireMeta, ecrireMeta } from '../stockage/base.js';

/** @typedef {'auto'|'clair'|'sombre'} Theme */

/** @param {Theme} t */
export function appliquer(t) {
  const r = document.documentElement;
  if (t === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', t);
  const sombre = t === 'sombre' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', sombre ? '#1C1815' : '#EDE3D3');
}

/** @returns {Promise<Theme>} */
export async function lire() {
  return (await lireMeta('theme')) ?? 'auto';
}

/** @param {Theme} t */
export async function choisir(t) {
  await ecrireMeta('theme', t);
  appliquer(t);
}
