// Fichiers : envoyer par la feuille de partage de l'iPhone (AirDrop, Messages,
// Fichiers…) et choisir un fichier reçu. Adaptateur (D1).

/**
 * Partage un fichier texte ; si la feuille de partage n'existe pas, le télécharge.
 * @param {string} nom
 * @param {string} texte
 * @param {string} [type]
 * @returns {Promise<'partage'|'telecharge'|'annule'>}
 */
export async function partager(nom, texte, type = 'application/json') {
  const fichier = new File([texte], nom, { type });
  if (navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: nom }); return 'partage'; }
    catch (e) { if (/** @type {Error} */ (e).name === 'AbortError') return 'annule'; }
  }
  const url = URL.createObjectURL(fichier);
  const a = document.createElement('a');
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'telecharge';
}

/**
 * Ouvre le choix d'un fichier et renvoie son texte (null si rien choisi).
 * @param {string} [accepte]
 * @returns {Promise<string|null>}
 */
export function choisir(accepte = '.json,application/json') {
  return new Promise(ok => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accepte; i.style.display = 'none';
    i.addEventListener('change', async () => { const f = i.files?.[0]; i.remove(); ok(f ? await f.text() : null); });
    i.addEventListener('cancel', () => { i.remove(); ok(null); });
    document.body.appendChild(i);
    i.click();
  });
}
