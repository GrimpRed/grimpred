// Construire un plan (v0.5, D7) : l'assistant « Construire un bloc ».
// Un bloc d'entraînement (élément « cycle ») = des semaines, chacune dans une
// phase, des jours d'activité, un fil rouge (une catégorie de la bibliothèque
// travaillée tout le bloc) et des feux verts (critères pour passer au suivant).
// Ce module propose ; rien n'est écrit tant que le grimpeur ne valide pas.

import { lire, estSupprime } from './modele.js';
import { lundi, JOUR } from './calculs.js';
import { COMMUNE } from './echelles.js';
import { FICHES, ROUTINES, CONSEILS } from '../donnees/bibliotheque.js';

/** @typedef {import('./modele.js').Element} Element */
/** @typedef {import('./plan.js').Critere} Critere */
/** @typedef {'bloc'|'voie'|'maison'|'course'} Activite */
/** @typedef {'respiration'|'base'|'construction'|'realisation'|'decharge'} Phase */

/** Phases, de la plus légère à la plus intense (couleurs sable, D11). */
export const PHASES = /** @type {const} */ (['decharge', 'respiration', 'base', 'construction', 'realisation']);

/**
 * @typedef {Object} Plan
 * @property {string} titre
 * @property {number} debut        lundi de la première semaine (minuit local)
 * @property {number} semaines
 * @property {Record<string, Activite|''>} jours   '0' = lundi … '6' = dimanche
 * @property {Phase[]} phases      une par semaine
 * @property {string} filRouge     catégorie de la bibliothèque, ou ''
 * @property {Critere[]} feux
 * @property {string} [remplace]  bloc remplacé (Q29) : ses séances à venir sont retirées
 */

/**
 * Phases par défaut : base au début, construction, réalisation, décharge à la fin.
 * @param {number} n nombre de semaines
 * @returns {Phase[]}
 */
export function phasesParDefaut(n) {
  if (n <= 1) return ['construction'];
  if (n === 2) return ['construction', 'decharge'];
  if (n === 3) return ['base', 'construction', 'decharge'];
  const base = Math.max(1, Math.round(n * 0.25));
  const constr = n - base - 2;
  return [...Array(base).fill('base'), ...Array(constr).fill('construction'), 'realisation', 'decharge'];
}

/**
 * Jours habituels : pour chaque jour de la semaine, l'activité la plus fréquente
 * des 8 dernières semaines (au moins 2 fois). Sans historique : lundi bloc,
 * mercredi voie, vendredi bloc.
 * @param {Element[]} seances @param {number} [maintenant]
 * @returns {Record<string, Activite|''>}
 */
export function joursHabituels(seances, maintenant = Date.now()) {
  const depuis = maintenant - 56 * JOUR;
  /** @type {Record<string, Record<string, number>>} */
  const compte = {};
  for (const s of seances) {
    if (estSupprime(s) || !lire(s, 'fin', 0)) continue;
    const t = Number(lire(s, 'debut', 0));
    if (t < depuis || t > maintenant) continue;
    const j = String((new Date(t).getDay() + 6) % 7);
    compte[j] ??= {};
    const a = String(lire(s, 'activite', 'bloc'));
    compte[j][a] = (compte[j][a] ?? 0) + 1;
  }
  /** @type {Record<string, Activite|''>} */
  const jours = {};
  for (let j = 0; j < 7; j++) {
    const c = Object.entries(compte[String(j)] ?? {}).sort((a, b) => b[1] - a[1])[0];
    jours[String(j)] = c && c[1] >= 2 ? /** @type {Activite} */ (c[0]) : '';
  }
  if (Object.values(jours).every(v => !v)) return { 0: 'bloc', 1: '', 2: 'voie', 3: '', 4: 'bloc', 5: '', 6: '' };
  return jours;
}

/** Catégories de la bibliothèque (ordre d'apparition). */
export const CATEGORIES = [...new Set(FICHES.map(f => f.categorie))];

/**
 * Fil rouge proposé : la catégorie qui répond au point faible le plus net
 * (inclinaison la moins réussie, sinon cause d'échec la plus fréquente).
 * @param {Record<string, {ok: number, total: number}>} parIncl  (noyau/progres.js)
 * @param {Record<string, number>} causes                          (noyau/progres.js)
 * @returns {{categorie: string, raison: string}|null}
 */
export function filRougePropose(parIncl, causes) {
  const faible = Object.entries(parIncl).filter(([, x]) => x.total >= 4).sort((a, b) => a[1].ok / a[1].total - b[1].ok / b[1].total)[0];
  const INCL = { devers: 'Dévers', toit: 'Dévers', dalle: 'Pieds', vertical: 'Pieds' };
  if (faible && faible[1].ok / faible[1].total < 0.5) return { categorie: INCL[/** @type {keyof typeof INCL} */ (faible[0])] ?? 'Méthode', raison: faible[0] };
  const cause = Object.entries(causes).filter(([k]) => k).sort((a, b) => b[1] - a[1])[0];
  const CAUSE = { technique: 'Méthode', bras: 'Prises et positions', tete: 'Apprendre' };
  if (cause && cause[1] >= 3) return { categorie: CAUSE[/** @type {keyof typeof CAUSE} */ (cause[0])] ?? 'Méthode', raison: cause[0] };
  return null;
}

/**
 * Fiches du fil rouge accessibles à cette semaine d'entraînement (champ
 * « semaine » des fiches : à partir de quand l'exercice est raisonnable).
 * @param {string} categorie @param {number} semainesDePratique
 */
export function fichesDuFilRouge(categorie, semainesDePratique) {
  const toutes = FICHES.filter(f => f.categorie === categorie);
  const ok = toutes.filter(f => f.semaine <= Math.max(1, semainesDePratique));
  return ok.length ? ok : toutes.slice(0, 1);
}

/** Lignes d'étape d'une routine (« Étape : quoi »). @param {string} nom */
function routine(nom) {
  const r = ROUTINES[nom];
  return r ? r.etapes.map(e => `${e.etape} : ${e.quoi}`) : [];
}

const COEUR = {
  bloc: {
    respiration: 'Blocs faciles, au plaisir : 8 à 10 blocs bien en dessous de ton niveau.',
    base: 'Volume : 10 à 12 blocs un niveau sous ton maximum, pieds précis.',
    construction: 'Blocs de ton niveau et un au-dessus : 3 essais au plus par bloc, 2 à 3 min de repos.',
    realisation: 'Projets au niveau visé : 4 à 6 essais de qualité, 3 à 4 min de repos.',
    decharge: 'Moitié du volume habituel, blocs faciles, rien de maximal.'
  },
  voie: {
    respiration: '3 à 4 voies faciles, en continu, au plaisir.',
    base: '5 à 6 voies un niveau sous ton maximum, sans t\'arrêter.',
    construction: 'Voies de ton niveau : 2 ou 3 essais, repos complet entre chaque.',
    realisation: 'Voie au niveau visé : 2 à 3 essais travaillés, repos 10 min.',
    decharge: '3 voies faciles, rien de long.'
  },
  maison: {
    respiration: 'Mobilité et gainage léger, 20 min.',
    base: 'Gainage et haut du corps : séries modérées.',
    construction: 'Gainage et haut du corps : séries plus dures, technique propre.',
    realisation: 'Entretien court : gainage, 15 min.',
    decharge: 'Mobilité seulement.'
  },
  course: {
    respiration: 'Footing facile.', base: 'Footing en endurance, aisance respiratoire.', construction: 'Footing avec quelques accélérations.', realisation: 'Footing court et facile.', decharge: 'Marche ou footing très facile.'
  }
};
const ROUTINES_ACT = {
  bloc: { avant: 'Échauffement bloc', apres: 'Retour au calme salle' },
  voie: { avant: 'Échauffement voie', apres: 'Retour au calme salle' },
  maison: { avant: 'Échauffement maison', apres: 'Mobilité' },
  course: { avant: 'Course · avant', apres: 'Course · après' }
};

/**
 * Contenu d'une séance proposée.
 * @param {Activite} activite @param {Phase} phase @param {string} filRouge @param {number} n  rang de la séance dans le bloc (pour faire tourner les fiches)
 * @param {number} semainesDePratique
 * @returns {{titre: string, consigne: string, etapes: string[], planB: string}}
 */
export function contenuSeance(activite, phase, filRouge, n, semainesDePratique) {
  const r = ROUTINES_ACT[activite];
  const etapes = [...routine(r.avant).map(x => `Échauffement · ${x}`), COEUR[activite][phase]];
  if (filRouge && (activite === 'bloc' || activite === 'voie') && phase !== 'decharge') {
    const fs = fichesDuFilRouge(filRouge, semainesDePratique);
    const f = fs[n % fs.length];
    etapes.push(`Fil rouge : « ${f.nom} »${f.dose ? ' · ' + f.dose : ''}`);
  }
  etapes.push(...routine(r.apres).map(x => `Retour au calme · ${x}`));
  // Q159 : plan B sans partenaire pour une séance de voie (la variante en bloc de la même phase)
  const planB = activite === 'voie' ? `En bloc : ${COEUR.bloc[phase]}` : '';
  return { titre: `${NOMS_PHASE[phase]} · ${NOMS_ACT[activite]}`, consigne: phase === 'decharge' ? 'Semaine légère : on récupère.' : '', etapes, planB };
}
export const NOMS_PHASE = { respiration: 'Respiration', base: 'Base', construction: 'Construction', realisation: 'Réalisation', decharge: 'Décharge' };
const NOMS_ACT = { bloc: 'Bloc', voie: 'Voie', maison: 'Prépa', course: 'Course' };

/**
 * Les séances proposées pour un plan.
 * @param {Plan} plan @param {number} semainesDePratique  (au début du bloc)
 * @returns {Array<{jour: number, semaine: number, activite: Activite, phase: Phase, titre: string, consigne: string, etapes: string[], planB: string}>}
 */
export function proposer(plan, semainesDePratique) {
  const out = [];
  let n = 0;
  const d0 = new Date(plan.debut);
  for (let w = 0; w < plan.semaines; w++) {
    const phase = plan.phases[w] ?? 'construction';
    for (let j = 0; j < 7; j++) {
      const act = plan.jours[String(j)];
      if (!act) continue;
      const jour = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + w * 7 + j).getTime();
      out.push({ jour, semaine: w, activite: act, phase, ...contenuSeance(act, phase, plan.filRouge, n++, semainesDePratique + w) });
    }
  }
  return out;
}

/**
 * Semaines de pratique avant une date (depuis la première séance notée).
 * @param {Element[]} seances @param {number} quand
 */
export function semainesDePratique(seances, quand) {
  const premiere = seances.filter(s => !estSupprime(s) && lire(s, 'fin', 0)).reduce((m, s) => Math.min(m, Number(lire(s, 'debut', 0))), Infinity);
  return Number.isFinite(premiere) ? Math.max(1, Math.floor((quand - premiere) / (7 * JOUR)) + 1) : 1;
}

/** Lundi qui suit (ou aujourd'hui si on est lundi). @param {number} [maintenant] */
export function prochainLundi(maintenant = Date.now()) {
  const l = lundi(maintenant);
  const auj = new Date(maintenant); auj.setHours(0, 0, 0, 0);
  if (l === auj.getTime()) return l;
  const d = new Date(l); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7).getTime();
}

/**
 * Où en est un bloc : semaine en cours, phase, séances faites.
 * @param {Element} cycle @param {Element[]} prevues  (de ce cycle) @param {(p: Element) => string} statut
 * @param {number} [maintenant]
 */
export function etatCycle(cycle, prevues, statut, maintenant = Date.now()) {
  const debut = Number(lire(cycle, 'debut', 0));
  const n = Number(lire(cycle, 'semaines', 0));
  /** @type {Phase[]} */
  const phases = lire(cycle, 'phases', []);
  const w = Math.floor((lundi(maintenant) - lundi(debut) + JOUR) / (7 * JOUR));
  const vivantes = prevues.filter(p => !estSupprime(p));
  const faites = vivantes.filter(p => statut(p) === 'faite').length;
  return {
    semaine: Math.max(0, Math.min(n - 1, w)), avant: w < 0, fini: w >= n, semaines: n,
    phase: phases[Math.max(0, Math.min(n - 1, w))] ?? null, phases,
    faites, total: vivantes.length
  };
}

/** Une fiche par nom. @param {string} nom */
export const fiche = (nom) => FICHES.find(f => f.nom === nom);

/** Fiches citées dans un texte d'étape (« Nom » ou nom exact). @param {string} texte */
export function fichesCitees(texte) {
  const cites = [...texte.matchAll(/«\s*([^»]+?)\s*»/g)].map(m => m[1]);
  const exact = FICHES.find(f => f.nom.toLowerCase() === texte.trim().toLowerCase());
  return [...new Set([...cites.filter(n => fiche(n)), ...(exact ? [exact.nom] : [])])];
}

export { CONSEILS };

/**
 * Q159 (0.6.10) : alertes sur un plan — des conseils, jamais bloquants.
 * @param {Plan} plan @param {Element[]} seances  séances faites (pour la charge habituelle)
 * @param {number} [maintenant]
 * @returns {string[]}
 */
export function alertesPlan(plan, seances, maintenant = Date.now()) {
  const out = [];
  const grimpe = (/** @type {string|undefined} */ a) => a === 'bloc' || a === 'voie';
  const jours = Array.from({ length: 7 }, (_, j) => plan.jours[String(j)]);
  const intenses = plan.phases.some(p => p === 'construction' || p === 'realisation');
  for (let j = 0; j < 7; j++) if (intenses && grimpe(jours[j]) && grimpe(jours[(j + 1) % 7])) {
    out.push(`Deux séances de grimpe collées (${NOMS_JOURS[j]} et ${NOMS_JOURS[(j + 1) % 7]}) : en construction ou en réalisation, laisse un jour entre deux séances dures.`);
    break;
  }
  if (plan.semaines >= 6 && !plan.phases.includes('decharge')) out.push(`Pas de semaine de décharge sur ${plan.semaines} semaines : une semaine légère aide à encaisser le travail.`);
  const parSemaine = jours.filter(Boolean).length;
  const depuis = maintenant - 28 * JOUR;
  const faites = seances.filter(s => !estSupprime(s) && lire(s, 'fin', 0) && Number(lire(s, 'debut', 0)) >= depuis).length / 4;
  if (faites >= 1 && parSemaine > faites * 1.5 && parSemaine - faites >= 2) out.push(`La charge monte vite : ${parSemaine} séances par semaine contre ${String(Math.round(faites * 10) / 10).replace('.', ',')} ces 4 dernières semaines.`);
  if (jours.filter(grimpe).length >= 5) out.push('Cinq jours de grimpe ou plus par semaine : garde au moins deux jours sans grimpe.');
  return out;
}
const NOMS_JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/**
 * Q159 : feux verts d'un modèle relatif au niveau du grimpeur (« son niveau + n crans »).
 * @param {Array<{discipline: 'bloc'|'voie', crans: number, blocs: number, inclinaison?: string}>} relatifs
 * @param {(d: 'bloc'|'voie') => string|null} niveauDe
 */
export function feuxRelatifs(relatifs, niveauDe) {
  return relatifs.map(r => {
    const echelle = COMMUNE[r.discipline];
    const n = niveauDe(r.discipline);
    const i = n ? echelle.indexOf(n) : Math.floor(echelle.length / 3);
    return { discipline: r.discipline, cote: echelle[Math.max(0, Math.min(echelle.length - 1, i + r.crans))], blocs: r.blocs, ...(r.inclinaison ? { inclinaison: r.inclinaison } : {}) };
  });
}
