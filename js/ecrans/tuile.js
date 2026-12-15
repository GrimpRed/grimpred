// La tuile d'un bloc ou d'une voie (D11) : la vraie couleur des prises, la cote
// en haut à gauche, l'inclinaison en haut à droite, l'équivalence (ou le n° de
// couloir pour une voie) en bas à droite ; la marque posée sur le bord du haut.
// 'grande' en séance (4 par ligne), 'petite' ailleurs (5 par ligne).

import { h } from './dom.js';
import { lire } from '../noyau/modele.js';
import { COULEURS, INCLINAISONS, equivalence, estCommune, teinte } from '../noyau/echelles.js';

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
  const c = teinte(String(lire(bloc, 'couleur', 'blanc')), String(lire(bloc, 'nuance', ''))).nom;
  const i = INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (lire(bloc, 'inclinaison', 'vertical'))]?.nom.toLowerCase() ?? '';
  return `${c} ${lire(bloc, 'niveau', '')} · ${i}`;
}

/**
 * @param {Element} bloc
 * @param {Niveau[]} echelle  niveaux de la salle pour cette discipline
 * @param {{taille?: 'grande'|'petite', choisie?: boolean, marque?: HTMLElement|null, onclick?: () => void, etoile?: boolean, secteur?: string}} [o]
 */
export function tuile(bloc, echelle, o = {}) {
  const couleur = teinte(String(lire(bloc, 'couleur', 'blanc')), String(lire(bloc, 'nuance', '')));
  const incl = INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (lire(bloc, 'inclinaison', 'vertical'))] ?? INCLINAISONS.vertical;
  const niveau = String(lire(bloc, 'niveau', ''));
  const couloir = lire(bloc, 'couloir', '');
  const eq = couloir ? `n° ${couloir}` : (estCommune(echelle) ? '' : `≈ ${equivalence(echelle, niveau) ?? '?'}`);
  // Q174 (0.7.1) : le repère du secteur en bas à gauche, l'équivalence à droite
  const bas = o.secteur ? h('span', { style: 'display:flex;width:100%;justify-content:space-between;gap:2px' }, h('span.sect-tuile', o.secteur), h('span', eq)) : eq;
  return h('button.tuile', {
    class: [o.taille === 'grande' ? 'grande' : '', o.choisie ? 'choisie' : '', couleur.fond === COULEURS.blanc.fond ? 'claire' : ''].join(' '),
    style: `background:${couleur.fond};color:${couleur.encre}`,
    'aria-label': `${nomDuBloc(bloc)}${eq ? ', ' + eq : ''}${o.secteur ? ', secteur ' + o.secteur : ''}${o.etoile ? ', à essayer' : ''}`,
    'aria-pressed': o.choisie ? 'true' : undefined,
    on: o.onclick ? { click: o.onclick } : undefined
  },
  // 0.6.1 (Red) : un niveau qui porte un nom de couleur devient un rond de cette couleur, cerclé de blanc.
  ...(rondNiveau(niveau)
    ? [h('span.haut', h('span.rond-niveau', { style: `background:${rondNiveau(niveau)}`, role: 'img', 'aria-label': niveau }), inclinaison(incl.trace)), h('span.bas-tuile', bas)]
    // B1 : un autre nom long prend toute la largeur ; l'inclinaison descend en bas à gauche.
    : niveau.length > 3
    ? [h('span.haut', h('span.cote.longue', niveau)), h('span.bas-tuile.avec-incl', inclinaison(incl.trace), h('span', bas))]
    : [h('span.haut', h('span.cote', niveau), inclinaison(incl.trace)), h('span.bas-tuile', bas)]),
  o.marque ?? null,
  o.etoile ? h('span.etoile-tuile', { 'aria-hidden': 'true' }, '★') : null);   // Q157
}

/**
 * Texte d'une mini-tuile (fil de séance, listes) : 3 caractères au plus (B2) ;
 * un niveau-couleur « Orange » devient « Ora ».
 * @param {string} niveau
 */
export const court = (niveau) => niveau.length > 3 ? niveau.slice(0, 3) : niveau;

/**
 * Couleur d'un niveau qui porte un nom de couleur (« Orange », « vert »), sinon ''.
 * @param {string} niveau
 */
export function rondNiveau(niveau) {
  const n = niveau.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const c = Object.entries(COULEURS).find(([k, v]) => k === n || v.nom.toLowerCase() === n);
  return c ? c[1].fond : '';
}
