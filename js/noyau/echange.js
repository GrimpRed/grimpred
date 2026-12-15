// Échange de téléphone à téléphone (D4, v0.6).
//
// - Chaque personne a une identité : deux paires de clés P-256 (ECDH pour
//   chiffrer, ECDSA pour signer). Q36 : les clés privées sont gardées dans le
//   coffre (donc dans la sauvegarde chiffrée) pour qu'une restauration garde les
//   liens. ⚠️ À revoir dans l'audit de sécurité (v0.7) : elles sont exportables.
// - Lien : chacun envoie sa « fiche » (clés publiques, en clair), puis les deux
//   téléphones affichent 4 mots tirés des deux fiches ; mots identiques = lien sûr.
// - Envoi : fichier chiffré pour le seul destinataire (ECDH éphémère + HKDF +
//   AES-GCM) et signé par l'envoyeur (ECDSA) ; numéro croissant contre le rejeu.
// - Ce qui part et ce qui est accepté est filtré ici (fonctions pures, testées).

import { MOTS } from './liste-mots.js';
import { estElement } from './sauvegarde.js';

/** @typedef {import('./modele.js').Element} Element */
/** @typedef {{kty: string, crv: string, x: string, y: string, d?: string}} Jwk */
/** @typedef {{chiffrement: {pub: Jwk, priv: Jwk}, signature: {pub: Jwk, priv: Jwk}}} Identite */
/** @typedef {'coach'|'grimpeur'} Role */
/**
 * @typedef {Object} Fiche
 * @property {Role} role      rôle de celui qui envoie la fiche
 * @property {string} prenom
 * @property {string} carnet  son carnet
 * @property {{chiffrement: Jwk, signature: Jwk}} cles
 */
/** @typedef {{douleurs: boolean, notes: boolean, mesures?: boolean}} Sante */

export const FORMAT_FICHE = 'grimpred-lien';
export const FORMAT_ENVOI = 'grimpred-envoi';
const VERSION = 1;
const enc = new TextEncoder();
const dec = new TextDecoder();
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' };

/** @param {Uint8Array} o */
const b64 = (o) => { let s = ''; for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.subarray(i, i + 0x8000)); return btoa(s); };
/** @param {string} s */
const deB64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
/** @param {Jwk} j garde seulement la partie publique, dans un ordre fixe */
const publique = (j) => ({ kty: j.kty, crv: j.crv, x: j.x, y: j.y });

/** Crée une identité (deux paires de clés). @returns {Promise<Identite>} */
export async function creerIdentite() {
  const c = /** @type {CryptoKeyPair} */ (await crypto.subtle.generateKey(ECDH, true, ['deriveBits']));
  const s = /** @type {CryptoKeyPair} */ (await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']));
  const jwk = async (/** @type {CryptoKey} */ k) => /** @type {Jwk} */ (await crypto.subtle.exportKey('jwk', k));
  return {
    chiffrement: { pub: publique(await jwk(c.publicKey)), priv: await jwk(c.privateKey) },
    signature: { pub: publique(await jwk(s.publicKey)), priv: await jwk(s.privateKey) }
  };
}

/**
 * Texte de la fiche de lien (en clair : rien de secret).
 * @param {Identite} id @param {{role: Role, prenom: string, carnet: string}} o
 */
export function fiche(id, o) {
  return JSON.stringify({ format: FORMAT_FICHE, version: VERSION, role: o.role, prenom: o.prenom.slice(0, 40), carnet: o.carnet,
    cles: { chiffrement: publique(id.chiffrement.pub), signature: publique(id.signature.pub) } });
}

/** @param {any} j */
const estJwk = (j) => !!j && j.kty === 'EC' && j.crv === 'P-256' && typeof j.x === 'string' && typeof j.y === 'string';

/**
 * Lit une fiche de lien ; null si ce n'en est pas une.
 * @param {string} texte @returns {Fiche|null}
 */
export function lireFiche(texte) {
  try {
    const o = JSON.parse(texte);
    if (o?.format !== FORMAT_FICHE || o.version > VERSION) return null;
    if (o.role !== 'coach' && o.role !== 'grimpeur') return null;
    if (typeof o.carnet !== 'string' || !o.carnet || typeof o.prenom !== 'string') return null;
    if (!estJwk(o.cles?.chiffrement) || !estJwk(o.cles?.signature)) return null;
    return { role: o.role, prenom: o.prenom.slice(0, 40), carnet: o.carnet, cles: { chiffrement: publique(o.cles.chiffrement), signature: publique(o.cles.signature) } };
  } catch { return null; }
}

/**
 * Les 4 mots à comparer : les mêmes sur les deux téléphones, quel que soit
 * l'ordre des fiches ; changer une seule clé change les mots.
 * @param {{chiffrement: Jwk, signature: Jwk}} a @param {{chiffrement: Jwk, signature: Jwk}} b
 * @returns {Promise<string[]>}
 */
export async function quatreMots(a, b) {
  const t = (/** @type {{chiffrement: Jwk, signature: Jwk}} */ k) => JSON.stringify([publique(k.chiffrement), publique(k.signature)]);
  const [x, y] = [t(a), t(b)].sort();
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('GrimpRed lien v1|' + x + '|' + y)));
  let bits = '';
  for (const o of h.subarray(0, 6)) bits += o.toString(2).padStart(8, '0');
  return [0, 1, 2, 3].map(i => MOTS[parseInt(bits.slice(i * 11, i * 11 + 11), 2)]);
}

/** @param {Uint8Array} octets @param {'compress'|'decompress'} sens */
async function gzip(octets, sens) {
  const flux = sens === 'compress' ? new CompressionStream('gzip') : new DecompressionStream('gzip');
  const sortie = new Blob([/** @type {Uint8Array<ArrayBuffer>} */ (octets)]).stream().pipeThrough(flux);
  return new Uint8Array(await new Response(sortie).arrayBuffer());
}

/** @param {Record<string, unknown>} e */
const entete = (e) => JSON.stringify([e.format, e.version, e.de, e.pour, e.n, e.cree, e.fin, e.sante, e.epk, e.sel, e.iv]);

/**
 * @param {CryptoKey} prive ECDH @param {CryptoKey} public_ ECDH @param {Uint8Array} sel
 */
async function cleCommune(prive, public_, sel) {
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: public_ }, prive, 256);
  const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: /** @type {Uint8Array<ArrayBuffer>} */ (sel), info: enc.encode('GrimpRed envoi v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/**
 * Fabrique un envoi chiffré pour un seul destinataire, signé par l'envoyeur.
 * @param {{identite: Identite, de: string, pour: string, clePour: Jwk, n: number, elements: Element[], fin?: boolean, sante?: Sante, maintenant?: number}} o
 * @returns {Promise<string>}
 */
export async function chiffrerEnvoi(o) {
  const eph = /** @type {CryptoKeyPair} */ (await crypto.subtle.generateKey(ECDH, true, ['deriveBits']));
  const pour = await crypto.subtle.importKey('jwk', publique(o.clePour), ECDH, false, []);
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const e = { format: FORMAT_ENVOI, version: VERSION, de: o.de, pour: o.pour, n: o.n, cree: o.maintenant ?? Date.now(), fin: Boolean(o.fin),
    sante: o.sante ?? null, epk: publique(/** @type {Jwk} */ (await crypto.subtle.exportKey('jwk', eph.publicKey))), sel: b64(sel), iv: b64(iv) };
  const cle = await cleCommune(eph.privateKey, pour, sel);
  const clair = await gzip(enc.encode(JSON.stringify({ elements: o.elements })), 'compress');
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(entete(e)) }, cle, /** @type {Uint8Array<ArrayBuffer>} */ (clair)));
  const donnees = b64(ct);
  const signer = await crypto.subtle.importKey('jwk', o.identite.signature.priv, ECDSA, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, enc.encode(entete(e) + '|' + donnees)));
  return JSON.stringify({ ...e, donnees, sig: b64(sig) });
}

/**
 * Lit l'entête d'un envoi (qui l'envoie, pour qui, son numéro), sans rien déchiffrer.
 * @param {string} texte
 * @returns {{de: string, pour: string, n: number, cree: number, fin: boolean, sante: Sante|null}|null}
 */
export function lireEnvoi(texte) {
  try {
    const o = JSON.parse(texte);
    if (o?.format !== FORMAT_ENVOI || o.version > VERSION) return null;
    if (typeof o.de !== 'string' || typeof o.pour !== 'string' || !Number.isInteger(o.n) || typeof o.donnees !== 'string' || typeof o.sig !== 'string') return null;
    return { de: o.de, pour: o.pour, n: o.n, cree: Number(o.cree) || 0, fin: o.fin === true, sante: o.sante && typeof o.sante === 'object' ? { douleurs: o.sante.douleurs === true, notes: o.sante.notes === true, mesures: o.sante.mesures === true } : null };
  } catch { return null; }
}

/**
 * Vérifie la signature puis déchiffre. Lève 'signature' (falsifié ou pas de
 * cet envoyeur), 'cle' (pas pour ce téléphone) ou 'format'.
 * @param {string} texte @param {Identite} identite @param {Jwk} cleSignatureDe
 * @returns {Promise<Element[]>}
 */
export async function dechiffrerEnvoi(texte, identite, cleSignatureDe) {
  if (!lireEnvoi(texte)) throw new Error('format');
  const o = JSON.parse(texte);
  const verif = await crypto.subtle.importKey('jwk', publique(cleSignatureDe), ECDSA, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verif, deB64(o.sig), enc.encode(entete(o) + '|' + o.donnees));
  if (!ok) throw new Error('signature');
  let clair;
  try {
    const prive = await crypto.subtle.importKey('jwk', identite.chiffrement.priv, ECDH, false, ['deriveBits']);
    const eph = await crypto.subtle.importKey('jwk', publique(o.epk), ECDH, false, []);
    const cle = await cleCommune(prive, eph, deB64(o.sel));
    clair = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(o.iv), additionalData: enc.encode(entete(o)) }, cle, deB64(o.donnees)));
  } catch { throw new Error('cle'); }
  const c = JSON.parse(dec.decode(await gzip(clair, 'decompress')));
  if (!Array.isArray(c?.elements)) throw new Error('format');
  return c.elements.filter(estElement);
}

/** Types qui ne quittent jamais le téléphone (identité, liens, registre du coach). */
export const LOCAUX = new Set(['identite', 'lien', 'grimpeur']);
/** Types publics (salles) : voyagent avec le reste. */
const COMMUNS = new Set(['salle', 'secteur', 'bloc']);
/** Champs « notes » de santé (ce que j'ai appris…). */
const NOTES = ['appris', 'note'];
/** A2 (audit 0.7) : champs qui ne quittent jamais le téléphone, quel que soit le partage (la photo du profil). */
export const JAMAIS_ENVOYES = ['photo'];

/**
 * Ce qui part dans un envoi.
 * - grimpeur → coach : son carnet, sauf la santé non autorisée (douleurs ; notes ; mesures) ;
 * - coach → grimpeur : le carnet de ce grimpeur tel que le coach le tient ;
 * - toujours : les salles (publiques) ; jamais : identité, liens, registre.
 * @param {Element[]} tous @param {{carnet: string, role: Role, sante?: Sante}} o
 *   carnet : le carnet concerné (celui du grimpeur) ; role : rôle de l'envoyeur
 * @returns {Element[]}
 */
export function aEnvoyer(tous, o) {
  const sante = o.sante ?? { douleurs: false, notes: false };
  return tous.filter(e => !LOCAUX.has(e.type) && (COMMUNS.has(e.type) || e.carnet === o.carnet))
    .filter(e => o.role === 'coach' || e.type !== 'douleur' || sante.douleurs)
    .filter(e => o.role === 'coach' || e.type !== 'mesure' || sante.mesures === true)   // Q153
    .map(e => {
      const retirer = [...JAMAIS_ENVOYES, ...(o.role === 'coach' || sante.notes ? [] : NOTES)].filter(n => n in e.champs);
      if (!retirer.length) return e;
      const champs = { ...e.champs };
      for (const n of retirer) delete champs[n];
      return { ...e, champs };
    });
}

/**
 * Ce qui est accepté d'un envoi : seulement le carnet attendu (celui du grimpeur
 * du lien) et les salles ; rien de local, rien d'un autre carnet.
 * @param {Element[]} recus @param {string} carnet @param {number} [maintenant]
 */
export function aAccepter(recus, carnet, maintenant = Date.now()) {
  return recus.filter(e => !LOCAUX.has(e.type) && (COMMUNS.has(e.type) || e.carnet === carnet)).map(e => borner(e, maintenant));
}

/**
 * A5 (audit 0.7) : une date de modification dans le futur (horloge décalée ou fichier
 * fabriqué) gagnerait toutes les fusions suivantes ; on la ramène à maintenant.
 * @param {Element} e @param {number} maintenant @returns {Element}
 */
export function borner(e, maintenant) {
  if (!Object.values(e.champs).some(c => c.t > maintenant)) return e;
  return { ...e, champs: Object.fromEntries(Object.entries(e.champs).map(([k, c]) => [k, c.t > maintenant ? { ...c, t: maintenant } : c])) };
}
