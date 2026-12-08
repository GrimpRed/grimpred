// La session : qui écrit (carnet et auteur), et les raccourcis pour créer ou
// modifier un élément puis l'enregistrer chiffré.

import { lireMeta } from './stockage/base.js';
import * as coffre from './stockage/coffre.js';
import { creer, modifier } from './noyau/modele.js';

/** @typedef {import('./noyau/modele.js').Element} Element */
/** @typedef {import('./noyau/modele.js').TypeElement} TypeElement */

/** @type {string} */
let carnet = '';

export async function chargerSession() {
  carnet = (await lireMeta('carnet')) ?? '';
}

/** @param {string} c */
export function fixerCarnet(c) { carnet = c; }

export function monCarnet() { return carnet; }

/**
 * @param {TypeElement} type
 * @param {Record<string, unknown>} valeurs
 */
export async function ajouter(type, valeurs) {
  const el = creer(type, valeurs, { carnet, auteur: carnet });
  await coffre.enregistrer(el);
  return el;
}

/**
 * @param {Element} el
 * @param {Record<string, unknown>} valeurs
 */
export async function changer(el, valeurs) {
  const nouveau = modifier(el, valeurs, { auteur: carnet });
  await coffre.enregistrer(nouveau);
  return nouveau;
}

/** La séance en cours de ce carnet (au plus une), ou undefined. */
export function seanceEnCours() {
  return coffre.liste('seance').find(s => s.carnet === carnet && !s.champs.fin?.v);
}
