// Le coffre : crée, ouvre et ferme la clé principale, puis lit et écrit les
// éléments chiffrés. La clé principale ne vit qu'en mémoire, le temps de la
// session ; sur le disque, il n'y a que ses enveloppes.

import * as C from './crypto.js';
import * as B from './base.js';
import { fusionnerElement } from '../noyau/fusion.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {'faceid'|'code'|'sans'} ModeOuverture */

/**
 * @typedef {Object} Enveloppes
 * @property {{sel: Uint8Array<ArrayBuffer>, iterations: number, iv: Uint8Array<ArrayBuffer>, ct: Uint8Array<ArrayBuffer>}} [code]
 * @property {{credId: Uint8Array<ArrayBuffer>, selPrf: Uint8Array<ArrayBuffer>, sel: Uint8Array<ArrayBuffer>, iv: Uint8Array<ArrayBuffer>, ct: Uint8Array<ArrayBuffer>}} [prf]
 * @property {{cle: CryptoKey, iv: Uint8Array<ArrayBuffer>, ct: Uint8Array<ArrayBuffer>}} [sans]
 */

/**
 * @typedef {Object} MetaCoffre
 * @property {number} format
 * @property {ModeOuverture} mode
 * @property {Enveloppes} enveloppes
 */

/** @type {CryptoKey|null} */
let cle = null;
/** @type {Map<string, Element>} */
const elements = new Map();

export function estOuvert() { return cle !== null; }

/** @returns {Promise<MetaCoffre|undefined>} */
export async function meta() { return B.lireMeta('coffre'); }

/** @returns {Promise<'neuf'|'ferme'>} */
export async function etat() { return (await meta()) ? 'ferme' : 'neuf'; }

/**
 * Crée le coffre au premier lancement.
 * @param {{mode: ModeOuverture, code?: string, prf?: {credId: Uint8Array<ArrayBuffer>, selPrf: Uint8Array<ArrayBuffer>, sortie: ArrayBuffer}, iterations?: number}} o
 */
export async function creer(o) {
  const brute = C.nouvelleClePrincipale();
  /** @type {Enveloppes} */
  const env = {};
  if (o.mode === 'sans') {
    const k = await C.cleAppareil();
    env.sans = { cle: k, ...(await C.chiffrerOctets(k, brute)) };
  } else {
    if (!o.code) throw new Error('code manquant');
    const sel = C.aleatoire(16);
    const iterations = o.iterations ?? C.ITERATIONS_PBKDF2;
    env.code = { sel, iterations, ...(await C.chiffrerOctets(await C.cleDepuisCode(o.code, sel, iterations), brute)) };
    if (o.mode === 'faceid') {
      if (!o.prf) throw new Error('passkey manquante');
      const sel2 = C.aleatoire(16);
      env.prf = { credId: o.prf.credId, selPrf: o.prf.selPrf, sel: sel2, ...(await C.chiffrerOctets(await C.cleDepuisPrf(o.prf.sortie, sel2), brute)) };
    }
  }
  await B.ecrireMeta('coffre', /** @type {MetaCoffre} */ ({ format: 1, mode: o.mode, enveloppes: env }));
  cle = await C.importerClePrincipale(brute);
  brute.fill(0);
  elements.clear();
}

/**
 * @param {CryptoKey} k
 * @param {{iv: Uint8Array<ArrayBuffer>, ct: Uint8Array<ArrayBuffer>}} e
 */
async function ouvrirAvec(k, e) {
  const brute = await C.dechiffrerOctets(k, e);
  cle = await C.importerClePrincipale(brute);
  brute.fill(0);
  await charger();
}

/**
 * Ouvre avec le code. Renvoie false si le code est faux.
 * @param {string} code
 */
export async function ouvrirCode(code) {
  const m = await meta();
  const e = m?.enveloppes.code;
  if (!e) return false;
  try { await ouvrirAvec(await C.cleDepuisCode(code, e.sel, e.iterations), e); return true; } catch { return false; }
}

/**
 * Ouvre avec la sortie PRF de la passkey.
 * @param {ArrayBuffer} sortie
 */
export async function ouvrirPrf(sortie) {
  const e = (await meta())?.enveloppes.prf;
  if (!e) return false;
  try { await ouvrirAvec(await C.cleDepuisPrf(sortie, e.sel), e); return true; } catch { return false; }
}

/** Ouvre sans code. */
export async function ouvrirSans() {
  const e = (await meta())?.enveloppes.sans;
  if (!e) return false;
  try { await ouvrirAvec(e.cle, e); return true; } catch { return false; }
}


/**
 * Clé principale en octets, retrouvée avec le code (pour changer d'enveloppe).
 * @param {string} code
 * @returns {Promise<Uint8Array<ArrayBuffer>|null>}
 */
async function bruteParCode(code) {
  const e = (await meta())?.enveloppes.code;
  if (!e) return null;
  try { return new Uint8Array(await C.dechiffrerOctets(await C.cleDepuisCode(code, e.sel, e.iterations), e)); } catch { return null; }
}

/**
 * Change le code (R14) : seule l'enveloppe du code change ; Face ID et les
 * sauvegardes (clé de secours) ne bougent pas. Renvoie false si l'ancien code est faux.
 * @param {string} ancien @param {string} nouveau @param {number} [iterations]
 */
export async function changerCode(ancien, nouveau, iterations = C.ITERATIONS_PBKDF2) {
  const m = await meta();
  const brute = await bruteParCode(ancien);
  if (!m || !brute) return false;
  const sel = C.aleatoire(16);
  m.enveloppes.code = { sel, iterations, ...(await C.chiffrerOctets(await C.cleDepuisCode(nouveau, sel, iterations), brute)) };
  brute.fill(0);
  await B.ecrireMeta('coffre', m);
  return true;
}

/**
 * Ajoute Face ID à un coffre ouvert par code (R18). Renvoie false si le code est faux.
 * @param {string} code
 * @param {{credId: Uint8Array<ArrayBuffer>, selPrf: Uint8Array<ArrayBuffer>, sortie: ArrayBuffer}} prf
 */
export async function ajouterFaceId(code, prf) {
  const m = await meta();
  const brute = await bruteParCode(code);
  if (!m || !brute) return false;
  const sel = C.aleatoire(16);
  m.enveloppes.prf = { credId: prf.credId, selPrf: prf.selPrf, sel, ...(await C.chiffrerOctets(await C.cleDepuisPrf(prf.sortie, sel), brute)) };
  m.mode = 'faceid';
  brute.fill(0);
  await B.ecrireMeta('coffre', m);
  return true;
}

/** Retire Face ID : on n'ouvre plus qu'avec le code. */
export async function retirerFaceId() {
  const m = await meta();
  if (!m) return;
  delete m.enveloppes.prf;
  if (m.mode === 'faceid') m.mode = 'code';
  await B.ecrireMeta('coffre', m);
}

/** Ferme : oublie la clé et les données déchiffrées. */
export function fermer() {
  cle = null;
  elements.clear();
}

async function charger() {
  if (!cle) throw new Error('coffre fermé');
  elements.clear();
  for (const r of await B.tousLesChiffres()) {
    const el = await C.dechiffrerObjet(cle, r.id, r);
    elements.set(el.id, el);
  }
}

/**
 * Enregistre (ou remplace) un élément.
 * @param {Element} el
 */
export async function enregistrer(el) {
  if (!cle) throw new Error('coffre fermé');
  const c = await C.chiffrerObjet(cle, el.id, el);
  await B.ecrireChiffre({ id: el.id, ...c });
  elements.set(el.id, el);
}

/**
 * Retire des éléments du téléphone, sans marque de suppression (fin de suivi :
 * le carnet d'un grimpeur quitte le téléphone du coach).
 * @param {string[]} ids
 */
export async function retirer(ids) {
  await B.effacerElements(ids);
  for (const id of ids) elements.delete(id);
}

/**
 * Éléments d'un type, sans les supprimés.
 * @param {string} type
 * @returns {Element[]}
 */
export function liste(type) {
  return [...elements.values()].filter(e => e.type === type && e.champs.supprime?.v !== true);
}

/** @param {string} id */
export function trouver(id) { return elements.get(id); }

/** Efface tout : coffre, clé, données. */
export async function toutEffacer() {
  fermer();
  await B.effacerTout();
}

/** Tous les éléments, suppressions comprises (sauvegarde, export). */
export function tous() { return [...elements.values()]; }

/**
 * Ajoute des éléments reçus (sauvegarde, plus tard un échange) par fusion
 * champ par champ (D3, Q16) : rien n'est effacé.
 * @param {Element[]} recus
 * @returns {Promise<number>} nombre d'éléments écrits
 */
export async function importer(recus) {
  let n = 0;
  for (const e of recus) {
    const deja = elements.get(e.id);
    const f = deja ? fusionnerElement(deja, e) : e;
    if (deja && JSON.stringify(f) === JSON.stringify(deja)) continue;
    await enregistrer(f);
    n++;
  }
  return n;
}

// Secret gardé sur le téléphone, chiffré par la clé principale (clé de secours, Q15).
/**
 * @typedef {{iv: Uint8Array<ArrayBuffer>, ct: Uint8Array<ArrayBuffer>, cree: number, verifiee: number}} MetaSecours
 */

/** @returns {Promise<MetaSecours|undefined>} */
export async function metaSecours() { return B.lireMeta('secours'); }

/**
 * Garde l'entropie de la clé de secours (16 octets), chiffrée.
 * @param {Uint8Array<ArrayBuffer>} entropie
 * @param {{verifiee?: number}} [o]
 */
export async function garderSecours(entropie, o = {}) {
  if (!cle) throw new Error('coffre fermé');
  const c = await C.chiffrerOctets(cle, entropie, new TextEncoder().encode('meta:secours'));
  await B.ecrireMeta('secours', /** @type {MetaSecours} */ ({ ...c, cree: Date.now(), verifiee: o.verifiee ?? 0 }));
}

/** Marque la clé de secours comme vérifiée (3 mots retapés). */
export async function secoursVerifiee() {
  const m = await metaSecours();
  if (m) await B.ecrireMeta('secours', { ...m, verifiee: Date.now() });
}

/** @returns {Promise<Uint8Array<ArrayBuffer>|null>} */
export async function lireSecours() {
  if (!cle) throw new Error('coffre fermé');
  const m = await metaSecours();
  if (!m) return null;
  return C.dechiffrerOctets(cle, m, new TextEncoder().encode('meta:secours'));
}
