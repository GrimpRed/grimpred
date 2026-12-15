// Évolution repensée (0.7.2, D12 modifiée, Q178 à Q183, toile page 15).
// Calculs sur une période choisie : niveau et sa courbe, chiffres et tendances,
// régularité, alertes pour le coach, réponses pour le grimpeur. Aucun DOM.

import { lire, estSupprime } from './modele.js';
import { COMMUNE, rang } from './echelles.js';
import { duree, niveauConsolide, JOUR, lundi } from './calculs.js';
import { versSuivant, parInclinaison, douleursParZone, bilanPeriode } from './progres.js';

/** @typedef {import('./modele.js').Element} Element */
/** @typedef {import('./echelles.js').Discipline} Discipline */
/** @typedef {(id: string) => Element|undefined} Trouver */
/** @typedef {'4s'|'3m'|'1a'|'tout'|'choix'} ClePeriode */
/** @typedef {{cle: ClePeriode, de: number, a: number}} Periode */

const vivants = (/** @type {Element[]} */ l) => l.filter(e => !estSupprime(e));
const debut = (/** @type {Element} */ s) => Number(lire(s, 'debut', 0));
const minuit = (/** @type {number} */ t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/**
 * Bornes d'une période (Q180) : 4 semaines, 3 mois, 1 an, tout, ou du mois … au mois ….
 * @param {ClePeriode} cle @param {{seances?: Element[], de?: string, a?: string}} [o] de, a : « AAAA-MM »
 * @param {number} [maintenant]
 * @returns {Periode}
 */
export function periode(cle, o = {}, maintenant = Date.now()) {
  const a = minuit(maintenant) + JOUR;
  if (cle === '4s') return { cle, de: a - 28 * JOUR, a };
  if (cle === '3m') return { cle, de: a - 91 * JOUR, a };
  if (cle === '1a') return { cle, de: a - 365 * JOUR, a };
  if (cle === 'choix' && o.de && o.a) {
    const [y1, m1] = o.de.split('-').map(Number), [y2, m2] = o.a.split('-').map(Number);
    const de = new Date(y1, m1 - 1, 1).getTime(), fin = new Date(y2, m2, 1).getTime();
    return { cle, de: Math.min(de, fin - JOUR), a: Math.max(fin, de + JOUR) };
  }
  const premiere = vivants(o.seances ?? []).reduce((m, s) => Math.min(m, debut(s) || Infinity), Infinity);
  return { cle: 'tout', de: Number.isFinite(premiere) ? minuit(premiere) : a - 365 * JOUR, a };
}

/** La période de même longueur juste avant. @param {Periode} p */
export const avant = (p) => ({ cle: p.cle, de: p.de - (p.a - p.de), a: p.de });

/** Nombre de semaines d'une période (au moins 1). @param {Periode} p */
export const nbSemaines = (p) => Math.max(1, (p.a - p.de) / (7 * JOUR));

/**
 * Courbe du niveau consolidé (rang dans l'échelle commune, −1 sans niveau) sur la période.
 * @param {Discipline} d @param {Element[]} passages @param {Trouver} trouver @param {Periode} p @param {number} [n] points
 * @param {number} [maintenant]
 */
export function courbeNiveau(d, passages, trouver, p, n = 12, maintenant = Date.now()) {
  const fin = Math.min(p.a, maintenant);
  return Array.from({ length: n }, (_, i) => {
    const t = p.de + (fin - p.de) * (i + 1) / n;
    const v = niveauConsolide(d, passages, trouver, t);
    return v ? rang(d, v) : -1;
  });
}

/**
 * Niveau d'une discipline sur la période : actuel, crans gagnés, depuis, vers le suivant, courbe.
 * @param {Discipline} d @param {Element[]} passages @param {Trouver} trouver @param {Periode} p @param {number} [maintenant]
 */
export function niveau(d, passages, trouver, p, maintenant = Date.now()) {
  const v = versSuivant(d, passages, trouver, maintenant);
  const n0 = niveauConsolide(d, passages, trouver, p.de);
  const r1 = v.niveau ? rang(d, v.niveau) : -1, r0 = n0 ? rang(d, n0) : -1;
  return { ...v, crans: r1 >= 0 && r0 >= 0 ? r1 - r0 : r1 >= 0 ? null : 0, debutPeriode: n0, courbe: courbeNiveau(d, passages, trouver, p, 12, maintenant) };
}

/**
 * Chiffres de la période et de la période d'avant : séances et temps par semaine, réussite, charge.
 * Charge = durée (min) × effort, par semaine (les séances sans effort comptent pour la durée × 5).
 * @param {Element[]} seances @param {Element[]} passages @param {Trouver} trouver @param {Periode} p @param {Discipline|null} [d]
 */
export function chiffres(seances, passages, trouver, p, d = null) {
  /** @param {Periode} q */
  const calc = (q) => {
    const ss = vivants(seances).filter(s => lire(s, 'fin', 0) && debut(s) >= q.de && debut(s) < q.a);
    const sem = nbSemaines(q);
    const b = bilanPeriode(seances, passages, trouver, q.de, q.a, d);
    const charge = ss.reduce((t, s) => t + duree(s) / 60000 * (Number(lire(s, 'effort', 0)) || 5), 0);
    return { seancesSem: ss.length / sem, tempsSem: ss.reduce((t, s) => t + duree(s), 0) / sem, reussite: b.reussite, chargeSem: Math.round(charge / sem), seances: ss.length };
  };
  return { maintenant: calc(p), avant: calc(avant(p)) };
}

/**
 * Séances par jour (régularité) : un tableau de jours, du plus ancien au plus récent.
 * @param {Element[]} seances @param {number} semaines @param {number} [maintenant]
 * @returns {Array<{jour: number, acts: string[]}>} lundi d'abord
 */
export function regularite(seances, semaines = 12, maintenant = Date.now()) {
  const l0 = lundi(maintenant) - (semaines - 1) * 7 * JOUR;
  const out = [];
  for (let i = 0; i < semaines * 7; i++) {
    const de = minuit(l0 + i * JOUR + 3 * 3600000), a = de + JOUR;
    out.push({ jour: de, acts: vivants(seances).filter(s => lire(s, 'fin', 0) && debut(s) >= de && debut(s) < a).map(s => String(lire(s, 'activite', 'bloc'))) });
  }
  return out;
}

/**
 * Séances par mois (régularité sur plusieurs années, S5).
 * @param {Element[]} seances @param {Periode} p
 * @returns {Array<{annee: number, mois: number, n: number}>}
 */
export function parMois(seances, p) {
  const out = [];
  const d0 = new Date(p.de); let y = d0.getFullYear(), m = d0.getMonth();
  while (new Date(y, m, 1).getTime() < p.a) {
    const de = new Date(y, m, 1).getTime(), a = new Date(y, m + 1, 1).getTime();
    out.push({ annee: y, mois: m, n: vivants(seances).filter(s => lire(s, 'fin', 0) && debut(s) >= de && debut(s) < a).length });
    m++; if (m > 11) { m = 0; y++; }
  }
  return out;
}

/**
 * « À surveiller » pour le coach (S2) : charge qui monte trop vite, douleur répétée, séances prévues sautées.
 * @param {{seances: Element[], douleurs: Element[], sautees: number}} x @param {number} [maintenant]
 * @returns {Array<{genre: 'charge'|'douleur'|'sautees', grave: boolean, valeur: number, zone?: string}>}
 */
export function alertes(x, maintenant = Date.now()) {
  /** @type {Array<{genre: 'charge'|'douleur'|'sautees', grave: boolean, valeur: number, zone?: string}>} */
  const out = [];
  const charge = (/** @type {number} */ de, /** @type {number} */ a) => vivants(x.seances).filter(s => lire(s, 'fin', 0) && debut(s) >= de && debut(s) < a)
    .reduce((t, s) => t + duree(s) / 60000 * (Number(lire(s, 'effort', 0)) || 5), 0);
  const recente = charge(maintenant - 7 * JOUR, maintenant), habituelle = charge(maintenant - 35 * JOUR, maintenant - 7 * JOUR) / 4;
  if (habituelle > 0 && recente > habituelle * 1.3) out.push({ genre: 'charge', grave: recente > habituelle * 1.5, valeur: Math.round((recente / habituelle - 1) * 100) });
  for (const z of douleursParZone(x.douleurs, maintenant - 10 * JOUR, maintenant)) {
    const fortes = z.points.filter(pt => !pt.passee && pt.i >= 4);
    if (fortes.length >= 2) out.push({ genre: 'douleur', grave: true, valeur: Math.max(...fortes.map(pt => pt.i)), zone: z.cote ? `${z.zone}:${z.cote}` : z.zone });
  }
  if (x.sautees >= 2) out.push({ genre: 'sautees', grave: false, valeur: x.sautees });
  return out;
}

/**
 * Point fort et point à travailler : l'inclinaison la mieux et la moins bien réussie (5 essais au moins).
 * @param {Discipline} d @param {Element[]} passages @param {Trouver} trouver @param {Periode} p
 */
export function forcesFaiblesses(d, passages, trouver, p) {
  const r = Object.entries(parInclinaison(d, passages, trouver, p.de, p.a)).filter(([, v]) => v.total >= 5)
    .map(([k, v]) => ({ incl: k, taux: Math.round(v.ok / v.total * 100) })).sort((x, y) => y.taux - x.taux);
  return r.length >= 2 ? { fort: r[0], faible: r[r.length - 1] } : null;
}

/** Rang lisible pour une courbe : -1 devient le plus bas connu. @param {number[]} c */
export const courbeAffichable = (c) => { const connus = c.filter(x => x >= 0); const min = connus.length ? Math.min(...connus) : 0; return c.map(x => x < 0 ? min : x); };

export { COMMUNE };
