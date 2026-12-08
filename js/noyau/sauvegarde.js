// Sauvegarde (D5 modifiée, Q13) : tout le téléphone dans un fichier, chiffré
// par une clé tirée de la clé de secours (12 mots = 16 octets). Le code ne
// sert jamais ici : un fichier qui quitte le téléphone n'a que ce chiffrement.
//
// Fichier : JSON {format, version, cree, compression, sel, iv, donnees}
// - clé : HKDF-SHA-256(entropie, sel) → AES-GCM 256 ;
// - l'entête (tout sauf « donnees ») est lié au chiffré (données associées) :
//   modifié, le fichier est refusé ;
// - contenu compressé (gzip) quand le navigateur sait le faire.

/** @typedef {import('./modele.js').Element} Element */

/**
 * @typedef {Object} Contenu
 * @property {string} carnet           le carnet du propriétaire du téléphone
 * @property {Element[]} elements      tous, suppressions comprises (pour la fusion)
 * @property {Record<string, unknown>} reglages
 */

export const FORMAT_SAUVEGARDE = 'grimpred-sauvegarde';
const VERSION = 1;
const enc = new TextEncoder();
const dec = new TextDecoder();

/** @param {Uint8Array} o */
const b64 = (o) => { let s = ''; for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.subarray(i, i + 0x8000)); return btoa(s); };
/** @param {string} s */
const deB64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/**
 * @param {Uint8Array} entropie
 * @param {Uint8Array} sel
 */
async function cleDeSauvegarde(entropie, sel) {
  const base = await crypto.subtle.importKey('raw', /** @type {Uint8Array<ArrayBuffer>} */ (entropie), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: /** @type {Uint8Array<ArrayBuffer>} */ (sel), info: enc.encode('GrimpRed sauvegarde v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/**
 * @param {Uint8Array} octets
 * @param {'compress'|'decompress'} sens
 * @returns {Promise<Uint8Array>}
 */
async function gzip(octets, sens) {
  const flux = sens === 'compress' ? new CompressionStream('gzip') : new DecompressionStream('gzip');
  const sortie = new Blob([/** @type {Uint8Array<ArrayBuffer>} */ (octets)]).stream().pipeThrough(flux);
  return new Uint8Array(await new Response(sortie).arrayBuffer());
}

/** @param {Record<string, unknown>} e */
const entete = (e) => enc.encode(JSON.stringify([e.format, e.version, e.cree, e.compression, e.sel, e.iv]));

/**
 * Fabrique le texte du fichier de sauvegarde.
 * @param {Uint8Array} entropie
 * @param {Contenu} contenu
 * @param {number} [maintenant]
 * @returns {Promise<string>}
 */
export async function chiffrerSauvegarde(entropie, contenu, maintenant = Date.now()) {
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const compression = typeof CompressionStream === 'function' ? 'gzip' : 'aucune';
  let clair = enc.encode(JSON.stringify({ ...contenu, format: 'grimpred-contenu', version: VERSION }));
  if (compression === 'gzip') clair = /** @type {Uint8Array<ArrayBuffer>} */ (await gzip(clair, 'compress'));
  const e = { format: FORMAT_SAUVEGARDE, version: VERSION, cree: maintenant, compression, sel: b64(sel), iv: b64(iv) };
  const cle = await cleDeSauvegarde(entropie, sel);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: entete(e) }, cle, clair));
  return JSON.stringify({ ...e, donnees: b64(ct) });
}

/**
 * Lit l'entête sans rien déchiffrer (pour dire de quel jour date le fichier).
 * @param {string} texte
 * @returns {{ok: true, cree: number, taille: number} | {ok: false}}
 */
export function lireEntete(texte) {
  try {
    const o = JSON.parse(texte);
    if (o?.format !== FORMAT_SAUVEGARDE || typeof o.donnees !== 'string' || typeof o.cree !== 'number') return { ok: false };
    if (o.version > VERSION) return { ok: false };
    return { ok: true, cree: o.cree, taille: texte.length };
  } catch { return { ok: false }; }
}

/**
 * Déchiffre une sauvegarde. Lève 'cle' si ces mots n'ouvrent pas ce fichier,
 * 'format' si ce n'est pas une sauvegarde lisible.
 * @param {Uint8Array} entropie
 * @param {string} texte
 * @returns {Promise<Contenu>}
 */
export async function dechiffrerSauvegarde(entropie, texte) {
  if (!lireEntete(texte).ok) throw new Error('format');
  const o = JSON.parse(texte);
  const cle = await cleDeSauvegarde(entropie, deB64(o.sel));
  let clair;
  try {
    clair = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(o.iv), additionalData: entete(o) }, cle, deB64(o.donnees)));
  } catch { throw new Error('cle'); }
  if (o.compression === 'gzip') clair = await gzip(clair, 'decompress');
  const c = JSON.parse(dec.decode(clair));
  if (c?.format !== 'grimpred-contenu' || !Array.isArray(c.elements) || typeof c.carnet !== 'string') throw new Error('format');
  return { carnet: c.carnet, elements: c.elements.filter(estElement), reglages: c.reglages ?? {} };
}

/**
 * Garde-fou : un élément venu d'un fichier a la bonne forme.
 * @param {any} e
 * @returns {e is Element}
 */
export function estElement(e) {
  return !!e && typeof e.id === 'string' && typeof e.type === 'string' && typeof e.carnet === 'string'
    && typeof e.champs === 'object' && e.champs !== null
    && Object.values(e.champs).every(c => !!c && typeof c === 'object' && 't' in c && typeof c.t === 'number' && typeof c.a === 'string');
}

/**
 * Résumé d'un contenu (écran « Tout est revenu »).
 * @param {Contenu} c
 */
export function resumeContenu(c) {
  const vivants = c.elements.filter(e => e.champs.supprime?.v !== true);
  /** @param {string} t */
  const n = (t) => vivants.filter(e => e.type === t && (e.type === 'salle' || e.type === 'bloc' || e.carnet === c.carnet)).length;
  const seances = vivants.filter(e => e.type === 'seance' && e.carnet === c.carnet).map(e => Number(e.champs.debut?.v ?? 0));
  return { seances: n('seance'), passages: n('passage'), salles: n('salle'), douleurs: n('douleur'), derniere: seances.length ? Math.max(...seances) : 0 };
}
