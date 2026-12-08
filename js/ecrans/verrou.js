// Écran de déverrouillage : pavé de 6 chiffres, et Face ID si le coffre en a
// une enveloppe. Le prénom n'est pas affiché : il est dans le coffre fermé.

import { h, afficher, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import * as passkey from '../adaptateurs/passkey.js';
import { pave } from './pave.js';

/**
 * @param {HTMLElement} racine
 * @param {() => void} ouvert
 */
export async function afficherVerrou(racine, ouvert) {
  const m = await coffre.meta();
  const prf = m?.enveloppes.prf;

  const p = pave({
    titre: T.verrou.code,
    fini: async (code) => {
      if (await coffre.ouvrirCode(code)) ouvert();
      else p.vider(T.verrou.faux);
    }
  });

  const parFaceId = async () => {
    if (!prf) return;
    try {
      const s = await passkey.lire(prf.credId, prf.selPrf);
      if (s && await coffre.ouvrirPrf(s)) { ouvert(); return; }
    } catch { /* refus ou annulation : on reste sur le code */ }
    p.vider(T.verrou.faceidEchec);
  };

  afficher(racine, h('section.ecran',
    h('div.verrou', { style: 'padding-top:70px' },
      h('div.nom', T.app),
      h('p.aide', T.verrou.bonjour('')),
      p.el),
    // Safari demande un geste de la personne avant Face ID : un bouton, pas de lancement automatique.
    prf && h('div.bas', h('button.btn.principal', { on: { click: parFaceId } }, picto(PICTOS.faceid), T.verrou.faceid))));
  if (!prf) p.el.focus();
}
