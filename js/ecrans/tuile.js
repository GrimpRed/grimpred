// La tuile d'un bloc ou d'une voie (D11) : la vraie couleur des prises, la cote
// en haut à gauche, l'inclinaison en haut à droite, l'équivalence (ou le n° de
// couloir pour une voie) en bas à droite ; la marque posée sur le bord du haut.
// 'grande' en séance (4 par ligne), 'petite' ailleurs (5 par ligne).

import { h } from './dom.js';
import { lire } from '../noyau/modele.js';
import { COULEURS, INCLINAISONS, equivalence, estCommune } from '../noyau/echelles.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {import('../noyau/echelles.js').Niveau} Niveau */

const SVG = 'http://www.w3.org/2000/svg';

/** @param {string} trace */
function inclinaison(trace) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('width', '14'); s.setAttribute('height', '14'); s.setAttribute('viewBox', '0 0 14 14'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', trace); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2.2'); p.setAttribute('fill', 'none');
  s.appendChild(p);
  return s;
}

/**
 * Nom lisible d'un bloc : « Rose 5 · dévers ».
 * @param {Element} bloc
 */
export function nomDuBloc(bloc) {
  const c = COULEURS[/** @type {keyof typeof COULEURS} */ (lire(bloc, 'couleur', 'blanc'))]?.nom ?? '';
  const i = INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (lire(bloc, 'inclinaison', 'vertical'))]?.nom.toLowerCase() ?? '';
  return `${c} ${lire(bloc, 'niveau', '')} · ${i}`;
}

/**
 * @param {Element} bloc
 * @param {Niveau[]} echelle  niveaux de la salle pour cette discipline
 * @param {{taille?: 'grande'|'petite', choisie?: boolean, marque?: HTMLElement|null, onclick?: () => void}} [o]
 */
export function tuile(bloc, echelle, o = {}) {
  const couleur = COULEURS[/** @type {keyof typeof COULEURS} */ (lire(bloc, 'couleur', 'blanc'))] ?? COULEURS.blanc;
  const incl = INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (lire(bloc, 'inclinaison', 'vertical'))] ?? INCLINAISONS.vertical;
  const niveau = String(lire(bloc, 'niveau', ''));
  const couloir = lire(bloc, 'couloir', '');
  const bas = couloir ? `n° ${couloir}` : (estCommune(echelle) ? '' : `≈ ${equivalence(echelle, niveau) ?? '?'}`);
  return h('button.tuile', {
    class: [o.taille === 'grande' ? 'grande' : '', o.choisie ? 'choisie' : '', couleur === COULEURS.blanc ? 'claire' : ''].join(' '),
    style: `background:${couleur.fond};color:${couleur.encre}`,
    'aria-label': `${nomDuBloc(bloc)}${bas ? ', ' + bas : ''}`,
    'aria-pressed': o.choisie ? 'true' : undefined,
    on: o.onclick ? { click: o.onclick } : undefined
  },
  // B1 : un nom long (« Orange ») prend toute la largeur ; l'inclinaison descend en bas à gauche.
  ...(niveau.length > 3
    ? [h('span.haut', h('span.cote.longue', niveau)), h('span.bas-tuile.avec-incl', inclinaison(incl.trace), h('span', bas))]
    : [h('span.haut', h('span.cote', niveau), inclinaison(incl.trace)), h('span.bas-tuile', bas)]),
  o.marque ?? null);
}

/**
 * Texte d'une mini-tuile (fil de séance, listes) : 3 caractères au plus (B2) ;
 * un niveau-couleur « Orange » devient « Ora ».
 * @param {string} niveau
 */
export const court = (niveau) => niveau.length > 3 ? niveau.slice(0, 3) : niveau;
