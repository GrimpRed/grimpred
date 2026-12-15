// Mesures (N1, Q151 à Q153) : les 5 tests de Grimpe proposés d'office, plus des mesures à soi.
// Une prise de mesures = un élément « mesure » (date, valeurs, note) : données de santé (D3),
// partagées avec un coach seulement si l'interrupteur « Partager mes mesures » est allumé.

/** @typedef {import('./modele.js').Element} Element */
/** @typedef {{cle: string, nom: string, unite: string, sens: 'haut'|'bas', aide?: string, perso?: boolean}} DefMesure */

/** @type {DefMesure[]} Les 5 tests de Grimpe 9.01 (plus haut = mieux, sauf le genou : plus petit = plus souple). */
export const MESURES_DE_BASE = [
  { cle: 'planche', nom: 'Planche', unite: 's', sens: 'haut', aide: 'sur les avant-bras, corps droit : secondes tenues' },
  { cle: 'course', nom: 'Course continue', unite: 'min', sens: 'haut', aide: "minutes sans t'arrêter, allure facile" },
  { cle: 'tractions', nom: 'Tractions', unite: '', sens: 'haut', aide: 'complètes, bras tendus → menton au-dessus, sans élan' },
  { cle: 'genou', nom: 'Genou contre le mur', unite: 'cm', sens: 'bas', aide: 'talon au sol, distance gros orteil → mur (le côté le plus raide)' },
  { cle: 'squat', nom: 'Squat profond', unite: 's', sens: 'haut', aide: 'en bas, talons au sol : secondes tenues' }
];

/** @param {unknown} x @returns {x is DefMesure} */
const estDef = (x) => !!x && typeof x === 'object' && typeof /** @type {any} */ (x).cle === 'string' && typeof /** @type {any} */ (x).nom === 'string';

/**
 * Les mesures d'un carnet : celles de base puis les siennes ; « visibles » sans les masquées.
 * @param {Element|undefined} profil
 */
export function definitions(profil) {
  const champ = (/** @type {string} */ c) => /** @type {any} */ (profil?.champs)?.[c]?.v;
  const perso = /** @type {unknown[]} */ (champ('mesuresPerso') ?? []).filter(estDef).map(d => ({ ...d, perso: true }));
  const masquees = new Set(/** @type {string[]} */ (champ('mesuresMasquees') ?? []));
  const toutes = [...MESURES_DE_BASE, ...perso];
  return { toutes, visibles: toutes.filter(d => !masquees.has(d.cle)), masquees };
}

/** Une clé neuve pour une mesure à soi. @param {string} nom @param {DefMesure[]} existantes */
export function cleNeuve(nom, existantes) {
  const base = 'p-' + (nom.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mesure');
  let c = base, i = 2;
  while (existantes.some(d => d.cle === c)) c = `${base}-${i++}`;
  return c;
}

/**
 * La série d'une mesure, de la plus ancienne à la plus récente.
 * @param {Element[]} mesures @param {string} cle
 * @returns {{t: number, v: number}[]}
 */
export function serie(mesures, cle) {
  return mesures.filter(m => !(/** @type {any} */ (m.champs).supprime?.v))
    .map(m => ({ t: Number(/** @type {any} */ (m.champs).date?.v) || 0, v: Number(/** @type {any} */ (m.champs).valeurs?.v?.[cle]) }))
    .filter(x => x.t && Number.isFinite(x.v)).sort((a, b) => a.t - b.t);
}

/**
 * Tendance entre les deux dernières valeurs, selon le sens de la mesure.
 * @param {{v: number}[]} s @param {'haut'|'bas'} sens
 * @returns {'mieux'|'moins'|'egal'|null}
 */
export function tendance(s, sens) {
  if (s.length < 2) return null;
  const d = s[s.length - 1].v - s[s.length - 2].v;
  if (d === 0) return 'egal';
  return (d > 0) === (sens === 'haut') ? 'mieux' : 'moins';
}
