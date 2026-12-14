// Changer le code (R14) et activer ou retirer Face ID (R18) depuis Réglages.
// Le code actuel est toujours redemandé : il sert à rouvrir l'enveloppe de la clé.

import { h, afficher, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import * as passkey from '../adaptateurs/passkey.js';
import { pave } from './pave.js';

const K = T.code;

/**
 * Un écran avec le pavé.
 * @param {HTMLElement} racine @param {() => void} retour
 * @param {{titre: string, aide?: string, erreur?: string, fini: (c: string) => void}} o
 */
function ecranPave(racine, retour, o) {
  const p = pave(o);
  // V8 (0.6.5) : le code se choisit sur fond nuit, comme l'ouverture et le verrou
  afficher(racine, h('section.ecran.nuit',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', o.titre)),
    h('div.contenu', { style: 'align-items:center;padding-top:24px' }, p.el)));
  p.el.focus();
}

const attente = (/** @type {HTMLElement} */ racine) => afficher(racine, h('section.ecran.nuit', h('div.verrou', h('p.aide', { role: 'status' }, T.attente))));

/**
 * Changer le code : code actuel, nouveau code, confirmation.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function changerCode(racine, retour) {
  /** @param {string} [erreur] */
  const actuel = (erreur) => ecranPave(racine, retour, { titre: K.actuel, erreur, fini: a => nouveau(a) });
  /** @param {string} a @param {string} [premier] @param {string} [erreur] */
  const nouveau = (a, premier, erreur) => ecranPave(racine, retour, {
    titre: premier ? K.confirmer : K.nouveau, aide: premier ? undefined : K.aide, erreur,
    fini: async c => {
      if (!premier) return nouveau(a, c);
      if (c !== premier) return nouveau(a, undefined, K.differents);
      attente(racine);
      if (await coffre.changerCode(a, c)) { message(K.change); retour(); } else actuel(K.faux);
    }
  });
  actuel();
}

/**
 * Activer Face ID sur un téléphone ouvert par code.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function activerFaceId(racine, retour) {
  /** @param {string} [erreur] */
  const etape = (erreur) => ecranPave(racine, retour, { titre: K.actuel, aide: K.pourFaceId, erreur, fini: async c => {
    attente(racine);
    /** @type {Awaited<ReturnType<typeof passkey.creer>>} */
    let prf = null;
    try { prf = await passkey.creer(''); } catch { prf = null; }
    if (!prf) { message(K.faceIdImpossible); retour(); return; }
    if (await coffre.ajouterFaceId(c, prf)) { message(K.faceIdActive); retour(); } else etape(K.faux);
  } });
  etape();
}
