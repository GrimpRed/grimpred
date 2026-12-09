// Les quatre onglets (organisation A, Q19) : Aujourd'hui · Journal · Progrès · Salles.
// Aujourd'hui : rappels, ma semaine, mon niveau, Commencer (ou Reprendre).

import { h, afficher, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import { afficherReglages } from './reglages.js';
import { ongletSalles } from './salles.js';
import { ongletJournal, montrerSemaine, seancePassee } from './journal.js';
import { carteDuJour, ecranProgramme } from './programme.js';
import { seanceDe } from '../noyau/plan.js';
import { ongletProgres } from './progres.js';
import { demarrerSeance, ecranSeance } from './seance.js';
import { ecranBilan } from './bilan.js';
import * as coffre from '../stockage/coffre.js';
import { monCarnet, seanceEnCours, ajouter } from '../session.js';
import { lire } from '../noyau/modele.js';
import { duree, hm, lundi, niveauConsolide, JOUR } from '../noyau/calculs.js';
import { lignesRappel } from './sauvegarde.js';

/** @typedef {'aujourdhui'|'journal'|'progres'|'salles'} Onglet */
/** @typedef {import('../noyau/modele.js').Element} Element */

/**
 * @param {HTMLElement} racine
 * @param {Onglet} [onglet]
 * @param {{verrouiller: () => void, effacer: () => Promise<void>}} [actions]
 */
export function afficherPrincipal(racine, onglet = 'aujourdhui', actions) {
  const aller = (/** @type {Onglet} */ o) => afficherPrincipal(racine, o, actions);
  const options = () => afficherReglages(racine, { retour: () => aller(onglet), effacer: actions?.effacer ?? (async () => {}) });
  const nav = { retour: () => aller('aujourdhui'), bilan: (/** @type {string} */ id) => ecranBilan(racine, id, () => aller('aujourdhui')) };
  const ouvrirSeance = (/** @type {string} */ id) => ecranSeance(racine, id, nav);

  /** @type {Record<Onglet, () => HTMLElement[]>} */
  const vues = {
    aujourdhui: () => vueAujourdhui(racine, options, ouvrirSeance, nav.bilan, () => aller('aujourdhui')),
    journal: () => ongletJournal(racine, () => aller('journal')),
    progres: () => ongletProgres(racine, { retour: () => aller('progres'), journal: (l) => { montrerSemaine(l); aller('journal'); } }),
    salles: () => ongletSalles(racine, () => aller('salles'))
  };

  /** @param {Onglet} o @param {string} lib @param {string} ico */
  const bouton = (o, lib, ico) => h('button', { 'aria-current': o === onglet ? 'page' : undefined, on: { click: () => aller(o) } },
    h('span.pastille', picto(ico, { taille: 22 })), lib);

  afficher(racine, h('section.ecran', ...vues[onglet](),
    h('nav.onglets', { 'aria-label': 'Onglets' },
      bouton('aujourdhui', T.onglets.aujourdhui, PICTOS.aujourdhui),
      bouton('journal', T.onglets.journal, PICTOS.journal),
      bouton('progres', T.onglets.progres, PICTOS.progres),
      bouton('salles', T.onglets.salles, PICTOS.salles))));
}

/**
 * @param {HTMLElement} racine
 * @param {() => void} options
 * @param {(id: string) => void} ouvrirSeance
 * @param {(id: string) => void} ouvrirBilan
 * @param {() => void} revenir
 * @returns {HTMLElement[]}
 */
function vueAujourdhui(racine, options, ouvrirSeance, ouvrirBilan, revenir) {
  const A = T.aujourdhui;
  const moi = monCarnet();
  const seances = coffre.liste('seance').filter(s => s.carnet === moi);
  const enCours = seanceEnCours();
  // rappels : bilans à compléter
  const aCompleter = seances.filter(s => lire(s, 'fin', 0) && !lire(s, 'bilanFait', false)).sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)));
  // semaine
  const l = lundi(Date.now());
  const cetteSemaine = seances.filter(s => Number(lire(s, 'debut', 0)) >= l);
  const total = cetteSemaine.reduce((t, s) => t + duree(s), 0);
  const aujourdhuiIdx = Math.floor((Date.now() - l) / JOUR);
  const jours = A.jours.map((lib, i) => {
    const s = cetteSemaine.filter(x => Math.floor((Number(lire(x, 'debut', 0)) - l) / JOUR) === i)[0];
    const act = s ? String(lire(s, 'activite', '')) : '';
    return h('div.jour', { class: i === aujourdhuiIdx ? 'aujourdhui' : '' },
      h('span.case', { class: act, 'aria-label': act ? T.seance.activites[/** @type {keyof typeof T.seance.activites} */ (act)] : undefined }, act ? picto(PICTOS[/** @type {keyof typeof PICTOS} */ (act)], { taille: 16, trait: 2.2 }) : ''),
      lib);
  });
  // niveau
  const passages = coffre.liste('passage').filter(p => p.carnet === moi);
  const profil = coffre.liste('profil').find(p => p.carnet === moi);
  /** @type {Record<string, string>} */
  const depart = profil ? lire(profil, 'niveauDepart', {}) : {};
  const niveaux = /** @type {const} */ (['bloc', 'voie']).map(d => {
    const n = niveauConsolide(d, passages, coffre.trouver);
    const v = n ?? depart[d] ?? '';
    return h('div', h('span.pilule', { class: d, style: 'align-self:flex-start' }, T.seance.activites[d]),
      v ? h('b.grand-chiffre', v) : h('span.petit', A.pasEncore),
      v && h('span.petit', n ? A.consolide : A.depart));
  });

  // douleur d'hier : redemandée sur une ligne (8/12/2026), ignorée elle disparaît le lendemain
  const minuit = new Date(); minuit.setHours(0, 0, 0, 0);
  const douleurs = coffre.liste('douleur').filter(d => d.carnet === moi);
  const suivies = new Set(douleurs.map(d => String(lire(d, 'suiviDe', ''))));
  const hier = douleurs.find(d => { const t = Number(lire(d, 'heure', 0)); return t >= minuit.getTime() - JOUR && t < minuit.getTime() && !suivies.has(d.id) && !lire(d, 'suiviDe', ''); });
  const ligneDouleur = hier && (() => {
    const zone = T.seance.zones[/** @type {keyof typeof T.seance.zones} */ (lire(hier, 'zone', 'autre'))];
    const cote = String(lire(hier, 'cote', '')) === 'deux' ? '' : ` ${T.seance.cotes[/** @type {keyof typeof T.seance.cotes} */ (lire(hier, 'cote', 'gauche'))].toLowerCase()}`;
    /** @param {number} i @param {boolean} passee */
    const repondre = async (i, passee) => { await ajouter('douleur', { suiviDe: hier.id, zone: lire(hier, 'zone', ''), cote: lire(hier, 'cote', ''), intensite: i, passee, heure: Date.now(), seance: '' }); revenir(); };
    return h('div.rappel', { style: 'padding:12px;gap:10px' },
      h('div', { style: 'display:flex;align-items:center;gap:8px' }, picto(PICTOS.douleur, { taille: 18, trait: 2.6 }), h('b', { style: 'flex:1' }, A.encoreMal(zone + cote)), h('span.petit', A.hier(Number(lire(hier, 'intensite', 0))))),
      h('div.boites', { role: 'group', 'aria-label': A.encoreMal(zone + cote), style: 'grid-template-columns:repeat(11,1fr);gap:3px' }, ...Array.from({ length: 11 }, (_, i) => h('button.boite', { style: 'padding:0;min-height:36px;font-size:13px', on: { click: () => repondre(i, false) } }, String(i)))),
      h('button.btn.moyen', { on: { click: () => repondre(0, true) } }, A.passee));
  })();

  /** @returns {void} */
  const programme = () => ecranProgramme(racine, revenir, id => seancePassee(racine, id, programme));
  const dateCourte = (/** @type {Element} */ s) => new Date(Number(lire(s, 'debut', 0))).toLocaleDateString('fr-BE', { weekday: 'long' });
  return [
    h('header.entete', h('h1.grand', A.titre), h('button.icone', { 'aria-label': T.reglages.titre, on: { click: options } }, '⋯')),
    h('div.contenu',
      ligneDouleur,
      ...lignesRappel(racine, revenir),
      aCompleter.length > 0 && h('button.carte-lien.rappel-ligne', { on: { click: () => ouvrirBilan(aCompleter[0].id) } },
        picto(PICTOS.alerte, { taille: 18 }), h('b', { style: 'flex:1' }, A.aRegler(aCompleter.length)), h('span.petit', A.bilanDe(dateCourte(aCompleter[0])))),
      carteDuJour(p => { const s = seanceDe(p, coffre.liste('seance')); if (s && !lire(s, 'fin', 0)) ouvrirSeance(s.id); else demarrerSeance(x => ouvrirSeance(x.id), p); }, programme)
        ?? h('button.carte-lien', { on: { click: programme } }, picto(PICTOS.journal, { taille: 20 }), h('span.corps', h('b', T.plan.titre), h('span.petit', T.plan.aucun)), h('span.fleche', '›')),
      h('section.carte', h('h2', A.semaine, h('span.petit', A.semaineResume(cetteSemaine.length, hm(total)))), h('div.semaine', ...jours)),
      h('section.carte', h('h2', A.niveau), h('div.niveaux', ...niveaux))),
    h('div.commencer', h('button.btn.principal', { on: { click: () => enCours ? ouvrirSeance(enCours.id) : demarrerSeance(s => ouvrirSeance(s.id)) } }, enCours ? A.reprendre : A.commencer))
  ];
}
