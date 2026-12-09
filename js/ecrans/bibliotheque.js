// Bibliothèque d'exercices (v0.5) : 123 fiches livrées avec l'app (contenu
// commun), recherche et catégories, fiche complète, suivi personnel
// (À découvrir · Essayé · Réussi · Maîtrisé, « + Fait aujourd'hui »).
// Une étape de séance guidée qui cite une fiche (« Nom ») la compte comme faite.

import { h, afficher, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { FICHES } from '../donnees/bibliotheque.js';
import { CATEGORIES, fiche as ficheDe } from '../noyau/assistant.js';
import { simplifier } from '../noyau/mots.js';

/** @typedef {import('../donnees/bibliotheque.js').Fiche} Fiche */
/** @typedef {import('../noyau/modele.js').Element} Element */

const B = T.biblio;
/** @type {{cat: string, cherche: string}} */
const etat = { cat: '', cherche: '' };

/** Le suivi d'une fiche (élément « exercice »). @param {string} nom */
const suiviDe = (nom) => coffre.liste('exercice').find(e => e.carnet === monCarnet() && lire(e, 'fiche') === nom);

/**
 * État d'une fiche : celui choisi, sinon « Essayé » dès qu'elle a été faite.
 * @param {string} nom
 * @returns {keyof typeof B.etats}
 */
export function etatFiche(nom) {
  const s = suiviDe(nom);
  const choisi = s ? String(lire(s, 'etat', '')) : '';
  if (choisi === 'decouvrir' || choisi === 'essaye' || choisi === 'reussi' || choisi === 'maitrise') return choisi;
  return s && /** @type {number[]} */ (lire(s, 'faits', [])).length ? 'essaye' : 'decouvrir';
}

/**
 * Note une fiche comme faite maintenant.
 * @param {string} nom
 */
export async function noterFait(nom) {
  const s = suiviDe(nom);
  /** @type {number[]} */
  const faits = s ? lire(s, 'faits', []) : [];
  if (s) await changer(s, { faits: [...faits, Date.now()] });
  else await ajouter('exercice', { fiche: nom, etat: '', faits: [Date.now()] });
}

/** @param {string} titre @param {string} texte */
const bloc = (titre, texte) => texte ? h('section.carte', { style: 'gap:6px' }, h('h2', titre),
  ...texte.split('\n').filter(Boolean).map(l => h('p', { style: 'margin:0;font-size:15px;line-height:1.45' }, l))) : null;

/**
 * Le contenu d'une fiche (pour l'écran et pour le panneau en séance).
 * @param {Fiche} f @param {{complet: boolean, ouvrir?: (nom: string) => void}} o
 */
function contenuFiche(f, o) {
  const ensuite = f.ensuite && ficheDe(f.ensuite);
  return [
    f.but && h('p', { style: 'margin:0;font-size:16px;line-height:1.45;font-weight:600' }, f.but),
    h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' },
      ...[f.categorie, f.discipline, f.niveau, f.duree ? B.duree(f.duree) : '', f.depuis ? `${B.depuis} : ${f.depuis}` : ''].filter(Boolean).map(x => h('span.etiquette-cause', x))),
    bloc(B.comment, f.comment),
    bloc(B.dose, f.dose),
    bloc(B.reussiteQuand, f.reussite),
    o.complet && bloc(B.securite, f.securite),
    o.complet && bloc(B.erreurs, f.erreurs),
    o.complet && bloc(B.facile, f.facile),
    o.complet && bloc(B.difficile, f.difficile),
    o.complet && ensuite && o.ouvrir && h('button.carte-lien', { on: { click: () => o.ouvrir?.(ensuite.nom) } }, h('span.corps', h('span.petit', B.ensuite), h('b', ensuite.nom)), h('span.fleche', '›'))
  ];
}

/**
 * Fiche dans un panneau (pendant une séance, sans la quitter).
 * @param {string} nom
 */
export function panneauFiche(nom) {
  const f = ficheDe(nom);
  if (!f) return;
  panneau(f.nom, () => /** @type {HTMLElement[]} */ (contenuFiche(f, { complet: false }).filter(x => x instanceof Node)));
}

/**
 * Écran d'une fiche.
 * @param {HTMLElement} racine @param {string} nom @param {() => void} retour
 */
export function ecranFiche(racine, nom, retour) {
  const f = ficheDe(nom);
  if (!f) { retour(); return; }
  const ici = () => ecranFiche(racine, nom, retour);
  const s = suiviDe(nom);
  /** @type {number[]} */
  const faits = s ? lire(s, 'faits', []) : [];
  const etatActuel = etatFiche(nom);
  /** @param {string} e */
  const choisir = async (e) => { if (s) await changer(s, { etat: e }); else await ajouter('exercice', { fiche: nom, etat: e, faits: [] }); ici(); };
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', f.nom)),
    h('div.contenu',
      h('section.carte', { style: 'gap:10px' }, h('h2', B.monEtat, h('span.petit', faits.length ? B.faitFois(faits.length, new Date(Math.max(...faits)).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })) : B.jamaisFait)),
        h('div.segments.quatre', { role: 'group', 'aria-label': B.monEtat }, ...Object.entries(B.etats).map(([k, l]) => h('button', { 'aria-pressed': String(etatActuel === k), on: { click: () => choisir(k) } }, l))),
        h('span.petit', B.etatAide),
        h('button.btn.moyen', { on: { click: async () => { await noterFait(nom); message(B.note); ici(); } } }, B.faitAujourdhui)),
      ...contenuFiche(f, { complet: true, ouvrir: (n) => ecranFiche(racine, n, ici) }))));
}

/**
 * Écran Bibliothèque : recherche, catégories, liste.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function ecranBibliotheque(racine, retour) {
  const ici = () => ecranBibliotheque(racine, retour);
  const liste = h('div.lignes');
  const compte = h('span.petit');
  const remplir = () => {
    const q = simplifier(etat.cherche);
    const fs = FICHES.filter(f => (!etat.cat || f.categorie === etat.cat) && (!q || simplifier(`${f.nom} ${f.but} ${f.categorie}`).includes(q)));
    compte.textContent = B.nb(fs.length);
    liste.replaceChildren(...(fs.length ? fs.map(f => {
      const e = etatFiche(f.nom);
      return h('button.ligne', { on: { click: () => ecranFiche(racine, f.nom, ici) } },
        h('span.lib', h('b', f.nom), h('span.petit', [f.categorie, f.duree ? B.duree(f.duree) : ''].filter(Boolean).join(' · '))),
        h('span.etat-fiche', { class: e }, B.etats[e]), h('span', { style: 'color:var(--gris)' }, '›'));
    }) : [h('p.aide', { style: 'padding:12px 14px;margin:0' }, B.aucun)]));
  };
  const recherche = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'search', value: etat.cherche, placeholder: B.chercher, 'aria-label': B.chercher, on: { input: (/** @type {Event} */ e) => { etat.cherche = /** @type {HTMLInputElement} */ (e.target).value; remplir(); } } }));
  remplir();
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', B.titre)),
    h('div.contenu',
      recherche,
      h('div.filtres', { role: 'group', 'aria-label': B.court },
        h('button.puce', { 'aria-pressed': String(!etat.cat), on: { click: () => { etat.cat = ''; ici(); } } }, B.toutes),
        ...CATEGORIES.map(c => h('button.puce', { 'aria-pressed': String(etat.cat === c), on: { click: () => { etat.cat = c; ici(); } } }, c))),
      compte, liste)));
}
