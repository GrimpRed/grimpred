// Identifiants uniques classables dans le temps (D3).
// 10 caractères pour l'heure (ms) + 16 caractères aléatoires, alphabet de Crockford.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * Encode un nombre entier positif en base 32 sur une longueur fixe.
 * @param {number} n
 * @param {number} longueur
 * @returns {string}
 */
function base32(n, longueur) {
  let s = '';
  for (let i = 0; i < longueur; i++) {
    s = ALPHABET[n % 32] + s;
    n = Math.floor(n / 32);
  }
  return s;
}

/**
 * Nouvel identifiant. Deux identifiants créés à des moments différents
 * se classent dans l'ordre de création.
 * @param {number} [maintenant] heure en ms (pour les tests)
 * @returns {string}
 */
export function nouvelId(maintenant = Date.now()) {
  const alea = new Uint8Array(16);
  crypto.getRandomValues(alea);
  let queue = '';
  for (const o of alea) queue += ALPHABET[o % 32];
  return base32(maintenant, 10) + queue;
}

/**
 * Heure de création lue dans un identifiant.
 * @param {string} id
 * @returns {number}
 */
export function heureDe(id) {
  let n = 0;
  for (const c of id.slice(0, 10)) n = n * 32 + ALPHABET.indexOf(c);
  return n;
}
