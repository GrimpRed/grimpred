// Mon profil (D12 modifiée, Q49, Q96 à Q101) : ce que le grimpeur déclare.
// En-tête (initiale, prénom, rôle, niveau en résumé), 4 grandes tuiles
// (Mes infos · Mon objectif · Mes jours · Mon coach / Mes grimpeurs),
// Mes salles en carte pleine largeur, ligne « Je suis coach ».
// Le coach qui a ouvert le carnet d'un grimpeur voit le profil de ce grimpeur (Q98).

import { h, afficher, panneau, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { changer, monCarnet, proprietaire, estMonCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { versSuivant } from '../noyau/progres.js';
import { joursHabituels } from '../noyau/assistant.js';
import { etatJalons, joursRestants } from '../noyau/plan.js';
import { grandeTuile, septJours, crayon, ICO } from './tuiles.js';
import { estCoach, grimpeurs, ecranGrimpeurs, ecranMonCoach, bandeau, grimpeurDe } from './coach.js';
import { objectifActif, jalonsDe, ecranObjectif, editeurObjectif } from './objectif.js';
import { ecranSalles, ficheSalle, nouvelleSalle as nouvelleSalleDepuis, disciplinesDe, COULEURS_SALLES } from './salles.js';
import { afficherReglages } from './reglages.js';

/** @typedef {import('../noyau/modele.js').Element} Element */

const P = T.profil;
const ACTS = /** @type {const} */ (['bloc', 'voie', 'maison', 'course']);
const profilDu = (/** @type {string} */ c) => coffre.liste('profil').find(p => p.carnet === c);

/**
 * Jours habituels (Q43, Q100) : ceux encodés, sinon devinés d'après les séances.
 * @param {string} carnet
 * @returns {{jours: string[][], devines: boolean}} lundi d'abord, jusqu'à 4 activités par jour
 */
export function joursDe(carnet) {
  const p = profilDu(carnet);
  /** @type {Record<string, string[]>|null} */
  const enc = p ? lire(p, 'jours', /** @type {Record<string, string[]>|null} */ (null)) : null;
  if (enc) return { jours: Array.from({ length: 7 }, (_, i) => enc[String(i)] ?? []), devines: false };
  const seances = coffre.liste('seance').filter(s => s.carnet === carnet);
  const d = joursHabituels(seances);
  return { jours: Array.from({ length: 7 }, (_, i) => d[String(i)] ? [String(d[String(i)])] : []), devines: true };
}

/**
 * Contenu de l'onglet Mon profil.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, evolution: () => void, effacer: () => Promise<void>}} nav
 * @returns {HTMLElement[]}
 */
export function ongletProfil(racine, nav) {
  const c = monCarnet();
  const moi = estMonCarnet();
  const p = profilDu(c);
  const g = moi ? undefined : grimpeurDe(c);
  const prenom = String((p && lire(p, 'prenom', '')) || (g && lire(g, 'prenom', '')) || '');
  const passages = coffre.liste('passage').filter(x => x.carnet === c);
  /** @type {Record<string, string>} */
  const dep = p ? lire(p, 'niveauDepart', {}) : {};
  const niveaux = /** @type {const} */ (['bloc', 'voie']).map(d => {
    const v = versSuivant(d, passages, coffre.trouver);
    const n = v.niveau ?? dep[d] ?? '';
    return n ? `${T.seance.activites[d]} ${n}` : '';
  }).filter(Boolean).join(' · ');
  const coach = moi && estCoach();

  const entete = h('section.entete-profil',
    h('span.initiale-profil', (prenom.trim()[0] ?? '•').toUpperCase()),
    h('span.corps',
      h('b.prenom', prenom || T.profil.titre),
      h('span.role', coach ? P.grimpeurCoach : P.grimpeur),
      niveaux && h('button.niveau-lien', { on: { click: nav.evolution } }, `${niveaux} ›`)));

  // Mes infos
  const disc = p ? String(lire(p, 'discipline', 'bloc')) : 'bloc';
  const nomDisc = disc === 'deux' ? P.lesDeux : T.seance.activites[/** @type {'bloc'|'voie'} */ (disc)] ?? '';
  const dsp = [dep.bloc && `départ bloc ${dep.bloc}`, dep.voie && `voie ${dep.voie}`].filter(Boolean).join(' · ');
  // Mon objectif
  const o = objectifActif();
  let objGrand = P.aFixer, objSous = '';
  if (o) {
    const ech = Number(lire(o, 'echeance', 0));
    objGrand = String(lire(o, 'titre', ''));
    const etats = etatJalons(jalonsDe(o), passages, coffre.trouver);
    const i = etats.findIndex(e => e.enCours);
    objSous = [ech ? `${new Date(ech).toLocaleDateString('fr-BE', { month: 'short', year: 'numeric' })}` : '', i >= 0 ? P.jalon(i + 1, etats.length) : ''].filter(Boolean).join(' · ');
    void joursRestants;
  }
  // Mes jours
  const j = joursDe(c);
  const nbJours = j.jours.filter(x => x.length).length;
  // Mon coach / Mes grimpeurs
  const liensCoach = coffre.liste('lien').filter(l => l.carnet === proprietaire() && String(lire(l, 'role', '')) === 'coach' && !lire(l, 'fin', false));
  const quatrieme = !moi ? null : coach
    ? grandeTuile({ teinte: 'var(--lisere)', ico: ICO.groupe, titre: T.coach.mesGrimpeurs, grand: P.nGrimpeurs(grimpeurs().length), onclick: () => ecranGrimpeurs(racine, nav.revenir), nom: 'grimpeurs' })
    : grandeTuile({
      teinte: 'var(--lisere)', ico: ICO.groupe, titre: liensCoach.length > 1 ? P.mesCoachs : T.coach.monCoach, nom: 'coach',
      grand: liensCoach.length > 1 ? P.nCoachs(liensCoach.length) : liensCoach.length ? String(lire(liensCoach[0], 'prenom', '')) : P.aucunCoach,
      sous: liensCoach.length === 1 && lire(liensCoach[0], 'dernierEnvoi', 0) ? P.envoyeIlYa('', Math.floor((Date.now() - Number(lire(liensCoach[0], 'dernierEnvoi', 0))) / 86_400_000)).replace(/^ · /, '') : '',
      onclick: () => ecranMonCoach(racine, nav.revenir)
    });

  const salles = coffre.liste('salle').filter(s => !lire(s, 'archive', false)).sort((a, b) => String(lire(a, 'nom')).localeCompare(String(lire(b, 'nom')), 'fr'));
  const toutes = coffre.liste('salle').sort((a, b) => String(lire(a, 'nom')).localeCompare(String(lire(b, 'nom')), 'fr'));
  const couleurDe = (/** @type {Element} */ s) => String(lire(s, 'couleurCarte', '')) || COULEURS_SALLES[toutes.indexOf(s) % COULEURS_SALLES.length];
  const carteSalles = h('section.carte.mes-salles',
    h('div.ligne-titre', h('b', P.mesSalles), h('button.btn.ajout.petit-btn', { 'aria-label': T.reglages.ajouterSalle, on: { click: () => nouvelleSalleDepuis(racine, nav.revenir) } }, '+')),
    salles.length === 0
      ? h('button.carte-lien', { on: { click: () => nouvelleSalleDepuis(racine, nav.revenir) } }, h('b', { style: 'flex:1' }, P.aucuneSalle), h('span.fleche', '›'))
      : h('div.mini-salles', ...salles.map(s => h('button.mini-salle', { style: `background:${couleurDe(s)}`, on: { click: () => ficheSalle(racine, s.id, nav.revenir) } },
        h('b', String(lire(s, 'nom', ''))),
        h('span.pilules', ...disciplinesDe(s).map(d => h('span.pilule', { class: d }, picto(PICTOS[d], { taille: 12, trait: 2.2 }), T.seance.activites[d])))))),
    salles.length > 0 && h('button.btn.tonal.petit-btn', { style: 'align-self:flex-start', on: { click: () => ecranSalles(racine, nav.revenir) } }, `${T.reglages.gererSalles} ›`));

  return [
    h('header.entete', h('h1.grand', P.titre)),
    h('div.contenu',
      bandeau(racine, nav.revenir),
      entete,
      h('div.grille-tuiles',
        grandeTuile({ teinte: 'var(--action)', ico: ICO.profil, titre: P.mesInfos, grand: nomDisc, sous: dsp, onclick: () => afficherReglages(racine, { retour: nav.revenir, effacer: nav.effacer }, 'infos'), nom: 'infos' }),
        grandeTuile({ teinte: 'var(--ocre-f)', ico: ICO.cible, titre: P.monObjectif, grand: objGrand, sous: objSous, onclick: () => o ? ecranObjectif(racine, nav.revenir) : editeurObjectif(racine, nav.revenir), nom: 'objectif' }),
        grandeTuile({ teinte: 'var(--voie)', ico: ICO.jours, titre: P.mesJours, grand: septJours(j.jours.map(x => x[0] ?? '')), sous: P.joursHabituels(nbJours), onclick: () => ecranJours(racine, nav.revenir), nom: 'jours' }),
        quatrieme),
      carteSalles,
      moi && h('div.lignes',
        h('button.ligne', { role: 'switch', 'aria-checked': String(coach), on: { click: async () => { const pp = profilDu(proprietaire()); if (pp) await changer(pp, { coach: !coach }); nav.revenir(); } } },
          h('span.lib', T.coach.jeSuisCoach, h('span.petit', T.coach.jeSuisCoachAide)), h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(coach) }))))
  ];
}

/**
 * Mes jours (Q43, Q100) : 7 lignes, jusqu'à 4 activités par jour ; devinés tant que rien n'est encodé.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function ecranJours(racine, retour) {
  const c = monCarnet();
  const ici = () => ecranJours(racine, retour);
  const p = profilDu(c);
  const { jours, devines } = joursDe(c);
  /** @param {string[][]} js */
  const garder = async (js) => { if (p) await changer(p, { jours: Object.fromEntries(js.map((x, i) => [String(i), x])) }); ici(); };
  /** @param {number} i */
  const choisir = (i) => panneau(P.joursNoms[i], fermer => {
    const choisis = new Set(jours[i]);
    const zone = h('div.boites', { style: 'grid-template-columns:repeat(2,1fr)' });
    const dessiner = () => zone.replaceChildren(
      h('button.boite', { 'aria-pressed': String(choisis.size === 0), style: 'min-height:52px', on: { click: () => { choisis.clear(); dessiner(); } } }, P.repos),
      ...ACTS.map(a => h('button.boite.activite', { class: a, 'aria-pressed': String(choisis.has(a)), style: 'min-height:52px',
        on: { click: () => { if (choisis.has(a)) choisis.delete(a); else if (choisis.size < 4) choisis.add(a); dessiner(); } } }, picto(PICTOS[a], { taille: 18 }), T.seance.activites[a])));
    dessiner();
    return [h('span.petit', P.jusqua4), zone,
      h('button.btn.principal', { on: { click: async () => { fermer(); const js = jours.map(x => [...x]); js[i] = ACTS.filter(a => choisis.has(a)); await garder(js); } } }, T.enregistrer)];
  });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', P.mesJours)),
    h('div.contenu',
      devines && h('div.rappel.ligne-devines', h('span', { style: 'flex:1' }, P.devines), h('button.btn.principal.petit-btn', { on: { click: () => garder(jours) } }, P.confirmer)),
      h('div.lignes', ...jours.map((acts, i) => h('button.ligne', { class: devines ? 'devine' : '', on: { click: () => choisir(i) } },
        h('span.lib', P.joursNoms[i]),
        h('span.val', ...(acts.length ? acts.map(a => h('span.pilule', { class: a }, picto(PICTOS[/** @type {'bloc'} */ (a)], { taille: 12, trait: 2.2 }), T.seance.activites[/** @type {'bloc'} */ (a)])) : [P.repos]), ' ›')))))));
}

void crayon;
