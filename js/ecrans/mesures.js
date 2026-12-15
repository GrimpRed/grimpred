// Mesures (N1, Q151 à Q153) : « + Mesures » depuis Évolution › Corps ; une ligne par mesure avec
// la dernière valeur rappelée ; « + Mesure » pour en créer une à soi ; masquer celles qu'on ne
// fait pas ; rappel « Mesures de la semaine » réglable, éteint par défaut.

import { h, afficher, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { definitions, serie, cleNeuve } from '../noyau/mesures.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {import('../noyau/mesures.js').DefMesure} DefMesure */

const M = T.mesures;
const JOUR = 86_400_000;
const jourIso = (/** @type {number} */ t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dateCourte = (/** @type {number} */ t) => new Date(t).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' });

export const mesProfil = () => coffre.liste('profil').find(p => p.carnet === monCarnet());
export const mesMesures = () => coffre.liste('mesure').filter(m => m.carnet === monCarnet());

/** Le rappel « Mesures de la semaine » (Q152) : seulement s'il est allumé et rien depuis 7 jours. */
export function rappelMesuresDu() {
  const p = mesProfil();
  if (!p || String(lire(p, 'rappelMesures', 'jamais')) !== 'semaine') return false;
  const der = Math.max(0, ...mesMesures().map(m => Number(lire(m, 'date', 0))));
  return Date.now() - der > 7 * JOUR;
}

/**
 * Noter des mesures (ou modifier une prise existante).
 * @param {HTMLElement} racine @param {() => void} retour @param {string} [id]
 */
export function ecranMesures(racine, retour, id) {
  const ici = () => ecranMesures(racine, retour, id);
  const p = mesProfil();
  const { toutes, visibles, masquees } = definitions(p);
  const existante = id ? coffre.trouver(id) : undefined;
  /** @type {Record<string, number>} */
  const valeurs = { ...(existante ? /** @type {Record<string, number>} */ (lire(existante, 'valeurs', {})) : {}) };
  let jour = jourIso(existante ? Number(lire(existante, 'date', Date.now())) : Date.now());
  const toutes0 = mesMesures();
  const note = /** @type {HTMLTextAreaElement} */ (h('textarea', { rows: 2, maxlength: 400 }, existante ? String(lire(existante, 'note', '')) : ''));

  /** @param {DefMesure} d */
  const champ = (d) => {
    const s = serie(toutes0.filter(m => m.id !== id), d.cle);
    const der = s.at(-1);
    const input = /** @type {HTMLInputElement} */ (h('input', { type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: valeurs[d.cle] ?? '', 'aria-label': d.nom,
      on: { input: (/** @type {Event} */ e) => { const v = /** @type {HTMLInputElement} */ (e.target).value; if (v === '') delete valeurs[d.cle]; else valeurs[d.cle] = Number(v); } } }));
    return h('div.champ-mesure',
      h('div', { style: 'display:flex;align-items:baseline;gap:8px' }, h('b', { style: 'flex:1' }, d.nom + (d.unite ? ` (${d.unite})` : '')),
        der && h('span.petit', M.derniere(String(der.v), dateCourte(der.t)))),
      d.aide && h('span.petit', d.aide), input);
  };
  const champDate = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: jour, max: jourIso(Date.now()), on: { change: (/** @type {Event} */ e) => { jour = /** @type {HTMLInputElement} */ (e.target).value || jourIso(Date.now()); } } }));

  const nouvelle = () => panneau(M.nouvelle, fermer => {
    const nom = /** @type {HTMLInputElement} */ (h('input', { type: 'text', maxlength: 30, placeholder: M.nomExemple }));
    const unite = /** @type {HTMLInputElement} */ (h('input', { type: 'text', maxlength: 8, placeholder: 'kg, s, cm…' }));
    let sens = /** @type {'haut'|'bas'} */ ('haut');
    const seg = h('div.segments', { role: 'group', 'aria-label': M.sens });
    const dessiner = () => seg.replaceChildren(...(/** @type {const} */ ([['haut', M.plusHaut], ['bas', M.plusBas]])).map(([k, l]) => h('button', { 'aria-pressed': String(sens === k), on: { click: () => { sens = k; dessiner(); } } }, l)));
    dessiner();
    const err = h('p.erreur', { role: 'alert' });
    return [h('label.champ', M.nom, nom), h('label.champ', M.unite, unite), h('span.etiquette', M.sens), seg, err,
      h('button.btn.principal', { on: { click: async () => {
        if (!nom.value.trim()) { err.textContent = M.nomManque; return; }
        if (!p) return;
        const perso = /** @type {DefMesure[]} */ (lire(p, 'mesuresPerso', []));
        await changer(p, { mesuresPerso: [...perso, { cle: cleNeuve(nom.value.trim(), toutes), nom: nom.value.trim(), unite: unite.value.trim(), sens }] });
        fermer(); ici();
      } } }, M.creer)];
  });
  const gerer = () => panneau(M.lesquelles, fermer => [h('p.petit', { style: 'margin:0' }, M.lesquellesAide), h('div.lignes',
    ...toutes.map(d => h('button.ligne', { role: 'switch', 'aria-checked': String(!masquees.has(d.cle)), on: { click: async () => {
      if (!p) return;
      const m = new Set(masquees); if (m.has(d.cle)) m.delete(d.cle); else m.add(d.cle);
      await changer(p, { mesuresMasquees: [...m] }); fermer(); ici();
    } } }, h('span.lib', d.nom, d.perso ? h('span.petit', M.aMoi) : null), h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(!masquees.has(d.cle)) }))))]);
  const rappel = p ? String(lire(p, 'rappelMesures', 'jamais')) : 'jamais';

  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', existante ? M.modifier : M.titre),
      h('button.icone', { 'aria-label': T.options, on: { click: () => panneau(M.titre, fermer => [h('div.lignes',
        h('button.ligne', { on: { click: () => { fermer(); nouvelle(); } } }, h('span.lib', M.plusMesure), h('span.val', '›')),
        h('button.ligne', { on: { click: () => { fermer(); gerer(); } } }, h('span.lib', M.lesquelles), h('span.val', '›')),
        h('button.ligne', { on: { click: async () => { fermer(); if (p) await changer(p, { rappelMesures: rappel === 'semaine' ? 'jamais' : 'semaine' }); ici(); } } }, h('span.lib', M.rappel), h('span.val', rappel === 'semaine' ? M.chaqueSemaine : M.jamais)),
        existante && h('button.ligne', { on: { click: async () => { fermer(); await changer(existante, { supprime: true }); message(M.supprimee); retour(); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, M.supprimer)))]) } }, '⋯')),
    h('div.contenu',
      h('p.aide', M.aide),
      h('label.champ', M.quand, champDate),
      ...visibles.map(champ),
      h('button.btn.ajout.moyen', { on: { click: nouvelle } }, M.plusMesure),
      h('label.champ', M.note, note),
      h('div.rappel', { style: 'flex-direction:row;align-items:center;gap:8px;padding:10px 14px;font-size:13px' }, M.sante)),
    h('div.bas', h('button.btn.principal', { on: { click: async () => {
      const [a, mo, j] = jour.split('-').map(Number);
      const date = jourIso(Date.now()) === jour ? Date.now() : new Date(a, mo - 1, j, 12).getTime();
      if (!Object.keys(valeurs).length && !note.value.trim()) { retour(); return; }
      if (existante) await changer(existante, { date, valeurs, note: note.value.trim() });
      else await ajouter('mesure', { date, valeurs, note: note.value.trim() });
      message(M.notees); retour();
    } } }, T.enregistrer))));
}
