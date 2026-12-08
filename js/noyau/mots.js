// Clé de secours (D5, Q14) : 16 octets aléatoires ↔ 12 mots de la liste
// française BIP-39. Les 4 derniers bits du 12e mot sont un contrôle (début du
// SHA-256 des 16 octets) : une faute de frappe est presque toujours repérée.

import { MOTS } from './liste-mots.js';

/** Mot sans accents ni majuscules, pour comparer ce qui est tapé. */
/** @param {string} m */
export function simplifier(m) {
  return m.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** @type {Map<string, number>} */
const INDEX = new Map(MOTS.map((m, i) => [simplifier(m), i]));

/**
 * Mots de la liste qui commencent par ce début (accents ignorés).
 * Les 4 premières lettres suffisent toujours à désigner un seul mot.
 * @param {string} debut
 * @returns {string[]}
 */
export function completer(debut) {
  const d = simplifier(debut);
  if (!d) return [];
  const exact = INDEX.get(d);
  if (exact !== undefined) return [MOTS[exact]];
  return MOTS.filter(m => simplifier(m).startsWith(d));
}

/**
 * Le mot de la liste correspondant à ce qui est tapé (mot entier, ou ses
 * 4 premières lettres au moins si elles n'en désignent qu'un), sinon null.
 * @param {string} tape
 */
export function reconnaitre(tape) {
  const d = simplifier(tape);
  const exact = INDEX.get(d);
  if (exact !== undefined) return MOTS[exact];
  if (d.length < 4) return null;
  const c = completer(d);
  return c.length === 1 ? c[0] : null;
}

/** @param {Uint8Array} octets */
async function controle(octets) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', /** @type {Uint8Array<ArrayBuffer>} */ (octets)))[0];
}

/**
 * 16 octets → 12 mots.
 * @param {Uint8Array} entropie
 * @returns {Promise<string[]>}
 */
export async function versMots(entropie) {
  if (entropie.length !== 16) throw new Error('16 octets attendus');
  const c = await controle(entropie);
  let bits = '';
  for (const o of entropie) bits += o.toString(2).padStart(8, '0');
  bits += c.toString(2).padStart(8, '0').slice(0, 4);
  const mots = [];
  for (let i = 0; i < 12; i++) mots.push(MOTS[parseInt(bits.slice(i * 11, i * 11 + 11), 2)]);
  return mots;
}

/**
 * @typedef {{ok: true, entropie: Uint8Array<ArrayBuffer>} | {ok: false, raison: 'nombre'|'inconnu'|'controle', position?: number}} Lecture
 */

/**
 * 12 mots tapés → 16 octets, ou la raison de l'échec.
 * @param {string[]} tapes
 * @returns {Promise<Lecture>}
 */
export async function depuisMots(tapes) {
  if (tapes.length !== 12) return { ok: false, raison: 'nombre' };
  let bits = '';
  for (let i = 0; i < 12; i++) {
    const m = reconnaitre(tapes[i]);
    if (!m) return { ok: false, raison: 'inconnu', position: i };
    bits += /** @type {number} */ (INDEX.get(simplifier(m))).toString(2).padStart(11, '0');
  }
  const entropie = new Uint8Array(16);
  for (let i = 0; i < 16; i++) entropie[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  const attendu = (await controle(entropie)).toString(2).padStart(8, '0').slice(0, 4);
  if (bits.slice(128) !== attendu) return { ok: false, raison: 'controle' };
  return { ok: true, entropie };
}

/**
 * Découpe un texte collé (mots séparés par des espaces, virgules, retours…).
 * @param {string} texte
 */
export function decouper(texte) {
  return texte.split(/[\s,;.\-]+/).map(x => x.replace(/^\d+[).:]?/, '')).filter(Boolean);
}
