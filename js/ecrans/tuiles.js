// Formes communes de la 0.6.2 (D12 détaillée, règles d'harmonie H1 à H8) :
// grande tuile (2 par ligne), carte teintée, ✎ nuit, les 7 jours.

import { h, picto } from './dom.js';

/** Pictogrammes des pages de la 0.6.2 (dessinés, comme ceux de dom.js). */
export const ICO = {
  aide: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17v.5',
  profil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  cible: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  jours: 'M4 5h16v15H4zM4 10h16M8 14h2M12 14h2M16 14h2',
  groupe: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a2.5 2.5 0 1 0 0-5M18 15c2 .5 3 2 3 5',
  livres: 'M4 4h5v16H4zM10 4h5v16h-5zM16 5l4 1-3 14-4-1z',
  sauve: 'M12 15V4M7 9l5-5 5 5M4 15v5h16v-5',
  recoit: 'M12 4v11M7 10l5 5 5-5M4 15v5h16v-5',
  donnees: 'M4 6c0-2 16-2 16 0v12c0 2-16 2-16 0zM4 6c0 2 16 2 16 0M4 12c0 2 16 2 16 0',
  reglages: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  outils: 'M14 6a4 4 0 0 0 5 5l-8 8a2 2 0 0 1-3-3l8-8a4 4 0 0 0-2-2z',
  crayon: 'M4 20l4-1 10-10-3-3L5 16zM14 7l3 3',
  drapeau: 'M5 21V4h11l-2 4 2 4H5',
  photo: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  salle: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6',
  eclair: 'M13 3L5 14h6l-1 7 8-11h-6z'
};

/** Couleurs des activités (0.6.1), pour les points des 7 jours. */
export const COULEUR_ACT = /** @type {Record<string, string>} */ ({ bloc: 'var(--bloc)', voie: 'var(--voie)', maison: 'var(--maison)', course: 'var(--course)' });

/**
 * Grande tuile : pictogramme rond, titre, une info (chiffre clé ou phrase), ouvre une page.
 * @param {{teinte: string, ico: string, titre: string, grand?: string|Node, sous?: string, plein?: boolean, alerte?: boolean, bas?: Node[]|Node, onclick: () => void, nom?: string}} o
 */
export function grandeTuile(o) {
  return h('button.grande-tuile', { class: [o.plein ? 'pleine' : '', o.alerte ? 'alerte' : ''].filter(Boolean).join(' '), style: `--t:${o.teinte}`, 'data-nom': o.nom, on: { click: o.onclick } },
    h('span.tete-tuile', h('span.rond', picto(o.ico, { taille: 18 })), h('b.titre-tuile', o.titre)),
    o.grand !== undefined && o.grand !== '' && (typeof o.grand === 'string' ? h('b.grand-tuile', o.grand) : o.grand),
    o.sous && h('span.sous', o.sous),
    o.bas && h('span.bas-tuile', o.bas));
}

/** Petits ronds de couleur en bas d'une tuile (G5) : une lettre sur sa couleur. @param {Array<{lettre: string, fond: string, encre?: string}>} l */
export const pastilles = (l) => l.slice(0, 7).map(x => h('span.pastille', { style: `background:${x.fond};color:${x.encre ?? 'var(--sur-gp)'}` }, x.lettre));

/** Les 7 jours (H7) : lettre, puis un point de la couleur de l'activité ; jour sans activité en gris. @param {string[]} acts lundi d'abord */
export function septJours(acts) {
  return h('span.sept-jours', { 'aria-hidden': 'true' },
    ...'LMMJVSD'.split('').map((l, i) => h('span', { class: acts[i] ? '' : 'sans' }, l)),
    ...acts.map(a => h('span.point-jour', { style: a ? `background:${COULEUR_ACT[a] ?? 'var(--gris)'}` : '' })));
}

/** ✎ posé sur une surface colorée (H3) : bouton nuit, crayon ocre. @param {string} aria @param {() => void} f */
export function crayon(aria, f) {
  return h('button.crayon-nuit', { 'aria-label': aria, on: { click: (/** @type {Event} */ e) => { e.stopPropagation(); f(); } } }, picto(ICO.crayon, { taille: 19 }));
}

/** Petit drapeau d'un jalon (H5). */
export const drapeau = () => h('span.drapeau', { 'aria-hidden': 'true' }, picto(ICO.drapeau, { taille: 15, trait: 2.4 }));

/**
 * Carte teintée (sections de Grimpe) : contour et en-tête de la teinte, pictogramme rond.
 * @param {string} t teinte @param {string} ico @param {string} titre @param {string} droite @param {...(Node|string|false|null|undefined)} corps
 */
export function carteT(t, ico, titre, droite, ...corps) {
  return h('section.carte-t', { style: `--t:${t}` },
    h('div.tete-t', h('span.rond', picto(ico, { taille: 17 })), h('b', titre), h('span.droite', droite)), h('div.corps-t', ...corps));
}

/** Segment de période des détails d'Évolution (Q86) : 4 sem. · 8 sem. · 6 mois. @param {number} semaines @param {(n: number) => void} choisir */
export function segPeriode(semaines, choisir) {
  return h('div.segments', { role: 'group', 'aria-label': 'Période' },
    ...(/** @type {Array<[number, string]>} */ ([[4, '4 sem.'], [8, '8 sem.'], [26, '6 mois']])).map(([n, l]) => h('button', { 'aria-pressed': String(semaines === n), on: { click: () => choisir(n) } }, l)));
}

/** Sections ouvertes (G1), gardées tant que l'app tourne. */
const OUVERTES = new Set(['infos:moi']);
/**
 * G1 (0.7.1) : section repliable (titre, résumé à droite ; ouverte, son contenu). L'état est retenu par clé.
 * @param {string} cle @param {string} titre @param {string} resume @param {() => Array<Node|string|false|null|undefined>} contenu
 */
export function section(cle, titre, resume, contenu) {
  const s = h('section.repli', { 'data-cle': cle });
  const dessiner = () => {
    const ouvert = OUVERTES.has(cle);
    s.toggleAttribute('open-repli', ouvert);
    s.replaceChildren(
      h('button.tete', { 'aria-expanded': String(ouvert), on: { click: () => { if (OUVERTES.has(cle)) OUVERTES.delete(cle); else OUVERTES.add(cle); dessiner(); } } },
        h('span', { 'aria-hidden': 'true', style: 'width:14px' }, ouvert ? '▾' : '▸'), h('span', { style: 'flex:1' }, titre), h('span.resume', resume)),
      ouvert ? h('div.corps-repli.lignes', ...contenu()) : '');
  };
  dessiner();
  return s;
}
