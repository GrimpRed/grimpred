// Organisation 0.6.2 (D12 modifiée et détaillée, 9 au 13/12/2026) : barre flottante
// Mon profil · Évolution · ▶ · Programme · Outils. L'app s'ouvre sur Programme.
// ▶ est la seule entrée pour commencer une séance ; pendant une séance, il montre
// le chrono et y ramène. Le ⋯ en haut d'une page = les options de cette page.

import { h, afficher, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import { ongletProgramme, montrerSemaine, semaineCible, replierAujourdhui } from './seances.js';
import { ongletProgres } from './progres.js';
import { ongletProfil } from './profil.js';
import { ongletOutils } from './outils.js';
import { ICO } from './tuiles.js';
import { demarrerSeance, ecranSeance } from './seance.js';
import { ecranBilan } from './bilan.js';
import { seanceEnCours } from '../session.js';
import { quandOuvrirCarnet } from './coach.js';
import { duree, hm } from '../noyau/calculs.js';

/** @typedef {'profil'|'evolution'|'programme'|'outils'} Onglet */

/** Minuterie du chrono du bouton ▶ (une seule à la fois). */
let minuterie = 0;

/**
 * @param {HTMLElement} racine
 * @param {Onglet} [onglet]
 * @param {{verrouiller: () => void, effacer: () => Promise<void>}} [actions]
 */
export function afficherPrincipal(racine, onglet = 'programme', actions) {
  const aller = (/** @type {Onglet} */ o) => afficherPrincipal(racine, o, actions);
  const effacer = actions?.effacer ?? (async () => {});
  const nav = { retour: () => aller('programme'), bilan: (/** @type {string} */ id) => ecranBilan(racine, id, () => aller('programme')) };
  const ouvrirSeance = (/** @type {string} */ id) => ecranSeance(racine, id, nav);
  quandOuvrirCarnet(() => aller(onglet));
  if (onglet !== 'programme') replierAujourdhui();

  /** @type {Record<Onglet, () => HTMLElement[]>} */
  const vues = {
    profil: () => ongletProfil(racine, { revenir: () => aller('profil'), evolution: () => aller('evolution'), effacer }),
    evolution: () => ongletProgres(racine, { retour: () => aller('evolution'), journal: (l) => { montrerSemaine(l); aller('programme'); } }),
    programme: () => ongletProgramme(racine, { revenir: () => aller('programme'), ouvrirSeance, bilan: nav.bilan }),
    outils: () => ongletOutils(racine, { revenir: () => aller('outils'), effacer })
  };

  /** @param {Onglet} o @param {string} lib @param {string} ico */
  const bouton = (o, lib, ico) => h('button', { 'aria-current': o === onglet ? 'page' : undefined, 'data-onglet': o, on: { click: () => aller(o) } },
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

  afficher(racine, h('section.ecran', { 'data-onglet': onglet }, ...vues[onglet](),
    h('nav.onglets', { 'aria-label': 'Onglets' },
      bouton('profil', T.onglets.profil, ICO.profil),
      bouton('evolution', T.onglets.evolution, PICTOS.progres),
      h('span.place-centre', centre),
      bouton('programme', T.onglets.programme, PICTOS.seances),
      bouton('outils', T.onglets.outils, ICO.outils))));

  // Programme s'ouvre sur la semaine en cours (ou sur la semaine demandée par Évolution).
  if (onglet === 'programme') {
    const cible = semaineCible();
    const el = document.getElementById(cible ? `semaine-${cible}` : 'cette-semaine');
    const passe = document.querySelector('.semaine-fil.passee');
    if (el && (cible || passe)) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 150);
  }
}
