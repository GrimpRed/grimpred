// Écran allumé pendant une séance (Q148, F3) : Wake Lock de l'écran (Safari 16.4 et plus).
// Réglable ; sans prise en charge, rien ne se passe.

/** @type {any} */
let verrou = null;
let voulu = false;

/** L'écran reste-t-il allumé pendant une séance ? (réglage du téléphone, oui par défaut) */
export function ecranAllumeVoulu() { return localStorage.getItem('grimpred-ecran-allume') !== 'non'; }
/** @param {boolean} oui */
export function fixerEcranAllume(oui) { localStorage.setItem('grimpred-ecran-allume', oui ? 'oui' : 'non'); if (!oui) garderEveille(false); }

/** @param {boolean} oui */
export async function garderEveille(oui) {
  voulu = oui && ecranAllumeVoulu();
  if (!voulu) { try { await verrou?.release?.(); } catch { /* déjà relâché */ } verrou = null; return; }
  if (verrou) return;
  try {
    const nav = /** @type {any} */ (navigator);
    if (!nav.wakeLock) return;
    verrou = await nav.wakeLock.request('screen');
    verrou.addEventListener?.('release', () => { verrou = null; });
  } catch { verrou = null; }
}

// L'iPhone relâche le verrou quand l'app passe en arrière-plan : on le reprend au retour.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && voulu) garderEveille(true); });
