// Vibration à la fin du repos, si le téléphone le permet (adaptateur, D1).
// Safari sur iPhone n'en a pas : rien ne se passe, le compte à rebours suffit.
export function vibrer() {
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* pas de vibration */ }
}
