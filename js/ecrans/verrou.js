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
    titre: T.verrou.entreCode,
    fini: async (code) => {
      if (await coffre.ouvrirCode(code)) ouvert();
      else p.vider(T.verrou.faux);
    }
  });

  const parFaceId = async (/** @type {boolean} */ auto = false) => {
    if (!prf) return;
    try {
      const s = await passkey.lire(prf.credId, prf.selPrf);
      if (s && await coffre.ouvrirPrf(s)) { ouvert(); return; }
    } catch { /* refus ou annulation : on reste sur le code */ }
    if (!auto) p.vider(T.verrou.faceidEchec);
  };

  // Q124, H8 : fond nuit sur toute la hauteur, pavé agrandi. 0.7.1 (R1) : tout regroupé au centre, « Entre ton code » une seule fois.
  afficher(racine, h('section.ecran.nuit',
    h('div.verrou',
      h('div.nom', T.app),
      p.el,
      prf && h('button.btn.contour-ocre', { on: { click: () => parFaceId(false) } }, picto(PICTOS.faceid, { taille: 22 }), T.verrou.faceid))));
  if (!prf) p.el.focus();
  // Q126 : Face ID se lance tout seul ; si le navigateur demande un geste, le bouton reste là, sans message.
  else void parFaceId(true);
}
