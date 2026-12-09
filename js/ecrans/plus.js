// « Plus » (0.6.1, remarque de Red) : le bouton ⋯ ouvre une page de grosses
// pastilles, deux par ligne, avec un pictogramme rond (comme dans Grimpe 9.01).

import { h, afficher, picto } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { proprietaire } from '../session.js';
import { lire } from '../noyau/modele.js';
import { estCoach, grimpeurs, ecranGrimpeurs, ecranMonCoach, recevoir } from './coach.js';
import { ecranSalles, blocsDe } from './salles.js';
import { sauvegarder, etat as etatSauv, chargerEtat } from './sauvegarde.js';
import { afficherReglages } from './reglages.js';

const ICO = {
  groupe: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a2.5 2.5 0 1 0 0-5M18 15c2 .5 3 2 3 5',
  coach: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  salle: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  sauve: 'M12 15V4M7 9l5-5 5 5M4 15v5h16v-5',
  recoit: 'M12 4v11M7 10l5 5 5-5M4 15v5h16v-5',
  reglages: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4'
};

/** @param {string} hex @param {number} a */
const rgba = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;

/**
 * @param {HTMLElement} racine
 * @param {{retour: () => void, effacer: () => Promise<void>}} o
 */
export async function afficherPlus(racine, o) {
  await chargerEtat();
  const ici = () => afficherPlus(racine, o);
  const P = T.plus;
  const salles = coffre.liste('salle');
  const nbBlocs = salles.reduce((n, s) => n + blocsDe(s.id).filter(b => !lire(b, 'archive', false)).length, 0);
  const jours = etatSauv.derniere ? Math.floor((Date.now() - etatSauv.derniere) / 86_400_000) : -1;
  const liensCoach = coffre.liste('lien').filter(l => l.carnet === proprietaire() && String(lire(l, 'role', '')) === 'coach' && !lire(l, 'fin', false)).length;
  /** @param {string} teinte @param {string} ico @param {string} titre @param {string} sous @param {() => void} f */
  const pastille = (teinte, ico, titre, sous, f) => h('button.pastille-menu', { style: `--t:${teinte};--tf:${rgba(teinte, .1)}`, on: { click: f } },
    h('span.rond', picto(ico, { taille: 24 })), h('b', titre), h('span.petit', sous));
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: o.retour } }, '‹'), h('h1.grand', P.titre)),
    h('div.contenu',
      h('div.pastilles',
        estCoach() && pastille('#7B5EA7', ICO.groupe, T.coach.mesGrimpeurs, P.grimpeurs(grimpeurs().length), () => ecranGrimpeurs(racine, ici)),
        pastille('#8A3E7A', ICO.coach, T.coach.monCoach, liensCoach ? P.coachs(liensCoach) : P.aucunCoach, () => ecranMonCoach(racine, ici)),
        pastille('#2470AE', ICO.salle, T.reglages.mesSalles, P.salles(salles.length, nbBlocs), () => ecranSalles(racine, ici)),
        pastille('#3B7C55', ICO.sauve, T.reglages.sauvegarde, jours < 0 ? P.jamais : P.ilYa(jours), () => sauvegarder(racine, ici)),
        pastille('#C08A2E', ICO.recoit, T.coach.recevoir, P.recevoirAide, () => recevoir(racine, ici)),
        pastille('#5B666E', ICO.reglages, T.reglages.titre, P.reglagesAide, () => afficherReglages(racine, { retour: ici, effacer: o.effacer }))))));
}
