// Mot du coach (Q156, G6, prévu par D4) : un mot sur une séance prévue ou sur un bilan.
// Le coach l'écrit dans le carnet du grimpeur (sa page › Programme) ; il voyage avec l'envoi
// habituel ; le grimpeur le voit en tête de la séance prévue, dans « Au programme » et dans la
// séance passée.

import { h, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { changer, proprietaire } from '../session.js';
import { lire } from '../noyau/modele.js';
import { carnetVu } from './coach.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {{texte: string, de: string, t: number}} Mot */

const K = T.motCoach;

/** Le mot d'un élément (séance prévue ou séance), s'il y en a un. @param {Element|undefined} e @returns {Mot|null} */
export function motDe(e) {
  const m = e ? /** @type {Mot|null} */ (lire(e, 'motCoach', null)) : null;
  return m && typeof m.texte === 'string' && m.texte.trim() ? m : null;
}

/** La carte « Mot de Sam ». @param {Element|undefined} e */
export function carteMot(e) {
  const m = motDe(e);
  if (!m) return null;
  return h('section.carte.mot-coach', h('b', K.de(m.de)), h('span', { style: 'font-size:14px;line-height:1.45;white-space:pre-wrap' }, m.texte));
}

/** Le coach peut-il écrire ici ? (il regarde le carnet d'un grimpeur) */
export const peutEcrire = () => !!carnetVu();

/** Écrire ou modifier le mot (coach). @param {Element} e @param {() => void} apres */
export function ecrireMot(e, apres) {
  const m = motDe(e);
  const moi = coffre.liste('profil').find(p => p.carnet === proprietaire());
  panneau(K.titre, fermer => {
    const zone = /** @type {HTMLTextAreaElement} */ (h('textarea', { rows: 4, maxlength: 600, placeholder: K.exemple }, m?.texte ?? ''));
    return [h('p.petit', { style: 'margin:0' }, K.aide), zone,
      h('button.btn.principal', { on: { click: async () => {
        await changer(e, { motCoach: zone.value.trim() ? { texte: zone.value.trim(), de: moi ? String(lire(moi, 'prenom', '')) || K.ton : K.ton, t: Date.now() } : null });
        fermer(); message(zone.value.trim() ? K.ecrit : K.retire); apres();
      } } }, T.enregistrer)];
  });
}
