// « + Passage » hors séance (Q149, G3) : grimpe libre, extérieur, passage oublié. Un passage
// existe seul (D3) ; il rejoint la séance de ce jour-là s'il y en a une, sinon il reste seul.

import { h, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { tuile, nomDuBloc } from './tuile.js';
import { echelleDe, blocsDe, disciplinesDe } from './salles.js';

/** @typedef {import('../noyau/modele.js').Element} Element */

const P = T.passage;
const jourIso = (/** @type {number} */ t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * La séance de ce jour-là (même salle d'abord), s'il y en a une.
 * @param {number} heure @param {string} salle @param {string} discipline
 */
export function seanceDuJour(heure, salle, discipline) {
  const d0 = new Date(heure); d0.setHours(0, 0, 0, 0);
  const d1 = d0.getTime() + 86_400_000;
  const ss = coffre.liste('seance').filter(s => s.carnet === monCarnet() && Number(lire(s, 'debut', 0)) >= d0.getTime() && Number(lire(s, 'debut', 0)) < d1);
  return ss.find(s => lire(s, 'salle', '') === salle && salle) ?? ss.find(s => lire(s, 'activite', '') === discipline) ?? null;
}

/**
 * Résultat et date d'un passage, puis enregistrement.
 * @param {{bloc?: Element, salle?: Element, discipline: string, cote?: string}} q @param {() => void} apres
 */
export function panneauResultat(q, apres) {
  let jour = jourIso(Date.now());
  const champ = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: jour, max: jour, on: { change: (/** @type {Event} */ e) => { jour = /** @type {HTMLInputElement} */ (e.target).value || jourIso(Date.now()); } } }));
  panneau(q.bloc ? nomDuBloc(q.bloc) : `${P.sansBloc} · ${q.cote ?? ''}`, fermer => [
    h('label.champ', P.quand, champ),
    h('div.rangee', { style: 'flex-wrap:nowrap' },
      ...(/** @type {const} */ ([['ok', '✓', T.seance.reussi], ['sec', 'sec', T.seance.sec], ['echec', '✗', T.seance.echoue]])).map(([k, sym, lib]) =>
        h('button.btn.resultat', { class: k === 'ok' ? 'ok' : k === 'echec' ? 'echec' : '', 'aria-label': lib, on: { click: async () => {
          const auj = jourIso(Date.now()) === jour;
          const [a, m, j] = jour.split('-').map(Number);
          const heure = auj ? Date.now() : new Date(a, m - 1, j, 12).getTime();
          const salleId = q.salle?.id ?? '';
          const s = seanceDuJour(heure, salleId, q.discipline);
          /** @type {Record<string, unknown>} */
          const v = { resultat: k, heure, discipline: q.discipline, salle: salleId, seance: s?.id ?? '' };
          if (q.bloc) v.bloc = q.bloc.id; else v.cote = q.cote ?? '';
          await ajouter('passage', v);
          fermer();
          message(s ? P.ajouteSeance : P.ajouteSeul);
          apres();
        } } }, sym))),
    h('p.petit', P.aide)]);
}

/**
 * Depuis Programme : choisir la salle (ou « sans salle »), puis le bloc ou la cote.
 * @param {() => void} apres
 */
export function nouveauPassage(apres) {
  const salles = coffre.liste('salle').filter(s => !lire(s, 'archive', false));
  const sansSalle = () => panneau(P.sansSalle, fermer => {
    let d = 'bloc';
    const cote = /** @type {HTMLInputElement} */ (h('input', { type: 'text', maxlength: 8, placeholder: '6a, 7A…' }));
    const seg = h('div.segments', { role: 'group' });
    const dessiner = () => seg.replaceChildren(...[['bloc', T.seance.activites.bloc], ['voie', T.seance.activites.voie]].map(([k, l]) =>
      h('button', { 'aria-pressed': String(d === k), on: { click: () => { d = k; dessiner(); } } }, l)));
    dessiner();
    return [seg, h('label.champ', P.cote, cote),
      h('button.btn.principal', { on: { click: () => { if (!cote.value.trim()) return; fermer(); panneauResultat({ discipline: d, cote: cote.value.trim() }, apres); } } }, P.suivant)];
  });
  /** @param {Element} salle */
  const grille = (salle) => {
    const ds = disciplinesDe(salle);
    panneau(String(lire(salle, 'nom', '')), fermer => ds.flatMap(d => {
      const ech = echelleDe(salle, /** @type {any} */ (d));
      const blocs = blocsDe(salle.id).filter(b => lire(b, 'discipline', 'bloc') === d && !lire(b, 'archive', false));
      return [ds.length > 1 && h('span.etiquette', T.seance.activites[/** @type {'bloc'|'voie'} */ (d)]),
        h('div.grille', ...blocs.map(b => tuile(b, ech, { onclick: () => { fermer(); panneauResultat({ bloc: b, salle, discipline: d }, apres); } })))];
    }));
  };
  if (!salles.length) { sansSalle(); return; }
  panneau(P.titre, fermer => [h('div.lignes',
    ...salles.map(s => h('button.ligne', { on: { click: () => { fermer(); grille(s); } } }, h('span.lib', String(lire(s, 'nom', ''))), h('span.val', '›'))),
    h('button.ligne', { on: { click: () => { fermer(); sansSalle(); } } }, h('span.lib', P.sansSalle, h('span.petit', P.sansSalleAide)), h('span.val', '›')))]);
}
