// « En gros » (Q162, G12) : pour une séance notée après coup, une ligne par cote avec le nombre
// de réussis et d'essayés, au lieu de chaque passage. Ce sont des passages sans bloc précis
// (marqués enGros), comptés dans le niveau comme les autres. La carte se redessine seule,
// sans toucher au reste de l'écran (bilan en cours de saisie).

import { h } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, supprimer } from '../session.js';
import { lire } from '../noyau/modele.js';
import { COMMUNE } from '../noyau/echelles.js';
import { echelleDe } from './salles.js';

/** @typedef {import('../noyau/modele.js').Element} Element */

const E = T.enGros;

/** @param {Element} seance */
export function carteEnGros(seance) {
  const act = String(lire(seance, 'activite', 'bloc'));
  if (act !== 'bloc' && act !== 'voie') return null;
  const salle = coffre.trouver(String(lire(seance, 'salle', '')));
  const ech = salle ? echelleDe(salle, /** @type {any} */ (act)) : [];
  const cotes = ech.length ? ech.map(x => x.n) : [...COMMUNE[/** @type {'bloc'|'voie'} */ (act)]];
  const des = () => coffre.liste('passage').filter(p => lire(p, 'seance') === seance.id && lire(p, 'enGros', false));
  let ouvert = des().length > 0;
  const zone = h('section.repli', {});

  /** @param {string} cote @param {number} ok @param {number} essais */
  const fixer = async (cote, ok, essais) => {
    const ps = des().filter(p => lire(p, 'cote') === cote);
    const voulu = { ok: Math.max(0, ok), echec: Math.max(0, essais - ok) };
    for (const r of /** @type {const} */ (['ok', 'echec'])) {
      const ici = ps.filter(p => lire(p, 'resultat') === r);
      if (ici.length > voulu[r]) await supprimer(ici.slice(voulu[r]));
      for (let i = ici.length; i < voulu[r]; i++) await ajouter('passage', { seance: seance.id, cote, resultat: r, heure: Number(lire(seance, 'fin', 0)) || Number(lire(seance, 'debut', 0)), discipline: act, salle: salle?.id ?? '', enGros: true });
    }
    dessiner();
  };
  const dessiner = () => {
    const ps = des();
    const total = ps.length;
    const lignes = cotes.map(c => {
      const ok = ps.filter(p => lire(p, 'cote') === c && lire(p, 'resultat') === 'ok').length;
      const essais = ps.filter(p => lire(p, 'cote') === c).length;
      const pas = (/** @type {string} */ lib, /** @type {number} */ v, /** @type {(v: number) => void} */ f) => h('span.pas-a-pas.mini-pas', { 'aria-label': `${lib} ${c}` },
        h('button', { 'aria-label': `${lib} ${c} : un de moins`, disabled: v === 0, on: { click: () => f(v - 1) } }, '−'), h('b', String(v)),
        h('button', { 'aria-label': `${lib} ${c} : un de plus`, on: { click: () => f(v + 1) } }, '+'));
      return h('div.ligne-engros', h('b.cote-engros', c),
        pas(E.reussis, ok, v => fixer(c, v, Math.max(essais, v))),
        pas(E.essayes, essais, v => fixer(c, Math.min(ok, v), v)));
    });
    zone.toggleAttribute('open-repli', ouvert);
    zone.replaceChildren(
      h('button.tete', { 'aria-expanded': String(ouvert), on: { click: () => { ouvert = !ouvert; dessiner(); } } },
        h('span', { style: 'flex:1;text-align:left' }, E.titre), h('span.resume', total ? E.resume(total) : E.aide), h('span.fleche', ouvert ? '▾' : '▸')),
      ...(ouvert ? [h('p.petit', { style: 'margin:0;padding:8px 14px 0' }, E.explication), h('div.entete-engros', h('span'), h('span', E.reussis), h('span', E.essayes)), ...lignes] : []));
  };
  dessiner();
  return zone;
}
