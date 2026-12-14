// Partage d'une salle (D4 : les salles circulent en clair, décision du 8/12/2026 :
// dès la v0.1). Le fichier ne contient que la salle, ses secteurs et ses blocs ;
// jamais un passage, une séance ou une donnée de santé.

/** @typedef {import('./modele.js').Element} Element */

export const FORMAT_SALLE = 'grimpred-salle';
const TYPES_PERMIS = new Set(['salle', 'secteur', 'bloc']);
const CHAMPS_REFUSES = new Set(['supprime']);
const ID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/**
 * @param {Element} salle
 * @param {Element[]} secteurs
 * @param {Element[]} blocs
 * @returns {string}
 */
export function exporterSalle(salle, secteurs, blocs) {
  const els = [salle, ...secteurs, ...blocs];
  for (const e of els) if (!TYPES_PERMIS.has(e.type)) throw new Error('élément non partageable : ' + e.type);
  return JSON.stringify({ format: FORMAT_SALLE, version: 1, elements: els });
}

/**
 * Lit un fichier de salle reçu. Refuse tout ce qui n'est pas une salle, ses secteurs ou ses blocs.
 * A5 (audit 0.7) : le fichier est en clair et peut venir de n'importe qui. Il ne peut rien
 * supprimer (« supprime » refusé ; « archive » ne vaut que pour un bloc nouveau, voir importerSalle), et une date
 * dans le futur est ramenée à maintenant (sinon elle gagnerait toutes les fusions).
 * @param {string} texte @param {number} [maintenant]
 * @returns {Element[]}
 */
export function lireSalle(texte, maintenant = Date.now()) {
  /** @type {any} */
  let d;
  try { d = JSON.parse(texte); } catch { throw new Error('fichier illisible'); }
  if (!d || d.format !== FORMAT_SALLE || d.version !== 1 || !Array.isArray(d.elements)) throw new Error('ce n\'est pas un fichier de salle GrimpRed');
  const salles = d.elements.filter((/** @type {any} */ e) => e?.type === 'salle');
  if (salles.length !== 1) throw new Error('le fichier doit contenir une seule salle');
  const idSalle = salles[0].id;
  return d.elements.map((/** @type {any} */ e) => {
    if (!e || !TYPES_PERMIS.has(e.type) || typeof e.id !== 'string' || !ID.test(e.id)) throw new Error('élément refusé');
    if (typeof e.champs !== 'object' || e.champs === null) throw new Error('élément refusé');
    if (e.type !== 'salle' && e.champs.salle?.v !== idSalle) throw new Error('élément d\'une autre salle');
    /** @type {Record<string, any>} */
    const champs = {};
    for (const [k, c] of Object.entries(e.champs)) {
      const ch = /** @type {any} */ (c);
      if (!ch || typeof ch.t !== 'number' || typeof ch.a !== 'string') throw new Error('champ refusé');
      if (CHAMPS_REFUSES.has(k)) continue;
      champs[k] = { v: ch.v, t: Math.min(ch.t, maintenant), a: ch.a };
    }
    return /** @type {Element} */ ({ id: e.id, type: e.type, carnet: String(e.carnet ?? ''), auteur: String(e.auteur ?? ''), champs });
  });
}
