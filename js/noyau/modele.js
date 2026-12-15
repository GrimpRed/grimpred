// Modèle de données (D3) : chaque élément porte son identifiant, son carnet,
// son auteur, et pour chaque champ la date de sa dernière modification.
// La suppression est une marque, jamais un effacement (pour la fusion).

import { nouvelId } from './ids.js';

/** Version du format, écrite dans chaque sauvegarde et chaque échange. */
export const FORMAT = 1;

/**
 * @typedef {'profil'|'salle'|'secteur'|'bloc'|'seance'|'passage'|'douleur'|'projet'|'programme'|'prevue'|'objectif'|'jalon'|'cycle'|'modele'|'exercice'|'fiche'|'identite'|'lien'|'grimpeur'|'mesure'} TypeElement
 */

/**
 * @typedef {Object} Champ
 * @property {unknown} v  valeur
 * @property {number} t   date de modification (ms)
 * @property {string} a   auteur de la modification
 */

/**
 * @typedef {Object} Element
 * @property {string} id
 * @property {TypeElement} type
 * @property {string} carnet   identifiant du carnet propriétaire
 * @property {string} auteur   qui l'a créé
 * @property {Record<string, Champ>} champs
 */

/** Famille de chaque type : journal, coach ou commun (D3). */
export const FAMILLE = /** @type {const} */ ({
  profil: 'journal', seance: 'journal', passage: 'journal', douleur: 'journal', projet: 'journal',
  programme: 'coach', prevue: 'coach', objectif: 'coach', jalon: 'coach', cycle: 'coach', modele: 'coach', exercice: 'journal', mesure: 'journal',
  salle: 'commun', secteur: 'commun', bloc: 'commun',
  identite: 'local', lien: 'local', grimpeur: 'local'   // ne quittent jamais le téléphone (v0.6)
});

/** Champs qui sont des données de santé (D3) : jamais partagés sans accord. */
export const CHAMPS_SANTE = new Set(['douleur', 'zone', 'cote', 'intensite', 'appris', 'mesures', 'note', 'valeurs']);

/**
 * Crée un élément.
 * @param {TypeElement} type
 * @param {Record<string, unknown>} valeurs
 * @param {{carnet: string, auteur: string, maintenant?: number, id?: string}} ctx
 * @returns {Element}
 */
export function creer(type, valeurs, ctx) {
  const t = ctx.maintenant ?? Date.now();
  /** @type {Record<string, Champ>} */
  const champs = {};
  for (const [k, v] of Object.entries(valeurs)) champs[k] = { v, t, a: ctx.auteur };
  return { id: ctx.id ?? nouvelId(t), type, carnet: ctx.carnet, auteur: ctx.auteur, champs };
}

/**
 * Change des champs ; renvoie un nouvel élément (l'ancien n'est pas touché).
 * @param {Element} el
 * @param {Record<string, unknown>} valeurs
 * @param {{auteur: string, maintenant?: number}} ctx
 * @returns {Element}
 */
export function modifier(el, valeurs, ctx) {
  const t = ctx.maintenant ?? Date.now();
  const champs = { ...el.champs };
  for (const [k, v] of Object.entries(valeurs)) champs[k] = { v, t, a: ctx.auteur };
  return { ...el, champs };
}

/**
 * Marque un élément comme supprimé.
 * @param {Element} el
 * @param {{auteur: string, maintenant?: number}} ctx
 */
export function supprimer(el, ctx) {
  return modifier(el, { supprime: true }, ctx);
}

/**
 * Valeur d'un champ.
 * @template T
 * @param {Element} el
 * @param {string} nom
 * @param {T} [defaut]
 * @returns {T}
 */
export function lire(el, nom, defaut) {
  const c = el.champs[nom];
  return /** @type {T} */ (c === undefined ? defaut : c.v);
}

/** @param {Element} el */
export function estSupprime(el) {
  return lire(el, 'supprime', /** @type {boolean} */ (false)) === true;
}
