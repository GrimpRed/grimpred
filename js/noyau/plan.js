// Suivre un plan (v0.4, D7) : programme, séances prévues, séance guidée
// (« À faire », plus tard / reprendre), grand objectif et jalons.
// Aucun DOM ; tout se calcule à partir des éléments.
//
// Éléments (famille « coach », D3) :
// - programme : {nom, debut, actif}
// - prevue    : {programme, jour (minuit local), activite, titre, consigne, etapes: string[], salle}
// - objectif  : {titre, echeance, actif, criteres: Critere[]}
// - jalon     : {objectif, ordre, date, titre, criteres: Critere[], atteint (instant ou 0)}
// La séance réalisée garde : prevue (id), etapesFaites: number[], etapesPlusTard: number[].

import { lire, estSupprime } from './modele.js';
import { rang } from './echelles.js';
import { coteCommune, JOUR, SEMAINES_CONSOLIDE, lundi } from './calculs.js';

/** @typedef {import('./modele.js').Element} Element */
/** @typedef {import('./echelles.js').Discipline} Discipline */
/** @typedef {(id: string) => Element|undefined} Trouver */
/**
 * Un critère d'objectif ou de jalon : n blocs (ou voies) différents réussis à
 * cette cote commune ou plus dure, sur les 4 dernières semaines ; facultatifs :
 * une inclinaison, un taux de réussite minimum à cette cote.
 * @typedef {{discipline: Discipline, cote: string, blocs: number, inclinaison?: string, reussite?: number}} Critere
 */

const vivants = (/** @type {Element[]} */ l) => l.filter(e => !estSupprime(e));

/** Minuit local d'un instant. @param {number} t */
export function minuit(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }

/**
 * Étapes d'une séance prévue (une par ligne, lignes vides ignorées).
 * @param {Element} prevue
 * @returns {string[]}
 */
export function etapesDe(prevue) {
  const e = lire(prevue, 'etapes', /** @type {unknown} */ ([]));
  return (Array.isArray(e) ? e : String(e).split('\n')).map(x => String(x).trim()).filter(Boolean);
}

/**
 * La séance faite pour une séance prévue (la plus récente si plusieurs).
 * @param {Element} prevue @param {Element[]} seances
 */
export function seanceDe(prevue, seances) {
  return vivants(seances).filter(s => lire(s, 'prevue', '') === prevue.id).sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)))[0];
}

/**
 * Statut d'une séance prévue.
 * @param {Element} prevue @param {Element[]} seances @param {number} [maintenant]
 * @returns {'faite'|'en-cours'|'aujourdhui'|'sautee'|'avenir'}
 */
export function statut(prevue, seances, maintenant = Date.now()) {
  const s = seanceDe(prevue, seances);
  if (s) return lire(s, 'fin', 0) ? 'faite' : 'en-cours';
  if (lire(prevue, 'sautee', false)) return 'sautee';   // Q158 : marquée sautée à la main
  const jour = Number(lire(prevue, 'jour', 0));
  const auj = minuit(maintenant);
  if (jour === auj) return 'aujourdhui';
  return jour < auj ? 'sautee' : 'avenir';
}

/**
 * Séances prévues du programme actif (ou de tous), par jour croissant.
 * @param {Element[]} prevues @param {Element[]} programmes
 */
export function prevuesActives(prevues, programmes) {
  const actifs = new Set(vivants(programmes).filter(p => lire(p, 'actif', true)).map(p => p.id));
  return vivants(prevues).filter(p => actifs.has(String(lire(p, 'programme', '')))).sort((a, b) => Number(lire(a, 'jour', 0)) - Number(lire(b, 'jour', 0)));
}

/**
 * La séance prévue du jour (pas encore faite), puis la prochaine à venir.
 * @param {Element[]} prevues  (déjà filtrées sur le programme actif)
 * @param {Element[]} seances @param {number} [maintenant]
 */
export function duJour(prevues, seances, maintenant = Date.now()) {
  const auj = prevues.filter(p => { const s = statut(p, seances, maintenant); return s === 'aujourdhui' || s === 'en-cours'; });
  const ensuite = prevues.find(p => statut(p, seances, maintenant) === 'avenir');
  return { aujourdhui: auj, ensuite };
}

/**
 * Séances prévues regroupées par semaine (lundi), avec le compte des faites.
 * @param {Element[]} prevues @param {Element[]} seances @param {number} [maintenant]
 * @returns {Array<{lundi: number, prevues: Element[], faites: number, sautees: number}>}
 */
export function parSemaine(prevues, seances, maintenant = Date.now()) {
  /** @type {Map<number, Element[]>} */
  const m = new Map();
  for (const p of prevues) {
    const l = lundi(Number(lire(p, 'jour', 0)));
    m.set(l, [...(m.get(l) ?? []), p]);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([l, ps]) => ({
    lundi: l, prevues: ps,
    faites: ps.filter(p => statut(p, seances, maintenant) === 'faite').length,
    sautees: ps.filter(p => statut(p, seances, maintenant) === 'sautee').length
  }));
}

/**
 * Jours d'une séance prévue répétée chaque semaine.
 * @param {number} jour premier jour @param {number} semaines nombre de semaines (≥ 1)
 */
export function repeter(jour, semaines) {
  const d = new Date(jour);
  return Array.from({ length: Math.max(1, semaines) }, (_, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * i).getTime());
}

/**
 * Où en est la séance guidée : étapes faites, plus tard, à faire.
 * @param {Element} seance @param {Element} prevue
 */
export function suiviEtapes(seance, prevue) {
  const etapes = etapesDe(prevue);
  /** @type {number[]} */
  const faites = lire(seance, 'etapesFaites', []);
  /** @type {number[]} */
  const plusTard = lire(seance, 'etapesPlusTard', []).filter((/** @type {number} */ i) => !faites.includes(i));
  const aFaire = etapes.map((_, i) => i).filter(i => !faites.includes(i) && !plusTard.includes(i));
  return { etapes, faites, plusTard, aFaire, enCours: aFaire[0] ?? plusTard[0] ?? null, total: etapes.length };
}

/**
 * Marquer une étape (fait, plus tard, ou remettre à faire) : nouvelles listes.
 * @param {Element} seance @param {number} i @param {'fait'|'plusTard'|'aFaire'} etat
 */
export function marquerEtape(seance, i, etat) {
  /** @type {number[]} */
  let faites = lire(seance, 'etapesFaites', []);
  /** @type {number[]} */
  let plusTard = lire(seance, 'etapesPlusTard', []);
  faites = faites.filter(x => x !== i);
  plusTard = plusTard.filter(x => x !== i);
  if (etat === 'fait') faites = [...faites, i];
  if (etat === 'plusTard') plusTard = [...plusTard, i];
  return { etapesFaites: faites, etapesPlusTard: plusTard };
}

/**
 * Un critère : où on en est sur les 4 dernières semaines.
 * @param {Critere} c @param {Element[]} passages @param {Trouver} trouver @param {number} [maintenant]
 */
export function avancementCritere(c, passages, trouver, maintenant = Date.now()) {
  const depuis = maintenant - SEMAINES_CONSOLIDE * 7 * JOUR;
  const seuil = rang(c.discipline, c.cote);
  const reussis = new Set();
  let essais = 0, ok = 0;
  for (const p of vivants(passages)) {
    const t = Number(lire(p, 'heure', 0));
    if (t < depuis || t > maintenant) continue;
    const cc = coteCommune(p, trouver);
    if (!cc || cc.discipline !== c.discipline || rang(c.discipline, cc.eq) < seuil) continue;
    if (c.inclinaison) {
      const b = trouver(String(lire(p, 'bloc', '')));
      if (!b || lire(b, 'inclinaison', '') !== c.inclinaison) continue;
    }
    essais++;
    if (lire(p, 'resultat') === 'ok') { ok++; reussis.add(String(lire(p, 'bloc', '')) || p.id); }
  }
  const taux = essais ? Math.round(ok / essais * 100) : 0;
  const atteint = reussis.size >= c.blocs && (!c.reussite || taux >= c.reussite);
  return { blocs: reussis.size, requis: c.blocs, taux, essais, atteint };
}

/**
 * Jalons d'un objectif, dans l'ordre, avec leur avancement. Un jalon atteint
 * le reste (champ « atteint » posé une fois) : à enregistrer par l'appelant.
 * @param {Element[]} jalons (de cet objectif) @param {Element[]} passages @param {Trouver} trouver @param {number} [maintenant]
 */
export function etatJalons(jalons, passages, trouver, maintenant = Date.now()) {
  const liste = vivants(jalons).sort((a, b) => Number(lire(a, 'ordre', 0)) - Number(lire(b, 'ordre', 0)) || Number(lire(a, 'date', 0)) - Number(lire(b, 'date', 0)));
  let enCoursVu = false;
  return liste.map(j => {
    /** @type {Critere[]} */
    const cs = lire(j, 'criteres', []);
    const av = cs.map(c => avancementCritere(c, passages, trouver, maintenant));
    const dejaAtteint = Number(lire(j, 'atteint', 0)) > 0;
    const atteintMaintenant = cs.length > 0 && av.every(a => a.atteint);
    const atteint = dejaAtteint || atteintMaintenant;
    const enCours = !atteint && !enCoursVu;
    if (enCours) enCoursVu = true;
    return { jalon: j, criteres: cs, avancement: av, atteint, nouveau: atteintMaintenant && !dejaAtteint, enCours };
  });
}

/** Jours restants jusqu'à une date (0 si passée). @param {number} date @param {number} [maintenant] */
export function joursRestants(date, maintenant = Date.now()) {
  return Math.max(0, Math.round((minuit(date) - minuit(maintenant)) / JOUR));
}

/**
 * Q158 (0.6.10) : durée habituelle d'une activité, la médiane des 10 dernières séances finies
 * (au moins 3), en millisecondes ; sinon null.
 * @param {Element[]} seances @param {string} activite
 */
export function dureeHabituelle(seances, activite) {
  const ds = seances.filter(s => !lire(s, 'supprime', false) && lire(s, 'activite') === activite && lire(s, 'fin', 0))
    .sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0))).slice(0, 10)
    .map(s => Number(lire(s, 'fin', 0)) - Number(lire(s, 'debut', 0)) - (/** @type {Array<{debut: number, fin?: number}>} */ (lire(s, 'pauses', []))).reduce((n, p) => n + ((p.fin ?? p.debut) - p.debut), 0))
    .filter(d => d > 0).sort((a, b) => a - b);
  return ds.length >= 3 ? ds[Math.floor(ds.length / 2)] : null;
}
