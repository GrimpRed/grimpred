// Calculs sur le journal, sans DOM : durée et résumé d'une séance, semaine,
// niveau consolidé. Règle par défaut du niveau consolidé (8/12/2026, réglable
// par le coach plus tard) : la plus haute cote réussie sur au moins 3 blocs
// différents en 4 semaines, cotes plus dures comprises.

import { lire, estSupprime } from './modele.js';
import { rang, equivalence, COMMUNE } from './echelles.js';

/** @typedef {import('./modele.js').Element} Element */
/** @typedef {import('./echelles.js').Discipline} Discipline */

export const JOUR = 86_400_000;
export const SEMAINES_CONSOLIDE = 4;
export const BLOCS_CONSOLIDE = 3;
export const ARRET_AUTO_MS = 3 * 3_600_000;

/**
 * Durée effective d'une séance (sans les pauses), en ms.
 * @param {Element} seance
 * @param {number} [maintenant]
 */
export function duree(seance, maintenant = Date.now()) {
  const debut = Number(lire(seance, 'debut', 0));
  const fin = Number(lire(seance, 'fin', 0)) || maintenant;
  /** @type {Array<{debut: number, fin?: number}>} */
  const pauses = lire(seance, 'pauses', []);
  const enPause = pauses.reduce((t, p) => t + ((p.fin ?? maintenant) - p.debut), 0);
  return Math.max(0, fin - debut - enPause);
}

/** @param {number} ms ex. 1:12 */
export function hm(ms) {
  const m = Math.floor(ms / 60_000);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

/** @param {number} ms ex. 0:42 (minutes:secondes) ou 1:05:12 */
export function chrono(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
}

/**
 * Cote commune d'un passage (via l'échelle de sa salle).
 * @param {Element} passage
 * @param {(id: string) => Element|undefined} trouver
 * @returns {{discipline: Discipline, eq: string}|null}
 */
export function coteCommune(passage, trouver) {
  const bloc = trouver(String(lire(passage, 'bloc', '')));
  const idSalle = String(bloc ? lire(bloc, 'salle', '') : lire(passage, 'salle', ''));
  const salle = trouver(idSalle);
  /** @type {Discipline} */
  const d = /** @type {Discipline} */ (bloc ? lire(bloc, 'discipline', 'bloc') : lire(passage, 'discipline', 'bloc'));
  const niveau = String(bloc ? lire(bloc, 'niveau', '') : lire(passage, 'cote', ''));
  if (!salle) return null;
  const eq = equivalence(lire(salle, 'echelles', /** @type {Record<string, any>} */ ({}))[d] ?? [], niveau);
  return eq ? { discipline: d, eq } : null;
}

/**
 * Résumé d'une séance.
 * @param {Element} seance
 * @param {Element[]} passages  passages de cette séance
 * @param {(id: string) => Element|undefined} trouver
 */
export function resume(seance, passages, trouver) {
  const ps = passages.filter(p => !estSupprime(p));
  const ok = ps.filter(p => lire(p, 'resultat') === 'ok');
  let meilleure = /** @type {{eq: string, discipline: Discipline}|null} */ (null);
  for (const p of ok) {
    const c = coteCommune(p, trouver);
    if (c && (!meilleure || rang(c.discipline, c.eq) > rang(meilleure.discipline, meilleure.eq))) meilleure = c;
  }
  return {
    duree: duree(seance),
    passages: ps.length,
    ok: ok.length,
    sec: ps.filter(p => lire(p, 'resultat') === 'sec').length,
    echec: ps.filter(p => lire(p, 'resultat') === 'echec').length,
    meilleure
  };
}

/**
 * Lundi 0 h (heure locale) de la semaine d'un instant.
 * @param {number} t
 */
export function lundi(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/**
 * Niveau consolidé pour une discipline à une date.
 * @param {Discipline} d
 * @param {Element[]} passages  tous les passages du carnet
 * @param {(id: string) => Element|undefined} trouver
 * @param {number} [maintenant]
 * @returns {string|null} cote commune, ou null si pas assez de passages
 */
export function niveauConsolide(d, passages, trouver, maintenant = Date.now()) {
  const depuis = maintenant - SEMAINES_CONSOLIDE * 7 * JOUR;
  /** @type {Map<string, number>} bloc → meilleur rang réussi */
  const parBloc = new Map();
  for (const p of passages) {
    if (estSupprime(p) || lire(p, 'resultat') !== 'ok') continue;
    const t = Number(lire(p, 'heure', 0));
    if (t < depuis || t > maintenant) continue;
    const idBloc = String(lire(p, 'bloc', ''));
    if (!idBloc) continue; // une cote sans bloc ne prouve pas « 3 blocs différents »
    const c = coteCommune(p, trouver);
    if (!c || c.discipline !== d) continue;
    const r = rang(d, c.eq);
    parBloc.set(idBloc, Math.max(parBloc.get(idBloc) ?? -1, r));
  }
  const rangs = [...parBloc.values()].sort((a, b) => b - a);
  if (rangs.length < BLOCS_CONSOLIDE) return null;
  return COMMUNE[d][rangs[BLOCS_CONSOLIDE - 1]] ?? null;
}

/**
 * Séance à arrêter d'office : plus de 3 h sans passage (décision du 8/12/2026).
 * Renvoie l'heure de fin à proposer (dernier passage, sinon le début), ou null.
 * @param {Element} seance
 * @param {Element[]} passages
 * @param {number} [maintenant]
 */
export function finAutomatique(seance, passages, maintenant = Date.now()) {
  if (lire(seance, 'fin', 0)) return null;
  const debut = Number(lire(seance, 'debut', 0));
  const dernier = passages.filter(p => !estSupprime(p)).reduce((m, p) => Math.max(m, Number(lire(p, 'heure', 0))), debut);
  return maintenant - dernier > ARRET_AUTO_MS ? dernier : null;
}

/**
 * Q154 (0.6.8) : comment un bloc a été réussi la première fois, calculé à partir des passages
 * (« à vue » se coche ; flash = ✓ au premier essai ; sinon après n essais).
 * @param {import('./modele.js').Element[]} passages les passages d'un bloc, d'un carnet
 * @returns {{style: 'a-vue'|'flash'|'travail', essais: number, heure: number}|null}
 */
export function premiereReussite(passages) {
  const ps = [...passages].filter(p => !lireChamp(p, 'supprime')).sort((a, b) => Number(lireChamp(a, 'heure')) - Number(lireChamp(b, 'heure')));
  const i = ps.findIndex(p => lireChamp(p, 'resultat') === 'ok');
  if (i < 0) return null;
  const p = ps[i];
  const style = i === 0 ? (lireChamp(p, 'aVue') ? 'a-vue' : 'flash') : 'travail';
  return { style, essais: i + 1, heure: Number(lireChamp(p, 'heure')) || 0 };
}
/** @param {import('./modele.js').Element} e @param {string} c */
function lireChamp(e, c) { return /** @type {any} */ (e.champs)[c]?.v; }
