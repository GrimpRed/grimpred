// Fusion champ par champ (D3) : pour chaque champ, la modification la plus
// récente l'emporte ; à égalité, l'auteur le plus grand (ordre fixe, pour que
// deux téléphones arrivent au même résultat). Une réception n'efface jamais
// rien : un champ absent d'un côté est gardé.

/** @typedef {import('./modele.js').Element} Element */
/** @typedef {import('./modele.js').Champ} Champ */

/**
 * @param {Champ} a
 * @param {Champ} b
 * @returns {Champ}
 */
function plusRecent(a, b) {
  if (a.t !== b.t) return a.t > b.t ? a : b;
  return a.a >= b.a ? a : b;
}

/**
 * Fusionne deux versions d'un même élément.
 * @param {Element} a
 * @param {Element} b
 * @returns {Element}
 */
export function fusionnerElement(a, b) {
  if (a.id !== b.id) throw new Error('fusion de deux éléments différents');
  /** @type {Record<string, Champ>} */
  const champs = { ...a.champs };
  for (const [k, cb] of Object.entries(b.champs)) {
    const ca = champs[k];
    champs[k] = ca ? plusRecent(ca, cb) : cb;
  }
  return { ...a, champs };
}

/**
 * Fusionne deux ensembles d'éléments (par identifiant).
 * @param {Iterable<Element>} locaux
 * @param {Iterable<Element>} recus
 * @returns {Map<string, Element>}
 */
export function fusionnerTout(locaux, recus) {
  /** @type {Map<string, Element>} */
  const m = new Map();
  for (const e of locaux) m.set(e.id, e);
  for (const e of recus) {
    const deja = m.get(e.id);
    m.set(e.id, deja ? fusionnerElement(deja, e) : e);
  }
  return m;
}
