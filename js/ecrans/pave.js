// Pavé numérique pour le code à 6 chiffres (D2, changé par Red le 8/12/2026).
// Les chiffres tapés ne sont jamais affichés, seulement les points.

import { h } from './dom.js';

export const LONGUEUR_CODE = 6;

/**
 * @param {{titre: string, aide?: string, erreur?: string, fini: (code: string) => void}} o
 * @returns {{el: HTMLElement, vider: (erreur?: string) => void}}
 */
export function pave(o) {
  let code = '';
  const points = h('div.points', { role: 'img', 'aria-label': '0 chiffre sur 6' });
  const err = h('p.erreur', { role: 'alert' }, o.erreur ?? '');
  const dessiner = () => {
    points.replaceChildren(...Array.from({ length: LONGUEUR_CODE }, (_, i) => h('span', { class: i < code.length ? 'plein' : '' })));
    points.setAttribute('aria-label', `${code.length} chiffre${code.length > 1 ? 's' : ''} sur ${LONGUEUR_CODE}`);
  };
  /** @param {string} c */
  const taper = (c) => {
    if (code.length >= LONGUEUR_CODE) return;
    code += c;
    err.textContent = '';
    dessiner();
    if (code.length === LONGUEUR_CODE) { const fait = code; setTimeout(() => o.fini(fait), 120); }
  };
  const effacer = () => { code = code.slice(0, -1); dessiner(); };
  const touche = (/** @type {string} */ c) => h('button.touche', { type: 'button', on: { click: () => taper(c) } }, c);
  const clavier = (/** @type {KeyboardEvent} */ e) => {
    if (/^[0-9]$/.test(e.key)) taper(e.key);
    else if (e.key === 'Backspace') effacer();
  };
  const el = h('div.pave', { on: { keydown: clavier }, tabindex: '0' },
    h('p.titre-pave', { 'data-titre': '' }, o.titre),
    o.aide && h('p.aide', o.aide),
    points, err,
    h('div.touches',
      ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(touche),
      h('span'), touche('0'),
      h('button.touche.effacer', { type: 'button', 'aria-label': 'Effacer un chiffre', on: { click: effacer } }, '⌫')));
  dessiner();
  return {
    el,
    vider: (erreur) => { code = ''; err.textContent = erreur ?? ''; dessiner(); }
  };
}
