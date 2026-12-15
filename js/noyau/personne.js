// Infos d'une personne (0.7.1, Q175) : âge, années d'escalade, niveau donné par le coach, nom court.
// Les dates sont gardées en « AAAA-MM » (mois et année seulement, jamais le jour).

export const NIVEAUX_COACH = /** @type {const} */ (['debutant', 'intermediaire', 'avance', 'expert']);

/** @param {string} am @returns {{a: number, m: number}|null} */
export function lireMois(am) {
  const r = /^(\d{4})-(\d{2})$/.exec(String(am || ''));
  if (!r) return null;
  const a = Number(r[1]), m = Number(r[2]);
  return m >= 1 && m <= 12 ? { a, m } : null;
}

/**
 * Années entières écoulées depuis un mois (âge, années d'escalade).
 * @param {string} am « AAAA-MM » @param {number} [maintenant]
 * @returns {number|null}
 */
export function anneesDepuis(am, maintenant = Date.now()) {
  const x = lireMois(am);
  if (!x) return null;
  const d = new Date(maintenant);
  const n = d.getFullYear() - x.a - (d.getMonth() + 1 < x.m ? 1 : 0);
  return n >= 0 ? n : null;
}

/**
 * Nom court (R11) : « Léa B. » si un nom est encodé, sinon le prénom seul.
 * @param {string} prenom @param {string} [nom]
 */
export function nomCourt(prenom, nom) {
  const p = String(prenom || '').trim(), n = String(nom || '').trim();
  return n ? `${p} ${n[0].toUpperCase()}.` : p;
}

/** Différence envergure − taille (ape index), si les deux sont connus. @param {number} taille @param {number} envergure */
export function indiceEnvergure(taille, envergure) {
  return taille > 0 && envergure > 0 ? Math.round(envergure - taille) : null;
}
