// Organisation 0.6.2 (D12 modifiée et détaillée, 9 au 13/12/2026) : barre flottante
// Mon profil · Évolution · ▶ · Programme · Outils. L'app s'ouvre sur Programme.
// ▶ est la seule entrée pour commencer une séance ; pendant une séance, il montre
// le chrono et y ramène. Le ⋯ en haut d'une page = les options de cette page.

import { h, afficher, picto, PICTOS, amenerEnHaut } from './dom.js';
import { T } from '../textes.js';
import { ongletProgramme, montrerSemaine, semaineCible, aDefiler, replierAujourdhui } from './seances.js';
import { ongletEvolution } from './evolution.js';
import { ongletProfil } from './profil.js';
import { ongletOutils } from './outils.js';
import { ICO } from './tuiles.js';
import { demarrerSeance, ecranSeance } from './seance.js';
import { ecranBilan } from './bilan.js';
import { seanceEnCours, monCarnet, proprietaire } from '../session.js';
import { quandOuvrirCarnet, carnetVu, quitterCarnet } from './coach.js';
import { duree, hm } from '../noyau/calculs.js';
import { garderEveille } from '../adaptateurs/eveil.js';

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
  // 0.6.6 (Q142, Q143) : le carnet d'un grimpeur ne s'ouvre que par sa page, sur Programme ou
  // Évolution ; partout ailleurs, et après une séance de groupe, on revient à son propre carnet.
  quandOuvrirCarnet(o => aller(o));
  if (monCarnet() !== proprietaire() && (!carnetVu() || (onglet !== 'programme' && onglet !== 'evolution'))) quitterCarnet();
  const vu = carnetVu();
  if (onglet !== 'programme') replierAujourdhui();

  /** @type {Record<Onglet, () => HTMLElement[]>} */
  const vues = {
    profil: () => ongletProfil(racine, { revenir: () => aller('profil'), evolution: () => aller('evolution'), effacer }),
    evolution: () => ongletEvolution(racine, { retour: () => aller('evolution'), journal: (l) => { montrerSemaine(l); aller('programme'); } }),
    programme: () => ongletProgramme(racine, { revenir: () => aller('programme'), ouvrirSeance, bilan: nav.bilan }),
    outils: () => ongletOutils(racine, { revenir: () => aller('outils'), effacer })
  };

  /** @param {Onglet} o @param {string} lib @param {string} ico */
  const bouton = (o, lib, ico) => h('button', { 'aria-current': (vu ? o === 'profil' : o === onglet) ? 'page' : undefined, 'data-onglet': o, on: { click: () => { quitterCarnet(); aller(o); } } },
    h('span.pastille', picto(ico, { taille: 22 })), lib);

  const enCours = seanceEnCours();
  if (!enCours) garderEveille(false);   // Q148 : l'écran allumé, seulement pendant une séance
  clearInterval(minuterie);
  const chrono = enCours ? h('span.chrono-mini', hm(duree(enCours))) : null;
  if (enCours && chrono) minuterie = window.setInterval(() => {
    if (!chrono.isConnected) { clearInterval(minuterie); return; }
    chrono.textContent = hm(duree(enCours));
  }, 15000);
  const centre = h('button.bouton-grimper', {
    'aria-label': enCours ? T.onglets.reprendre(hm(duree(enCours))) : T.onglets.commencer,
    class: enCours ? 'en-cours' : '',
    on: { click: () => { if (enCours) { ouvrirSeance(enCours.id); return; } quitterCarnet(); demarrerSeance(s => ouvrirSeance(s.id)); } }
  }, enCours ? chrono : picto(PICTOS.lancer, { taille: 28, plein: true, trait: 1.5 }));

  afficher(racine, h('section.ecran', { 'data-onglet': onglet }, ...vues[onglet](),
    h('nav.onglets', { 'aria-label': 'Onglets' },
      bouton('profil', T.onglets.profil, ICO.profil),
      bouton('evolution', T.onglets.evolution, PICTOS.progres),
      h('span.place-centre', centre),
      bouton('programme', T.onglets.programme, PICTOS.seances),
      bouton('outils', T.onglets.outils, ICO.outils))));

  // Programme s'ouvre en haut (remarque du 14/12) ; sur la semaine demandée par Évolution ;
  // et ce qu'on vient de déplier remonte en haut de l'écran.
  if (onglet === 'programme') {
    const cible = semaineCible();
    const d = aDefiler();
    const el = document.getElementById(cible ? `semaine-${cible}` : d);
    if (el && (cible || d)) amenerEnHaut(el);
  }
}
