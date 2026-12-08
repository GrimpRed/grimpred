// Face ID par passkey et extension PRF (D2). La passkey ne sert pas à se
// connecter à un serveur (il n'y en a pas) : elle donne, après Face ID, une
// valeur secrète (PRF) qui sert à ouvrir la clé principale.
// Adaptateur : la seule partie à remplacer pour une app native (D1).

import { aleatoire } from '../stockage/crypto.js';

/** Le téléphone a-t-il Face ID / Touch ID utilisable par le navigateur ? */
export async function disponible() {
  try {
    if (!window.PublicKeyCredential || !window.isSecureContext) return false;
    const pkc = /** @type {any} */ (window.PublicKeyCredential);
    if (pkc.getClientCapabilities) {
      const caps = await pkc.getClientCapabilities();
      if (caps && caps['extension:prf'] === false) return false;
    }
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch { return false; }
}

/**
 * @param {Credential|null} c
 * @returns {ArrayBuffer|null}
 */
function sortiePrf(c) {
  if (!c) return null;
  const r = /** @type {any} */ (/** @type {PublicKeyCredential} */ (c).getClientExtensionResults());
  return r?.prf?.results?.first ?? null;
}

/**
 * Lit la valeur PRF d'une passkey existante (demande Face ID).
 * @param {Uint8Array<ArrayBuffer>} credId
 * @param {Uint8Array<ArrayBuffer>} selPrf
 * @returns {Promise<ArrayBuffer|null>}
 */
export async function lire(credId, selPrf) {
  const c = await navigator.credentials.get({
    publicKey: /** @type {any} */ ({
      challenge: aleatoire(32),
      allowCredentials: [{ type: 'public-key', id: credId }],
      userVerification: 'required',
      timeout: 60000,
      extensions: { prf: { eval: { first: selPrf } } }
    })
  });
  return sortiePrf(c);
}

/**
 * Crée la passkey et renvoie de quoi ouvrir le coffre.
 * Renvoie null si le téléphone ne sait pas faire (on proposera le code seul).
 * @param {string} nom affiché dans le trousseau
 * @returns {Promise<{credId: Uint8Array<ArrayBuffer>, selPrf: Uint8Array<ArrayBuffer>, sortie: ArrayBuffer}|null>}
 */
export async function creer(nom) {
  const selPrf = aleatoire(32);
  const c = /** @type {PublicKeyCredential|null} */ (await navigator.credentials.create({
    publicKey: /** @type {any} */ ({
      rp: { name: 'GrimpRed' },
      user: { id: aleatoire(16), name: nom || 'GrimpRed', displayName: nom || 'GrimpRed' },
      challenge: aleatoire(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required', authenticatorAttachment: 'platform' },
      timeout: 60000,
      extensions: { prf: { eval: { first: selPrf } } }
    })
  }));
  if (!c) return null;
  const credId = new Uint8Array(c.rawId);
  const r = /** @type {any} */ (c.getClientExtensionResults());
  if (r?.prf?.enabled === false) return null;
  // Certains téléphones ne donnent la valeur qu'à la lecture : on la redemande.
  const sortie = sortiePrf(c) ?? await lire(credId, selPrf);
  return sortie ? { credId, selPrf, sortie } : null;
}
