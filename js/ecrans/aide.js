// Aide (Q163, G13) : tuile Aide dans Outils, lexique de la grimpe (Q161), « ⓘ » sur les calculs,
// et la dernière erreur de l'app (gardée sur ce téléphone, à envoyer pour les tests).

import { h, afficher, panneau, message } from './dom.js';
import { T } from '../textes.js';

const A = T.aide;

/** Une ligne « ⓘ Comment c'est calculé » qui ouvre l'explication d'un calcul. @param {keyof typeof T.aide.calculs} cle */
export function infoCalcul(cle) {
  const c = A.calculs[cle];
  return h('button.info-calcul', { on: { click: () => panneau(c.titre, () => c.texte.map(t => h('p', { style: 'margin:0;font-size:15px;line-height:1.45' }, t))) } }, h('span.rond-info', 'i'), A.commentCalcule);
}

/** Le lexique de la grimpe (Q161). @param {HTMLElement} racine @param {() => void} retour */
export function ecranLexique(racine, retour) {
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', A.lexique)),
    h('div.contenu', h('section.carte', { style: 'gap:0' },
      ...A.mots.map(([m, d], i) => h('div', { style: `padding:10px 0;${i ? 'border-top:1px solid var(--sep)' : ''}` }, h('b', m), h('p', { style: 'margin:2px 0 0;font-size:14px;line-height:1.45' }, d)))))));
}

/** La page Aide (tuile d'Outils). @param {HTMLElement} racine @param {() => void} retour */
export function ecranAide(racine, retour) {
  const ici = () => ecranAide(racine, retour);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', A.titre)),
    h('div.contenu',
      ...A.sujets.map(([titre, lignes]) => h('section.repli', {},
        h('button.tete', { on: { click: (/** @type {Event} */ e) => { const s = /** @type {HTMLElement} */ (e.currentTarget).parentElement; s?.toggleAttribute('open-repli'); s?.querySelector('.corps-aide')?.toggleAttribute('hidden'); } } }, h('b', { style: 'flex:1;text-align:left' }, titre), h('span.fleche', '▸')),
        h('div.corps-aide', { hidden: true, style: 'padding:4px 14px 12px;display:flex;flex-direction:column;gap:8px' }, ...lignes.map(l => h('p', { style: 'margin:0;font-size:15px;line-height:1.45' }, l))))),
      h('button.carte-lien', { on: { click: () => ecranLexique(racine, ici) } }, h('span.corps', h('b', A.lexique), h('span.petit', A.lexiqueAide)), h('span.fleche', '›')))));
}

/* ---------- dernière erreur (pour les tests de Red) ---------- */

const CLE = 'grimpred-derniere-erreur';
/** @returns {{t: number, texte: string}|null} */
export function derniereErreur() {
  try { const o = JSON.parse(localStorage.getItem(CLE) ?? 'null'); return o && typeof o.texte === 'string' ? o : null; } catch { return null; }
}
export function effacerErreur() { localStorage.removeItem(CLE); }
/** @param {unknown} e */
function noter(e) {
  const err = /** @type {any} */ (e);
  const texte = String(err?.stack || err?.message || err || '').split('\n').slice(0, 6).join('\n').slice(0, 1200);
  if (texte) try { localStorage.setItem(CLE, JSON.stringify({ t: Date.now(), texte })); } catch { /* plein */ }
}
if (typeof window !== 'undefined') {
  window.addEventListener('error', e => noter(e.error ?? e.message));
  window.addEventListener('unhandledrejection', e => noter(e.reason));
}

/** Panneau « Dernière erreur » (Réglages). @param {() => void} apres */
export function panneauErreur(apres) {
  const e = derniereErreur();
  panneau(A.derniereErreur, fermer => e ? [
    h('span.petit', new Date(e.t).toLocaleString('fr-BE')),
    h('pre', { style: 'margin:0;white-space:pre-wrap;font-size:12px;max-height:240px;overflow:auto;background:var(--creux);padding:10px;border-radius:10px' }, e.texte),
    h('button.btn.principal', { on: { click: async () => { try { await navigator.clipboard.writeText(`GrimpRed · ${new Date(e.t).toISOString()}\n${e.texte}`); message(A.copiee); } catch { message(A.pasCopiee); } } } }, A.copier),
    h('button.btn.moyen', { on: { click: () => { effacerErreur(); fermer(); apres(); } } }, A.effacer)
  ] : [h('p.aide', A.aucuneErreur)]);
}
