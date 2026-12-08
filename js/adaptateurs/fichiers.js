// Fichiers : envoyer par la feuille de partage de l'iPhone (AirDrop, Messages,
// Fichiers…) et choisir un fichier reçu. Adaptateur (D1).

/**
 * Partage un fichier (texte ou octets) ; si la feuille de partage n'existe pas, le télécharge.
 * @param {string} nom
 * @param {string|Uint8Array<ArrayBuffer>} texte
 * @param {string} [type]
 * @returns {Promise<'partage'|'telecharge'|'annule'|'refuse'>}
 */
export async function partager(nom, texte, type = 'application/json') {
  const fichier = new File([texte], nom, { type });
  if (navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: nom }); return 'partage'; }
    catch (e) {
      const n = /** @type {Error} */ (e).name;
      if (n === 'AbortError') return 'annule';
      // trop de temps depuis le toucher (préparation du fichier) : il faut un nouveau toucher
      if (n === 'NotAllowedError') return 'refuse';
    }
  }
  const url = URL.createObjectURL(fichier);
  const a = document.createElement('a');
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'telecharge';
}

/**
 * Ouvre le choix d'un fichier (tous types : l'iPhone ne connaît pas « .grimpred »)
 * et renvoie son nom et son texte (null si rien choisi).
 * @returns {Promise<{nom: string, texte: string}|null>}
 */
export function choisirFichier() {
  return new Promise(ok => {
    const i = document.createElement('input');
    i.type = 'file'; i.style.display = 'none';
    i.addEventListener('change', async () => { const f = i.files?.[0]; i.remove(); ok(f ? { nom: f.name, texte: await f.text() } : null); });
    i.addEventListener('cancel', () => { i.remove(); ok(null); });
    document.body.appendChild(i);
    i.click();
  });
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
