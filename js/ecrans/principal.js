// Organisation D12 (9/12/2026) : barre flottante Séances · ▶ · Évolution.
// Le bouton ▶ est la seule entrée pour commencer une séance ; pendant une
// séance, il montre le chrono et y ramène. ⋯ en haut de chaque onglet = Réglages.

import { h, afficher, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import { afficherReglages } from './reglages.js';
import { ongletSeances, montrerSemaine, semaineCible } from './seances.js';
import { ongletProgres } from './progres.js';
import { demarrerSeance, ecranSeance } from './seance.js';
import { ecranBilan } from './bilan.js';
import { seanceEnCours } from '../session.js';
import { quandOuvrirCarnet } from './coach.js';
import { duree, hm } from '../noyau/calculs.js';

/** @typedef {'seances'|'evolution'} Onglet */

/** Minuterie du chrono du bouton ▶ (une seule à la fois). */
let minuterie = 0;

/**
 * @param {HTMLElement} racine
 * @param {Onglet} [onglet]
 * @param {{verrouiller: () => void, effacer: () => Promise<void>}} [actions]
 */
export function afficherPrincipal(racine, onglet = 'seances', actions) {
  const aller = (/** @type {Onglet} */ o) => afficherPrincipal(racine, o, actions);
  const reglages = () => afficherReglages(racine, { retour: () => aller(onglet), effacer: actions?.effacer ?? (async () => {}) });
  const nav = { retour: () => aller('seances'), bilan: (/** @type {string} */ id) => ecranBilan(racine, id, () => aller('seances')) };
  const ouvrirSeance = (/** @type {string} */ id) => ecranSeance(racine, id, nav);
  quandOuvrirCarnet(() => aller('seances'));

  /** @type {Record<Onglet, () => HTMLElement[]>} */
  const vues = {
    seances: () => ongletSeances(racine, { revenir: () => aller('seances'), ouvrirSeance, bilan: nav.bilan, reglages }),
    evolution: () => ongletProgres(racine, { retour: () => aller('evolution'), journal: (l) => { montrerSemaine(l); aller('seances'); }, reglages })
  };

  /** @param {Onglet} o @param {string} lib @param {string} ico */
  const bouton = (o, lib, ico) => h('button', { 'aria-current': o === onglet ? 'page' : undefined, on: { click: () => aller(o) } },
    h('span.pastille', picto(ico, { taille: 22 })), lib);

  const enCours = seanceEnCours();
  clearInterval(minuterie);
  const chrono = enCours ? h('span.chrono-mini', hm(duree(enCours))) : null;
  if (enCours && chrono) minuterie = window.setInterval(() => {
    if (!chrono.isConnected) { clearInterval(minuterie); return; }
    chrono.textContent = hm(duree(enCours));
  }, 15000);
  const centre = h('button.bouton-grimper', {
    'aria-label': enCours ? T.onglets.reprendre(hm(duree(enCours))) : T.onglets.commencer,
    class: enCours ? 'en-cours' : '',
    on: { click: () => enCours ? ouvrirSeance(enCours.id) : demarrerSeance(s => ouvrirSeance(s.id)) }
  }, enCours ? chrono : picto(PICTOS.lancer, { taille: 28, plein: true, trait: 1.5 }));

  afficher(racine, h('section.ecran', ...vues[onglet](),
    h('nav.onglets', { 'aria-label': 'Onglets' },
      bouton('seances', T.onglets.seances, PICTOS.seances),
      h('span.place-centre', centre),
      bouton('evolution', T.onglets.evolution, PICTOS.progres))));

  // Séances s'ouvre sur la semaine en cours (ou sur la semaine demandée par Évolution).
  if (onglet === 'seances') {
    const cible = semaineCible();
    const el = document.getElementById(cible ? `semaine-${cible}` : 'aujourdhui-ancre');
    const passe = document.querySelector('.semaine-fil:not(.actuelle):not(.future)');
    if (el && (cible || passe)) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70);
  }
}
