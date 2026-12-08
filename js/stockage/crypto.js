// Chiffrement (D2) avec WebCrypto seulement : aucune bibliothèque.
// - clé principale : AES-GCM 256, une par téléphone ;
// - elle est « enveloppée » (chiffrée) par une clé d'ouverture :
//   code → PBKDF2-SHA-256 ; Face ID → sortie PRF de la passkey → HKDF ;
//   sans code → clé de l'appareil non exportable, gardée dans IndexedDB.

export const ITERATIONS_PBKDF2 = 600_000;

const enc = new TextEncoder();
const dec = new TextDecoder();

/** @param {number} n */
export function aleatoire(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

/**
 * Nouvelle clé principale, en octets bruts (32), le temps de l'envelopper.
 * @returns {Uint8Array<ArrayBuffer>}
 */
export function nouvelleClePrincipale() {
  return aleatoire(32);
}

/**
 * Importe la clé principale pour la session : non exportable.
 * @param {Uint8Array<ArrayBuffer>} brute
 * @returns {Promise<CryptoKey>}
 */
export function importerClePrincipale(brute) {
  return crypto.subtle.importKey('raw', brute, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/**
 * Clé d'ouverture tirée d'un code.
 * @param {string} code
 * @param {Uint8Array<ArrayBuffer>} sel
 * @param {number} [iterations]
 * @returns {Promise<CryptoKey>}
 */
export async function cleDepuisCode(code, sel, iterations = ITERATIONS_PBKDF2) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/**
 * Clé d'ouverture tirée de la sortie PRF d'une passkey (32 octets).
 * @param {ArrayBuffer|Uint8Array<ArrayBuffer>} sortiePrf
 * @param {Uint8Array<ArrayBuffer>} sel
 * @returns {Promise<CryptoKey>}
 */
export async function cleDepuisPrf(sortiePrf, sel) {
  const base = await crypto.subtle.importKey('raw', sortiePrf, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: sel, info: enc.encode('GrimpRed ouverture v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/**
 * Clé de l'appareil pour le mode « sans code » : non exportable.
 * @returns {Promise<CryptoKey>}
 */
export function cleAppareil() {
  return /** @type {Promise<CryptoKey>} */ (crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));
}

/**
 * @typedef {{iv: Uint8Array<ArrayBuffer>, ct: Uint8Array<ArrayBuffer>}} Chiffre
 */

/**
 * Chiffre des octets.
 * @param {CryptoKey} cle
 * @param {Uint8Array<ArrayBuffer>} clair
 * @param {Uint8Array<ArrayBuffer>} [donneesAssociees] liées au chiffré (ex. identifiant)
 * @returns {Promise<Chiffre>}
 */
export async function chiffrerOctets(cle, clair, donneesAssociees) {
  const iv = aleatoire(12);
  /** @type {AesGcmParams} */
  const p = { name: 'AES-GCM', iv };
  if (donneesAssociees) p.additionalData = donneesAssociees;
  const ct = new Uint8Array(await crypto.subtle.encrypt(p, cle, clair));
  return { iv, ct };
}

/**
 * Déchiffre des octets. Lève une erreur si la clé est fausse ou les données modifiées.
 * @param {CryptoKey} cle
 * @param {Chiffre} c
 * @param {Uint8Array<ArrayBuffer>} [donneesAssociees]
 * @returns {Promise<Uint8Array<ArrayBuffer>>}
 */
export async function dechiffrerOctets(cle, c, donneesAssociees) {
  /** @type {AesGcmParams} */
  const p = { name: 'AES-GCM', iv: c.iv };
  if (donneesAssociees) p.additionalData = donneesAssociees;
  return new Uint8Array(await crypto.subtle.decrypt(p, cle, c.ct));
}

/**
 * Chiffre un objet JSON, lié à son identifiant.
 * @param {CryptoKey} cle
 * @param {string} id
 * @param {unknown} objet
 */
export function chiffrerObjet(cle, id, objet) {
  return chiffrerOctets(cle, enc.encode(JSON.stringify(objet)), enc.encode(id));
}

/**
 * @param {CryptoKey} cle
 * @param {string} id
 * @param {Chiffre} c
 * @returns {Promise<any>}
 */
export async function dechiffrerObjet(cle, id, c) {
  return JSON.parse(dec.decode(await dechiffrerOctets(cle, c, enc.encode(id))));
}
