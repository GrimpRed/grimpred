// Progrès (v0.3, Q18 à Q22) : tout se calcule à partir de ce qui est noté.
// Aucune donnée nouvelle, aucun DOM ; chaque fonction reçoit ce qu'il lui faut
// (éléments du carnet, « trouver » pour lire blocs et salles, l'instant).

import { lire, estSupprime } from './modele.js';
import { COMMUNE, rang } from './echelles.js';
import { duree, lundi, coteCommune, niveauConsolide, JOUR, SEMAINES_CONSOLIDE, BLOCS_CONSOLIDE } from './calculs.js';

/** @typedef {import('./modele.js').Element} Element */
/** @typedef {import('./echelles.js').Discipline} Discipline */
/** @typedef {(id: string) => Element|undefined} Trouver */

export const ACTIVITES = /** @type {const} */ (['bloc', 'voie', 'maison', 'course']);
export const SEMAINES_PROGRES = 8;

const vivants = (/** @type {Element[]} */ l) => l.filter(e => !estSupprime(e));
const heure = (/** @type {Element} */ p) => Number(lire(p, 'heure', 0));
const debut = (/** @type {Element} */ s) => Number(lire(s, 'debut', 0));

/**
 * Discipline d'un passage (celle de son bloc, sinon la sienne).
 * @param {Element} p @param {Trouver} trouver
 * @returns {Discipline}
 */
function disciplineDe(p, trouver) {
  const b = trouver(String(lire(p, 'bloc', '')));
  return /** @type {Discipline} */ (b ? lire(b, 'discipline', 'bloc') : lire(p, 'discipline', 'bloc'));
}

/**
 * Niveau consolidé, et ce qu'il manque pour le suivant.
 * Sans niveau : combien de blocs différents réussis pour en avoir un.
 * @param {Discipline} d
 * @param {Element[]} passages
 * @param {Trouver} trouver
 * @param {number} [maintenant]
 */
export function versSuivant(d, passages, trouver, maintenant = Date.now()) {
  const niveau = niveauConsolide(d, passages, trouver, maintenant);
  const depuis = maintenant - SEMAINES_CONSOLIDE * 7 * JOUR;
  const r0 = niveau ? rang(d, niveau) : -1;
  const suivant = niveau ? (COMMUNE[d][r0 + 1] ?? null) : null;
  const seuil = niveau ? r0 + 1 : 0;
  const blocs = new Set();
  for (const p of vivants(passages)) {
    if (lire(p, 'resultat') !== 'ok' || !lire(p, 'bloc', '')) continue;
    const t = heure(p);
    if (t < depuis || t > maintenant) continue;
    const c = coteCommune(p, trouver);
    if (c && c.discipline === d && rang(d, c.eq) >= seuil) blocs.add(String(lire(p, 'bloc', '')));
  }
  return { niveau, suivant, blocs: Math.min(blocs.size, BLOCS_CONSOLIDE), requis: BLOCS_CONSOLIDE, depuis: niveau ? depuisQuand(d, niveau, passages, trouver, maintenant) : null };
}

/**
 * Depuis quand le niveau est atteint (premier jour d'une suite de jours où il
 * l'est au moins), en remontant jour par jour, 6 mois au plus.
 * @param {Discipline} d @param {string} niveau @param {Element[]} passages @param {Trouver} trouver @param {number} maintenant
 */
function depuisQuand(d, niveau, passages, trouver, maintenant) {
  const r = rang(d, niveau);
  let jour = maintenant;
  for (let i = 1; i <= 183; i++) {
    const t = maintenant - i * JOUR;
    const n = niveauConsolide(d, passages, trouver, t);
    if (!n || rang(d, n) < r) return jour;
    jour = t;
  }
  return jour;
}

/**
 * Temps par activité pour les n dernières semaines (la dernière = celle en cours).
 * @param {Element[]} seances
 * @param {number} [n]
 * @param {number} [maintenant]
 * @returns {Array<{lundi: number, nb: number, total: number, par: Record<string, number>}>}
 */
export function semaines(seances, n = SEMAINES_PROGRES, maintenant = Date.now()) {
  const l0 = lundi(maintenant);
  const res = [];
  for (let i = n - 1; i >= 0; i--) {
    const l = lundi(l0 - i * 7 * JOUR + JOUR);   // + 1 jour : robuste aux changements d'heure
    const fin = lundi(l + 8 * JOUR);
    const ss = vivants(seances).filter(s => debut(s) >= l && debut(s) < fin && lire(s, 'fin', 0));
    /** @type {Record<string, number>} */
    const par = Object.fromEntries(ACTIVITES.map(a => [a, 0]));
    for (const s of ss) par[String(lire(s, 'activite', 'bloc'))] = (par[String(lire(s, 'activite', 'bloc'))] ?? 0) + duree(s);
    res.push({ lundi: l, nb: ss.length, total: Object.values(par).reduce((a, b) => a + b, 0), par });
  }
  return res;
}

/**
 * Chiffres des semaines : moyenne, la plus chargée, effort moyen des bilans.
 * @param {Element[]} seances @param {number} [maintenant]
 */
export function statsSemaines(seances, maintenant = Date.now()) {
  const ss = semaines(seances, SEMAINES_PROGRES, maintenant);
  // B5 : la moyenne ne compte que les semaines passées depuis la première séance ;
  // sans aucune, elle n'existe pas encore (« — »).
  const toutesPassees = ss.slice(0, -1);
  const premiere = toutesPassees.findIndex(s => s.nb > 0);
  const passees = premiere < 0 ? [] : toutesPassees.slice(premiere);
  const moy = (/** @type {number[]} */ xs) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  const plus = [...ss].sort((a, b) => b.total - a.total)[0];
  const depuis = ss[0].lundi;
  const efforts = vivants(seances).filter(s => debut(s) >= depuis && Number(lire(s, 'effort', 0)) > 0).map(s => Number(lire(s, 'effort', 0)));
  return {
    moyenneNb: passees.length ? moy(passees.map(s => s.nb)) : null, moyenneTemps: passees.length ? moy(passees.map(s => s.total)) : null,
    cette: ss[ss.length - 1], plusChargee: plus && plus.total > 0 ? plus : null,
    effortMoyen: efforts.length ? moy(efforts) : null
  };
}

/**
 * Douleurs regroupées par zone et côté, sur une période.
 * @param {Element[]} douleurs @param {number} depuis @param {number} [maintenant]
 */
export function douleursParZone(douleurs, depuis, maintenant = Date.now()) {
  /** @type {Map<string, {zone: string, cote: string, points: Array<{t: number, i: number, passee: boolean}>}>} */
  const m = new Map();
  for (const d of vivants(douleurs)) {
    const t = heure(d);
    if (t < depuis || t > maintenant) continue;
    const cle = `${lire(d, 'zone', 'autre')}|${lire(d, 'cote', '')}`;
    if (!m.has(cle)) m.set(cle, { zone: String(lire(d, 'zone', 'autre')), cote: String(lire(d, 'cote', '')), points: [] });
    /** @type {any} */ (m.get(cle)).points.push({ t, i: Number(lire(d, 'intensite', 0)), passee: Boolean(lire(d, 'passee', false)) });
  }
  return [...m.values()].map(z => {
    z.points.sort((a, b) => a.t - b.t);
    const notees = z.points.filter(p => !p.passee);
    const der = z.points[z.points.length - 1];
    return { ...z, fois: notees.length, max: notees.reduce((a, p) => Math.max(a, p.i), 0), derniere: der.t, passee: der.passee || der.i === 0 };
  }).sort((a, b) => b.derniere - a.derniere);
}

/**
 * Bilan d'une période (mois, année) ; d = null : toutes disciplines.
 * @param {Element[]} seances @param {Element[]} passages @param {Trouver} trouver
 * @param {number} de @param {number} a  [de, a[
 * @param {Discipline|null} d
 */
export function bilanPeriode(seances, passages, trouver, de, a, d) {
  const ss = vivants(seances).filter(s => debut(s) >= de && debut(s) < a && lire(s, 'fin', 0) && (!d || lire(s, 'activite') === d));
  const ps = vivants(passages).filter(p => heure(p) >= de && heure(p) < a && (!d || disciplineDe(p, trouver) === d));
  const ok = ps.filter(p => lire(p, 'resultat') === 'ok');
  /** @type {Record<string, {eq: string, discipline: Discipline, passage: Element}>} */
  const meilleurs = {};
  for (const p of ok) {
    const c = coteCommune(p, trouver);
    if (!c) continue;
    const m = meilleurs[c.discipline];
    if (!m || rang(c.discipline, c.eq) > rang(c.discipline, m.eq)) meilleurs[c.discipline] = { ...c, passage: p };
  }
  // une discipline : la sienne ; toutes : le bloc d'abord, sinon la voie
  const meilleur = (d ? meilleurs[d] : meilleurs.bloc ?? meilleurs.voie) ?? null;
  return {
    seances: ss.length, temps: ss.reduce((t, s) => t + duree(s), 0), passages: ps.length, ok: ok.length,
    reussite: ps.length ? Math.round(ok.length / ps.length * 100) : null, meilleur
  };
}

/**
 * Pour chaque cote commune essayée : blocs différents essayés et réussis.
 * Une cote sans bloc compte comme un essai à part.
 * @param {Discipline} d @param {Element[]} passages @param {Trouver} trouver @param {number} de @param {number} a
 * @returns {Array<{eq: string, essayes: number, reussis: number}>} de la plus dure à la plus facile
 */
export function parCote(d, passages, trouver, de, a) {
  /** @type {Map<string, {essayes: Set<string>, reussis: Set<string>}>} */
  const m = new Map();
  for (const p of vivants(passages)) {
    if (heure(p) < de || heure(p) >= a) continue;
    const c = coteCommune(p, trouver);
    if (!c || c.discipline !== d) continue;
    if (!m.has(c.eq)) m.set(c.eq, { essayes: new Set(), reussis: new Set() });
    const cle = String(lire(p, 'bloc', '')) || p.id;
    const x = /** @type {any} */ (m.get(c.eq));
    x.essayes.add(cle);
    if (lire(p, 'resultat') === 'ok') x.reussis.add(cle);
  }
  return [...m.entries()].map(([eq, x]) => ({ eq, essayes: x.essayes.size, reussis: x.reussis.size })).sort((x, y) => rang(d, y.eq) - rang(d, x.eq));
}

/**
 * Réussite par inclinaison (en passages : ✓ sur tous les essais).
 * @param {Discipline} d @param {Element[]} passages @param {Trouver} trouver @param {number} de @param {number} a
 * @returns {Record<string, {ok: number, total: number}>}
 */
export function parInclinaison(d, passages, trouver, de, a) {
  /** @type {Record<string, {ok: number, total: number}>} */
  const r = {};
  for (const p of vivants(passages)) {
    if (heure(p) < de || heure(p) >= a) continue;
    const b = trouver(String(lire(p, 'bloc', '')));
    if (!b || lire(b, 'discipline', 'bloc') !== d) continue;
    const i = String(lire(b, 'inclinaison', ''));
    if (!i) continue;
    r[i] ??= { ok: 0, total: 0 };
    r[i].total++;
    if (lire(p, 'resultat') === 'ok') r[i].ok++;
  }
  return r;
}

/**
 * Causes des échecs notées dans les bilans ; « » = non dite.
 * @param {Discipline} d @param {Element[]} passages @param {Trouver} trouver @param {number} de @param {number} a
 * @returns {Record<string, number>}
 */
export function causes(d, passages, trouver, de, a) {
  /** @type {Record<string, number>} */
  const r = {};
  for (const p of vivants(passages)) {
    if (heure(p) < de || heure(p) >= a || lire(p, 'resultat') !== 'echec' || disciplineDe(p, trouver) !== d) continue;
    const c = String(lire(p, 'cause', ''));
    r[c] = (r[c] ?? 0) + 1;
  }
  return r;
}

/**
 * Début des mois d'une année, et du suivant.
 * @param {number} annee
 */
export function bornesMois(annee) {
  return Array.from({ length: 13 }, (_, m) => new Date(annee, m, 1).getTime());
}

/**
 * Année : séances et niveau consolidé (à la fin de chaque mois passé, ou
 * aujourd'hui pour le mois en cours) ; null pour les mois à venir.
 * @param {number} annee @param {Discipline} d
 * @param {Element[]} seances @param {Element[]} passages @param {Trouver} trouver @param {number} [maintenant]
 */
export function annee(annee, d, seances, passages, trouver, maintenant = Date.now()) {
  const b = bornesMois(annee);
  return Array.from({ length: 12 }, (_, m) => {
    if (b[m] > maintenant) return { mois: m, debut: b[m], seances: 0, niveau: null, avenir: true };
    const fin = Math.min(b[m + 1] - 1, maintenant);
    const ss = vivants(seances).filter(s => debut(s) >= b[m] && debut(s) < b[m + 1] && lire(s, 'fin', 0) && lire(s, 'activite') === d);
    return { mois: m, debut: b[m], seances: ss.length, niveau: niveauConsolide(d, passages, trouver, fin), avenir: false };
  });
}

/**
 * Depuis le début : première séance, totaux.
 * @param {Element[]} seances @param {Element[]} passages @param {Trouver} trouver @param {Discipline} d
 */
export function depuisLeDebut(seances, passages, trouver, d) {
  const ss = vivants(seances).filter(s => lire(s, 'fin', 0));
  const premier = ss.reduce((m, s) => Math.min(m, debut(s)), Infinity);
  const b = bilanPeriode(seances, passages, trouver, 0, Infinity, d);
  return { premier: Number.isFinite(premier) ? premier : null, ...b };
}

/**
 * Q155 (0.6.9) : les records d'une période, calculés (rien à noter) : nouvelle meilleure cote,
 * premier dévers ou toit réussi, niveau consolidé qui monte.
 * @param {Element[]} passages @param {Trouver} trouver @param {number} de @param {number} a
 * @returns {Array<{genre: 'cote'|'devers'|'niveau', discipline: Discipline, valeur: string}>}
 */
export function recordsPeriode(passages, trouver, de, a) {
  /** @type {Array<{genre: 'cote'|'devers'|'niveau', discipline: Discipline, valeur: string}>} */
  const out = [];
  const ok = vivants(passages).filter(p => lire(p, 'resultat') === 'ok');
  for (const d of /** @type {Discipline[]} */ (['bloc', 'voie'])) {
    const meilleur = (/** @type {Element[]} */ l) => l.map(p => coteCommune(p, trouver)).filter(c => c && c.discipline === d).reduce((m, c) => !m || rang(d, /** @type {any} */ (c).eq) > rang(d, m) ? /** @type {any} */ (c).eq : m, /** @type {string|null} */ (null));
    const avant = meilleur(ok.filter(p => heure(p) < de));
    const pendant = meilleur(ok.filter(p => heure(p) >= de && heure(p) < a));
    if (pendant && (!avant || rang(d, pendant) > rang(d, avant))) out.push({ genre: 'cote', discipline: d, valeur: pendant });
    const raide = (/** @type {Element} */ p) => { const b = trouver(String(lire(p, 'bloc', ''))); return b && lire(b, 'discipline', 'bloc') === d && ['devers', 'toit'].includes(String(lire(b, 'inclinaison', ''))); };
    if (!ok.some(p => heure(p) < de && raide(p))) { const p = ok.find(p => heure(p) >= de && heure(p) < a && raide(p)); if (p) out.push({ genre: 'devers', discipline: d, valeur: String(coteCommune(p, trouver)?.eq ?? '') }); }
    const n0 = niveauConsolide(d, passages, trouver, de - 1), n1 = niveauConsolide(d, passages, trouver, Math.min(a, Date.now()) - 1);
    if (n1 && (!n0 || rang(d, n1) > rang(d, n0))) out.push({ genre: 'niveau', discipline: d, valeur: n1 });
  }
  return out;
}

/**
 * Q160 : les 12 derniers mois comparés aux 12 d'avant (séances, temps, passages, réussis).
 * @param {Element[]} seances @param {Element[]} passages @param {Trouver} trouver @param {number} [maintenant]
 */
export function anneeGlissante(seances, passages, trouver, maintenant = Date.now()) {
  const an = 365 * JOUR;
  return { recente: bilanPeriode(seances, passages, trouver, maintenant - an, maintenant, null), avant: bilanPeriode(seances, passages, trouver, maintenant - 2 * an, maintenant - an, null) };
}

/**
 * Q160 : réussite par inclinaison, trimestre par trimestre (4 derniers trimestres, le plus ancien d'abord).
 * @param {Discipline} d @param {Element[]} passages @param {Trouver} trouver @param {number} [maintenant]
 * @returns {Array<{debut: number, par: Record<string, {ok: number, total: number}>}>}
 */
export function inclinaisonTrimestres(d, passages, trouver, maintenant = Date.now()) {
  const m = new Date(maintenant); const t0 = new Date(m.getFullYear(), Math.floor(m.getMonth() / 3) * 3, 1);
  return Array.from({ length: 4 }, (_, i) => {
    const de = new Date(t0.getFullYear(), t0.getMonth() - (3 - i) * 3, 1).getTime();
    const a = new Date(t0.getFullYear(), t0.getMonth() - (3 - i) * 3 + 3, 1).getTime();
    return { debut: de, par: parInclinaison(d, passages, trouver, de, a) };
  });
}
