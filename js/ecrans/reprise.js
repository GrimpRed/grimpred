// Reprendre Grimpe (v0.7, D6) : depuis « Ouvrir un fichier », un export de Grimpe 9.01
// (un carnet, ou la sauvegarde de tous les carnets d'un coach) est traduit et ajouté.
// Rien n'est effacé ; reprendre le même fichier une seconde fois ne double rien.

import { h, afficher } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { lire } from '../noyau/modele.js';
import { proprietaire, changer, ajouterChezMoi } from '../session.js';
import { carnetsGrimpe, convertirGrimpe, estFichierCoach } from '../noyau/importGrimpe.js';
import { grimpeurs } from './coach.js';

const R = T.reprise;

/** Le carnet GrimpRed d'un grimpeur repris de Grimpe (toujours le même pour un même carnet). @param {string} cle */
const carnetRepris = (cle) => `G-carnet-${cle}`;

/**
 * Écran de reprise : ce que contient le fichier, puis « Reprendre ».
 * @param {HTMLElement} racine @param {() => void} retour @param {any} obj  (lireGrimpe)
 */
export function ecranReprise(racine, retour, obj) {
  const carnets = carnetsGrimpe(obj);
  const coach = estFichierCoach(obj);
  const quand = Date.parse(String(obj.exporteLe || ''));
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', R.titre)),
    h('div.contenu',
      h('section.carte', { style: 'gap:6px' }, h('h2', R.fichier),
        quand ? h('span.petit', R.exporte(new Date(quand).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' }))) : null,
        h('span', { style: 'font-size:15px' }, R.carnets(carnets.length)),
        ...carnets.map(c => h('span', { style: 'font-size:15px' }, `${c.prenom || '—'} · ${c.moi ? R.toi : R.grimpeurSansApp}`))),
      h('section.carte', { style: 'gap:6px' }, h('h2', R.quoi), ...R.quoiListe.map(x => h('span', { style: 'font-size:15px' }, `· ${x}`)),
        h('span.petit', R.pas)),
      coach && carnets.some(c => !c.moi) ? h('p.aide', R.coachAide) : null,
      h('p.aide', R.deuxFois)),
    h('div.bas', h('button.btn.principal', { on: { click: () => reprendre(racine, retour, obj) } }, R.reprendre))));
}

/** @param {HTMLElement} racine @param {() => void} retour @param {any} obj */
async function reprendre(racine, retour, obj) {
  afficher(racine, h('section.ecran', h('div.verrou', h('p.aide', { role: 'status' }, R.attente))));
  const moi = proprietaire();
  const carnets = carnetsGrimpe(obj);
  // Les grimpeurs (carnets qui ne sont pas le mien) : un registre « sans l'app » chez le coach
  for (const c of carnets) {
    if (c.moi) continue;
    const id = carnetRepris(c.cle);
    if (!grimpeurs().some(g => lire(g, 'carnetId', '') === id)) await ajouterChezMoi('grimpeur', { carnetId: id, prenom: c.prenom || '?', couleur: grimpeurs().length % 8, mineur: false, accordParent: null });
  }
  const profil = coffre.liste('profil').find(p => p.carnet === moi);
  if (profil) {
    /** @type {Record<string, unknown>} */
    const v = {};
    const mien = carnets.find(c => c.moi);
    if (mien?.prenom && !String(lire(profil, 'prenom', '')).trim()) v.prenom = mien.prenom;
    if (carnets.some(c => !c.moi) && lire(profil, 'coach', /** @type {boolean} */ (false)) !== true) v.coach = true;
    if (Object.keys(v).length) await changer(profil, v);
  }
  const actifs = new Set(coffre.liste('programme').filter(p => lire(p, 'actif', true)).map(p => p.carnet));
  const { elements, resume } = convertirGrimpe(obj, {
    auteur: moi, proprio: moi, carnetDe: (cle, estMoi) => estMoi ? moi : carnetRepris(cle),
    programmeActif: (c) => actifs.has(c)
  });
  const n = await coffre.importer(elements);
  afficher(racine, h('section.ecran',
    h('header.entete', h('h1', R.fini)),
    h('div.contenu',
      h('section.carte', { style: 'gap:8px' }, ...R.resume(resume).map(x => h('span', { style: 'font-size:15px' }, x)),
        h('span.petit', n ? R.nouveaux(n) : R.rien)),
      resume.sansDate ? h('p.aide', R.sansDate(resume.sansDate)) : null),
    h('div.bas', h('button.btn.principal', { on: { click: retour } }, R.terminer))));
}
