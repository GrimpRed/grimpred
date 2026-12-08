// Échelles de cotation. L'échelle commune de l'app (décision du 8/12/2026) :
// Fontainebleau pour le bloc, française pour la voie. Chaque salle a sa propre
// liste de niveaux, et pour chacun son équivalence dans l'échelle commune.
// Les cotations restent telles que sur le mur (D3) ; l'équivalence sert aux comptes.

/** @typedef {'bloc'|'voie'} Discipline */
/** @typedef {{n: string, eq: string}} Niveau  n = cotation de la salle, eq = cotation commune */

/** @type {Record<Discipline, string[]>} */
export const COMMUNE = {
  bloc: ['3', '4', '4+', '5', '5+', '6A', '6A+', '6B', '6B+', '6C', '6C+', '7A', '7A+', '7B', '7B+', '7C', '7C+', '8A', '8A+', '8B'],
  voie: ['3', '4a', '4b', '4c', '5a', '5b', '5c', '6a', '6a+', '6b', '6b+', '6c', '6c+', '7a', '7a+', '7b', '7b+', '7c', '7c+', '8a', '8a+', '8b']
};

/** @typedef {'niveaux'|'couleurs'|'fontainebleau'|'francaise'} Modele */

/** Modèles d'échelle proposés pour une salle neuve, à ajuster ensuite. */
export const MODELES = /** @type {const} */ ({
  niveaux: { nom: 'Niveaux 1 à 9', disciplines: ['bloc', 'voie'] },
  couleurs: { nom: 'Couleurs', disciplines: ['bloc', 'voie'] },
  fontainebleau: { nom: 'Fontainebleau', disciplines: ['bloc'] },
  francaise: { nom: 'Française', disciplines: ['voie'] }
});

/**
 * Niveaux d'un modèle, avec des équivalences de départ (à ajuster par la personne).
 * @param {Modele} m
 * @param {Discipline} d
 * @returns {Niveau[]}
 */
export function niveauxDuModele(m, d) {
  if (m === 'fontainebleau') return COMMUNE.bloc.map(n => ({ n, eq: n }));
  if (m === 'francaise') return COMMUNE.voie.map(n => ({ n, eq: n }));
  if (m === 'couleurs') {
    const eqs = d === 'bloc' ? ['4', '5', '5+', '6A', '6B', '6C', '7A'] : ['4c', '5b', '6a', '6b', '6c', '7a', '7b'];
    return ['Vert', 'Bleu', 'Jaune', 'Orange', 'Rouge', 'Noir', 'Violet'].map((n, i) => ({ n, eq: eqs[i] }));
  }
  const eqs = d === 'bloc' ? ['4', '4+', '5', '5+', '6A', '6B+', '6C+', '7A+', '7B+'] : ['4b', '5a', '5c', '6a', '6b', '6c', '7a', '7b', '7c'];
  return eqs.map((eq, i) => ({ n: String(i + 1), eq }));
}

/**
 * L'échelle d'une salle est-elle déjà l'échelle commune ? (alors pas d'équivalence affichée)
 * @param {Niveau[]} niveaux
 */
export function estCommune(niveaux) {
  return niveaux.length > 0 && niveaux.every(x => x.n === x.eq);
}

/**
 * Équivalence d'une cotation de salle.
 * @param {Niveau[]} niveaux
 * @param {string} n
 * @returns {string|undefined}
 */
export function equivalence(niveaux, n) {
  return niveaux.find(x => x.n === n)?.eq;
}

/**
 * Rang d'une cotation commune (pour comparer et classer). -1 si inconnue.
 * @param {Discipline} d
 * @param {string} eq
 */
export function rang(d, eq) {
  return COMMUNE[d].indexOf(eq);
}

/** Inclinaisons (décision du 8/12/2026 : Dalle ajoutée). */
export const INCLINAISONS = /** @type {const} */ ({
  dalle: { nom: 'Dalle', trace: 'M3 1L11 13' },
  vertical: { nom: 'Vertical', trace: 'M5 1v12' },
  devers: { nom: 'Dévers', trace: 'M3 13L11 1' },
  toit: { nom: 'Toit', trace: 'M2 13V4h10' }
});

/** Couleurs de prises : nom, fond, encre lisible dessus. */
export const COULEURS = /** @type {const} */ ({
  jaune: { nom: 'Jaune', fond: '#F2C230', encre: '#151515' },
  vert: { nom: 'Vert', fond: '#4CB35A', encre: '#151515' },
  bleu: { nom: 'Bleu', fond: '#2A74B0', encre: '#FFFFFF' },
  rouge: { nom: 'Rouge', fond: '#C73E33', encre: '#FFFFFF' },
  noir: { nom: 'Noir', fond: '#26282D', encre: '#FFFFFF' },
  rose: { nom: 'Rose', fond: '#E77DB4', encre: '#151515' },
  violet: { nom: 'Violet', fond: '#7A5BB5', encre: '#FFFFFF' },
  orange: { nom: 'Orange', fond: '#F09A3E', encre: '#151515' },
  blanc: { nom: 'Blanc', fond: '#FFFFFF', encre: '#151515' }
});
