// Programme (D12 modifiée et détaillée, Q42, Q50 à Q66, Q125) : une ligne du temps
// qui s'ouvre sur la semaine en cours. En tête : filtre Semaines · Mois, carte
// « Aujourd'hui » (toujours repliée en arrivant), carte du bloc en cours.
// Passé au-dessus, prévu en dessous ; semaine en cours dépliée, les autres repliées.
// Les semaines se nomment « Bloc 1 · S5/8 » (ou « Hors bloc ») ; le numéro de
// semaine ne sert que dans les calendriers.

import { h, afficher, panneau, picto, PICTOS, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, seanceEnCours, proprietaire, supprimer } from '../session.js';
import { lire } from '../noyau/modele.js';
import { duree, hm, lundi, JOUR } from '../noyau/calculs.js';
import { statut, etapesDe, duJour, avancementCritere, etatJalons, dureeHabituelle, prevuesActives } from '../noyau/plan.js';
import { etatCycle, NOMS_PHASE, fichesCitees } from '../noyau/assistant.js';
import { seancePassee, nouvelleSeancePassee } from './journal.js';
import { nouveauPassage } from './passage.js';
import { ecranMesures, rappelMesuresDu } from './mesures.js';
import { carteMot, motDe, ecrireMot, peutEcrire } from './motcoach.js';
import { infoCalcul } from './aide.js';
import { prevues, editeurPrevue } from './programme.js';
import { cycles, prevuesDuCycle, assistant, enregistrerModele } from './assistant.js';
import { ecranFiche } from './bibliotheque.js';
import { lignesRappel } from './sauvegarde.js';
import { enteteCarnet, estCoach, grimpeurs, liens, preparerEnvoi, carnetVu, carnetSansApp, pageDuCarnet, entrerCarnet, quitterCarnet } from './coach.js';
import { objectifActif, jalonsDe, editeurObjectif } from './objectif.js';
import { passagesDe, bilansDuGroupe, demarrerSeance } from './seance.js';
import { INCLINAISONS } from '../noyau/echelles.js';
import { nomCourt } from '../noyau/personne.js';
import { carteT } from './tuiles.js';
import { nouvelleSalle } from './salles.js';
import { joursDe } from './profil.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {'bloc'|'voie'|'maison'|'course'} Activite */

const G = T.prog;
const S = T.seances;
/** État de l'écran (gardé entre deux affichages). */
const etat = {
  /** @type {Vue} */ vue: 'semaine', /** @type {Vue} */ vueCarnet: 'bloc', mois: 0, jour: 0,
  rappelsOuverts: false, moisDemande: false, journal: 40, semaineCoach: 0,
  /** @type {'grimpeurs'|'moi'} */ coach: 'grimpeurs',
  /** séance prévue en cours de déplacement (appui long, vue Mois) @type {string} */ deplacer: ''
};
/** Plus rien à faire remonter (0.7.2 : plus de semaines dépliées). */
export function aDefiler() { return ''; }

/** Ouvre Programme sur le mois d'une semaine (depuis Évolution), ce lundi choisi. @param {number} l lundi */
export function montrerSemaine(l) {
  if (etat.moisDemande) { etat.moisDemande = false; return; }
  const m = new Date(l), n = new Date();
  etat.vue = 'mois'; etat.mois = (m.getFullYear() - n.getFullYear()) * 12 + m.getMonth() - n.getMonth(); etat.jour = new Date(l).setHours(0, 0, 0, 0);
}
/** Ouvre Programme sur la vue Mois (depuis Évolution › Historique, Q93). @param {number} decalage mois par rapport au mois en cours */
export function montrerMois(decalage) { etat.vue = 'mois'; etat.mois = decalage; etat.jour = 0; etat.moisDemande = true; }
/** La semaine à montrer en ouvrant l'écran (0.7.2 : toujours la vue choisie). */
export function semaineCible() { return 0; }
/** En quittant Programme, les rappels se replient. */
export function replierAujourdhui() { etat.rappelsOuverts = false; }

/** @param {number} t @param {Intl.DateTimeFormatOptions} o */
const date = (t, o) => new Date(t).toLocaleDateString('fr-BE', o);
const nomAct = (/** @type {string} */ a) => T.seance.activites[/** @type {Activite} */ (a)] ?? a;
const pilule = (/** @type {string} */ a) => h('span.pilule', { class: a }, picto(PICTOS[/** @type {Activite} */ (a)] ?? PICTOS.bloc, { taille: 12, trait: 2.2 }), nomAct(a));

/** Numéro de semaine ISO (calendriers seulement). @param {number} t */
export function numeroSemaine(t) {
  const d = new Date(t); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
  const j4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d.getTime() - j4.getTime()) / JOUR - 3 + (j4.getDay() + 6) % 7) / 7);
}

/** Les blocs du carnet, du plus ancien au plus récent. */
export const blocsTries = () => cycles().sort((a, b) => Number(lire(a, 'debut', 0)) - Number(lire(b, 'debut', 0)));
const finDe = (/** @type {Element} */ c) => lundi(Number(lire(c, 'debut', 0))) + Number(lire(c, 'semaines', 0)) * 7 * JOUR;

/**
 * Le bloc d'une semaine, sa semaine et sa phase.
 * @param {number} l lundi
 * @returns {{cycle: Element, n: number, k: number, s: number, phase: string}|null}
 */
export function blocDeLaSemaine(l) {
  const bs = blocsTries();
  for (let i = bs.length - 1; i >= 0; i--) {
    const c = bs[i];
    const d = lundi(Number(lire(c, 'debut', 0)));
    if (l >= d && l < finDe(c)) {
      const k = Math.round((l - d) / (7 * JOUR));
      /** @type {string[]} */
      const ph = lire(c, 'phases', []);
      return { cycle: c, n: i + 1, k: k + 1, s: Number(lire(c, 'semaines', 0)), phase: ph[k] ?? '' };
    }
  }
  return null;
}

/** Le bloc en cours, sinon le prochain, sinon le dernier. */
export function blocCourant() {
  const bs = blocsTries();
  const l = lundi(Date.now());
  return bs.find(c => lundi(Number(lire(c, 'debut', 0))) <= l && finDe(c) > l) ?? bs.find(c => lundi(Number(lire(c, 'debut', 0))) > l) ?? bs.at(-1);
}

const phaseNom = (/** @type {string} */ p) => NOMS_PHASE[/** @type {keyof typeof NOMS_PHASE} */ (p)] ?? p;

/**
 * Une séance sur la ligne : rond plein (faite), vide (prévue) ou gris (sautée).
 * @param {{act: string, titre: string, sous: string, etat: 'fait'|'prevu'|'saute', ouvrir: () => void}} o
 */
function ligneSeance(o) {
  return h('button.ligne-seance', { class: o.etat, on: { click: o.ouvrir } },
    h('span.rond-act', { class: `${o.act} ${o.etat}` }),
    h('span.corps', h('span.titre-ligne', pilule(o.act), o.titre !== nomAct(o.act) && h('b', o.titre)), h('span.petit', o.sous)),
    h('span.fleche', '›'));
}

/** Titre d'une séance faite : celui de la séance prévue suivie, sinon l'activité. @param {Element} s */
export function titreSeance(s) {
  const p = lire(s, 'prevue', '') ? coffre.trouver(String(lire(s, 'prevue', ''))) : undefined;
  return p ? String(lire(p, 'titre', '')) || nomAct(String(lire(s, 'activite', 'bloc'))) : nomAct(String(lire(s, 'activite', 'bloc')));
}

/**
 * Contenu de l'onglet Programme (0.7.2, Q184 à Q186, toile page 16) :
 * Semaine · Mois · Bloc · Journal sur une ligne (G8) ; le coach commence par le planning
 * de ses grimpeurs (W4) ; dans le carnet d'un grimpeur, « À faire pour … » en tête (W2).
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, ouvrirSeance: (id: string) => void, bilan: (id: string) => void}} nav
 * @returns {HTMLElement[]}
 */
export function ongletProgramme(racine, nav) {
  const moi = monCarnet();
  const toutes = coffre.liste('seance').filter(s => s.carnet === moi);
  const faites = toutes.filter(s => lire(s, 'fin', 0));
  const ps = prevues();
  const ici = nav.revenir;
  const chezUnGrimpeur = !!carnetVu();

  // le coach : le planning de ses grimpeurs d'abord (Q185)
  // sans grimpeur, le coach voit directement son propre Programme
  const coach = !chezUnGrimpeur && estCoach() && grimpeurs().some(g => String(lire(g, 'carnetId', '')));
  const segCoach = coach ? h('div.segments', { role: 'group', 'aria-label': G.mesGrimpeurs },
    h('button', { 'aria-pressed': String(etat.coach === 'grimpeurs'), on: { click: () => { etat.coach = 'grimpeurs'; ici(); } } }, G.mesGrimpeurs),
    h('button', { 'aria-pressed': String(etat.coach === 'moi'), on: { click: () => { etat.coach = 'moi'; ici(); } } }, G.moi)) : null;
  if (coach && etat.coach === 'grimpeurs')
    return [enteteCarnet(racine, ici, G.titre, () => menuProgramme(racine, ici)), h('div.contenu', segCoach, ...rappelsDuJour(racine, nav, { faites }), ...planningCoach(racine, nav))];

  const ouvrirFaite = (/** @type {Element} */ s) => () => seancePassee(racine, s.id, ici);
  const ouvrirPrevue = (/** @type {Element} */ p) => () => fichePrevue(racine, p.id, ici);
  /** @param {Element} s */
  const ligneFaite = (s) => {
    const act = String(lire(s, 'activite', 'bloc'));
    const n = passagesDe(s.id).length;
    const sous = [date(Number(lire(s, 'debut', 0)), { weekday: 'short', day: 'numeric' }), hm(duree(s)), (act === 'bloc' || act === 'voie') && n ? T.journal.nbPassages(n, passagesDe(s.id).filter(p => lire(p, 'resultat') === 'ok').length) : '', !lire(s, 'bilanFait', false) ? T.journal.aCompleter : ''].filter(Boolean).join(' · ');
    return ligneSeance({ act, titre: titreSeance(s), sous, etat: 'fait', ouvrir: ouvrirFaite(s) });
  };
  /** @param {Element} p */
  const lignePrevue = (p) => {
    const st = statut(p, toutes);
    const salle = coffre.trouver(String(lire(p, 'salle', '')));
    const sous = [st === 'aujourdhui' ? S.aujourdhui.toLowerCase() : date(Number(lire(p, 'jour', 0)), { weekday: 'short', day: 'numeric' }), salle ? String(lire(salle, 'nom', '')) : '', st === 'sautee' ? G.sautee : ''].filter(Boolean).join(' · ');
    return ligneSeance({ act: String(lire(p, 'activite', 'bloc')), titre: String(lire(p, 'titre', '')) || nomAct(String(lire(p, 'activite', 'bloc'))), sous, etat: st === 'sautee' ? 'saute' : 'prevu', ouvrir: ouvrirPrevue(p) });
  };
  /** Les séances d'une période, dans l'ordre des jours. @param {number} de @param {number} a */
  const lignesEntre = (de, a) => {
    const f = faites.filter(s => { const t = Number(lire(s, 'debut', 0)); return t >= de && t < a; });
    const aFaire = ps.filter(p => { const t = Number(lire(p, 'jour', 0)); const st = statut(p, toutes); return t >= de && t < a && st !== 'faite' && st !== 'en-cours'; });
    return [...f.map(s => ({ t: Number(lire(s, 'debut', 0)), el: ligneFaite(s) })), ...aFaire.map(p => ({ t: Number(lire(p, 'jour', 0)) + 1, el: lignePrevue(p) }))]
      .sort((x, y) => x.t - y.t).map(x => x.el);
  };
  const d = { toutes, faites, ps, lignesEntre };

  const vue = chezUnGrimpeur ? etat.vueCarnet : etat.vue;
  const choisirVue = (/** @type {Vue} */ v) => { if (chezUnGrimpeur) etat.vueCarnet = v; else etat.vue = v; if (v === 'mois') { etat.mois = 0; etat.jour = 0; } ici(); };
  const segment = h('div.segments.seg-programme', { role: 'group', 'aria-label': G.titre },
    ...(/** @type {Vue[]} */ (['semaine', 'mois', 'bloc', 'journal'])).map(v => h('button', { 'aria-pressed': String(vue === v), on: { click: () => choisirVue(v) } }, G.vues[v])));
  const tete = enteteCarnet(racine, ici, G.titre, () => menuProgramme(racine, ici));
  const aFaire = chezUnGrimpeur ? aFairePour(racine, ici, d) : null;
  const en = (/** @type {Array<Node|null|false|undefined>} */ ...x) => [tete, h('div.contenu.programme', segCoach, segment, aFaire, ...x)];

  if (vue === 'mois') {
    // Q184 (remarque de Red) : le jour choisi garde le style « Aujourd'hui » de la vue Semaine
    const auj = new Date().setHours(0, 0, 0, 0);
    return en(...vueMois(racine, ici, d, (jour) => jour === auj && !chezUnGrimpeur ? [carteDuJour(racine, nav, d), ...rappelsDuJour(racine, nav, d)] : null), frise(racine, ici, chezUnGrimpeur));
  }
  if (vue === 'bloc') return en(...vueBloc(racine, ici, d, chezUnGrimpeur));
  if (vue === 'journal') return en(...vueJournal(racine, nav, d, ligneFaite));

  // ---------- Semaine (W1) ----------
  const l0 = lundi(Date.now());
  const bc = blocCourant();
  const cette = [...faites.filter(s => lundi(Number(lire(s, 'debut', 0))) === l0).map(s => ({ t: Number(lire(s, 'debut', 0)), el: ligneJour(racine, ici, { seance: s }) })),
    ...ps.filter(p => lundi(Number(lire(p, 'jour', 0))) === l0 && !['faite', 'en-cours'].includes(statut(p, toutes))).map(p => ({ t: Number(lire(p, 'jour', 0)) + 1, el: ligneJour(racine, ici, { prevue: p, toutes }) }))]
    .sort((x, y) => x.t - y.t).map(x => x.el);
  const duLundi = ps.filter(p => lundi(Number(lire(p, 'jour', 0))) === l0);
  const nFaites = faites.filter(s => lundi(Number(lire(s, 'debut', 0))) === l0).length;
  const aCompleter = faites.filter(s => !lire(s, 'bilanFait', false) && !lire(s, 'groupe', '')).length;
  return en(
    !chezUnGrimpeur && cartePourCommencer(racine, ici),
    !chezUnGrimpeur && carteDuJour(racine, nav, d),
    ...(!chezUnGrimpeur ? rappelsDuJour(racine, nav, d) : []),
    bandeSemaine(racine, ici, d, l0),
    bc ? carteBloc(racine, bc, ici, toutes, { coach: chezUnGrimpeur }) : h('button.carte-lien.pointilles', { on: { click: () => assistant(racine, ici, ici) } }, h('b', { style: 'flex:1' }, G.rienDePrevu), h('span.fleche', '›')),
    h('section.carte.carte-semaine',
      h('span.evo-tete', h('b', G.cetteSemaine), h('span.petit', duLundi.length ? G.faitesEtPrevues(nFaites, duLundi.filter(p => statut(p, toutes) !== 'faite').length) : G.nSeances(nFaites))),
      ...(cette.length ? cette : [h('span.petit', G.rienCetteSemaine)])),
    bc && carteEnsuite(racine, ici, bc, ps, toutes),
    h('button.carte-lien.carte-journal', { on: { click: () => choisirVue('journal') } }, h('b', { style: 'flex:1' }, G.journal), h('span.petit', G.journalResume(faites.length, aCompleter)), h('span.fleche', '›')));
}

/** @typedef {'semaine'|'mois'|'bloc'|'journal'} Vue */

/** Une durée lisible : « 1 h 30 », « 40 min ». @param {number} ms */
const duree2 = (ms) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`; };

/**
 * La séance du jour en carte nuit (W1) : la séance prévue ouverte (étapes, ▶ Commencer, Plan B),
 * la séance en cours, ou « Repos » et la prochaine.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, ouvrirSeance: (id: string) => void, bilan: (id: string) => void}} nav
 * @param {{toutes: Element[], faites: Element[], ps: Element[]}} d
 */
function carteDuJour(racine, nav, d) {
  const ici = nav.revenir;
  const enCours = seanceEnCours();
  const { aujourdhui, ensuite } = duJour(d.ps, d.toutes);
  const p = aujourdhui.find(x => statut(x, d.toutes) !== 'en-cours');
  const titreJour = G.aujourdhuiJour(date(Date.now(), { weekday: 'long', day: 'numeric' }));
  const prochaine = ensuite ? G.prochaineLe(date(Number(lire(ensuite, 'jour', 0)), { weekday: 'long', day: 'numeric' }), String(lire(ensuite, 'titre', '')) || nomAct(String(lire(ensuite, 'activite', '')))) : '';
  if (enCours) {
    const act = String(lire(enCours, 'activite', 'bloc'));
    return h('section.carte-du-jour',
      h('span.tete-jour', h('span.sur', titreJour), h('span.pilule-contour', { class: act }, nomAct(act))),
      h('b.titre-jour', titreSeance(enCours)),
      h('span.sous-jour', G.enCoursDepuis(hm(duree(enCours)))),
      h('div.boutons-jour', h('button.btn.commencer', { on: { click: () => nav.ouvrirSeance(enCours.id) } }, picto(PICTOS.lancer, { taille: 18, plein: true, trait: 1.5 }), G.reprendre)));
  }
  if (p) {
    const act = String(lire(p, 'activite', 'bloc'));
    const salle = coffre.trouver(String(lire(p, 'salle', '')));
    const etapes = etapesDe(p);
    const dh = dureeHabituelle(d.toutes, act);
    const planB = String(lire(p, 'planB', ''));
    return h('section.carte-du-jour',
      h('button.zone-jour', { on: { click: () => fichePrevue(racine, p.id, ici) } },
        h('span.tete-jour', h('span.sur', titreJour), h('span.pilule-contour', { class: act }, nomAct(act))),
        h('b.titre-jour', String(lire(p, 'titre', '')) || nomAct(act)),
        h('span.sous-jour', [salle ? String(lire(salle, 'nom', '')) : '', dh ? G.environ(duree2(dh)) : '', etapes.length ? G.nEtapesCourt(etapes.length) : ''].filter(Boolean).join(' · ')),
        etapes.length > 0 && h('ol.etapes-jour', ...etapes.slice(0, 3).map(e => h('li', e))),
        etapes.length > 3 && h('span.sous-jour', G.plusEtapes(etapes.length - 3))),
      h('div.boutons-jour',
        h('button.btn.commencer', { on: { click: () => demarrerSeance(s => nav.ouvrirSeance(s.id), p) } }, picto(PICTOS.lancer, { taille: 18, plein: true, trait: 1.5 }), G.commencer),
        planB && h('button.btn.plan-b', { on: { click: () => panneau(G.planB, () => [h('p', { style: 'margin:0;line-height:1.45' }, planB)]) } }, G.planB)));
  }
  const minuit = new Date().setHours(0, 0, 0, 0);
  const faitesAuj = d.faites.filter(x => Number(lire(x, 'debut', 0)) >= minuit);
  return h('section.carte-du-jour.calme',
    h('span.tete-jour', h('span.sur', titreJour)),
    h('b.titre-jour', faitesAuj.length ? G.faitesAujourdhui(faitesAuj.length) : G.reposDuJour),
    prochaine && h('span.sous-jour', prochaine));
}

/**
 * Les rappels du jour (bilan, douleur d'hier, fin de bloc, suivi, mesures), repliés sur une ligne.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, ouvrirSeance: (id: string) => void, bilan: (id: string) => void}} nav
 * @param {{faites: Element[]}} d
 * @returns {HTMLElement[]}
 */
function rappelsDuJour(racine, nav, d) {
  const ici = nav.revenir;
  const jourCourt = (/** @type {number} */ t) => date(t, { weekday: 'long' });
  const aCompleter = d.faites.filter(s => !lire(s, 'bilanFait', false) && !lire(s, 'groupe', '')).sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)));
  const bc = blocCourant();
  const finBloc = bc ? Math.ceil((finDe(bc) - Date.now()) / JOUR) : 99;
  const rappels = /** @type {HTMLElement[]} */ ([
    ligneDouleurHier(ici),
    ...lignesRappel(racine, ici),
    aCompleter.length > 0 && h('button.ligne', { on: { click: () => nav.bilan(aCompleter[0].id) } }, h('span.lib', G.bilanA(jourCourt(Number(lire(aCompleter[0], 'debut', 0))))), h('span.val', '›')),
    bc && finBloc >= 0 && finBloc <= 7 && h('button.ligne', { on: { click: () => assistant(racine, ici, ici) } }, h('span.lib', G.finBloc(finBloc)), h('span.val', `${G.construireSuivant} ›`)),
    ...rappelsSuivi(racine, ici),
    rappelMesuresDu() && h('button.ligne', { on: { click: () => ecranMesures(racine, ici) } }, h('span.lib', T.mesures.rappelLigne), h('span.val', '›')),
    ...[...new Set(coffre.liste('seance').filter(s => lire(s, 'groupe', '') && lire(s, 'fin', 0) && !lire(s, 'bilanFait', false)).map(s => String(lire(s, 'groupe', ''))))].slice(0, 1).map(g =>
      h('button.ligne', { on: { click: () => bilansDuGroupe(racine, g, { retour: ici, bilan: nav.bilan }) } }, h('span.lib', T.coach.bilanGroupeACompleter), h('span.val', '›')))
  ].filter(x => x instanceof Node));
  if (!rappels.length) return [];
  return [h('section.rappel.carte-rappels',
    h('button.ligne-rappels', { 'aria-expanded': String(etat.rappelsOuverts), on: { click: () => { etat.rappelsOuverts = !etat.rappelsOuverts; ici(); } } },
      h('b', { style: 'flex:1' }, G.rappels(rappels.length)), h('span.fleche', etat.rappelsOuverts ? '▾' : '▸')),
    etat.rappelsOuverts && h('div.rappels-liste', ...rappels))];
}

/**
 * Les 7 jours de la semaine (W1) : aujourd'hui en nuit ; un point par jour,
 * plein = fait, rond = prévu, gris = sauté. Toucher un jour ouvre sa séance.
 * @param {HTMLElement} racine @param {() => void} ici @param {{toutes: Element[], faites: Element[], ps: Element[]}} d @param {number} l lundi
 */
function bandeSemaine(racine, ici, d, l) {
  const auj = new Date().setHours(0, 0, 0, 0);
  return h('div.bande-semaine', ...T.aujourdhui.jours.map((lettre, i) => {
    const t = new Date(l + i * JOUR + 3 * 3600000); t.setHours(0, 0, 0, 0);
    const de = t.getTime(), a = de + JOUR;
    const f = d.faites.filter(s => { const x = Number(lire(s, 'debut', 0)); return x >= de && x < a; });
    const p = d.ps.filter(x => { const y = Number(lire(x, 'jour', 0)); return y >= de && y < a && !['faite', 'en-cours'].includes(statut(x, d.toutes)); });
    const points = [...f.map(s => ({ a: String(lire(s, 'activite', '')), e: 'fait' })), ...p.map(x => ({ a: String(lire(x, 'activite', '')), e: statut(x, d.toutes) === 'sautee' ? 'saute' : 'prevu' }))];
    const ouvrir = f[0] ? () => seancePassee(racine, f[0].id, ici) : p[0] ? () => fichePrevue(racine, p[0].id, ici) : null;
    return h('button.jour-bande', { class: de === auj ? 'aujourdhui' : '', disabled: !ouvrir, 'aria-label': date(de, { weekday: 'long', day: 'numeric' }), on: ouvrir ? { click: ouvrir } : undefined },
      h('span.lettre', lettre), h('b', String(t.getDate())),
      h('span.points-bande', ...points.slice(0, 2).map(x => h('span', { class: `${x.a} ${x.e}` }))));
  }));
}

/**
 * Une ligne de « Cette semaine » : jour, pastille (pleine ✓ = faite, contour = prévue, barrée = sautée), titre.
 * @param {HTMLElement} racine @param {() => void} ici @param {{seance?: Element, prevue?: Element, toutes?: Element[]}} o
 */
function ligneJour(racine, ici, o) {
  if (o.seance) {
    const s = o.seance;
    const act = String(lire(s, 'activite', 'bloc'));
    const n = passagesDe(s.id);
    const sous = [hm(duree(s)), (act === 'bloc' || act === 'voie') && n.length ? T.journal.nbPassages(n.length, n.filter(p => lire(p, 'resultat') === 'ok').length) : '', lire(s, 'effort', 0) ? G.effortN(Number(lire(s, 'effort', 0))) : ''].filter(Boolean).join(' · ');
    return h('button.ligne-jour', { on: { click: () => seancePassee(racine, s.id, ici) } },
      h('span.jour-court', date(Number(lire(s, 'debut', 0)), { weekday: 'short' })),
      h('span.pastille-act', { class: `${act} fait` }, `✓ ${nomAct(act)}`),
      h('span.corps', h('b', titreSeance(s)), sous && h('span.petit', sous)), h('span.fleche', '›'));
  }
  const p = /** @type {Element} */ (o.prevue);
  const act = String(lire(p, 'activite', 'bloc'));
  const st = statut(p, o.toutes ?? []);
  const salle = coffre.trouver(String(lire(p, 'salle', '')));
  return h('button.ligne-jour', { class: st === 'sautee' ? 'sautee' : '', on: { click: () => fichePrevue(racine, p.id, ici) } },
    h('span.jour-court', date(Number(lire(p, 'jour', 0)), { weekday: 'short' })),
    h('span.pastille-act', { class: `${act} ${st === 'sautee' ? 'saute' : 'prevu'}` }, nomAct(act)),
    h('span.corps', h('b', String(lire(p, 'titre', '')) || nomAct(act)), h('span.petit', [st === 'aujourdhui' ? S.aujourdhui.toLowerCase() : '', salle ? String(lire(salle, 'nom', '')) : '', st === 'sautee' ? G.sautee : ''].filter(Boolean).join(' · '))),
    h('span.fleche', '›'));
}

/**
 * Le bloc (W1, W2) : carte mauve, bande des phases (semaine en cours encadrée) ;
 * grand : séances suivies, étapes faites, effort moyen.
 * @param {HTMLElement} racine @param {Element} c @param {() => void} ici @param {Element[]} toutes
 * @param {{coach?: boolean, grand?: boolean}} o
 */
function carteBloc(racine, c, ici, toutes, o) {
  const ps = prevuesDuCycle(c);
  const e = etatCycle(c, ps, p => statut(p, toutes));
  /** @type {import('../noyau/plan.js').Critere[]} */
  const feux = lire(c, 'feux', []);
  const mesPassages = coffre.liste('passage').filter(p => p.carnet === monCarnet());
  const verts = feux.filter(f => avancementCritere(f, mesPassages, coffre.trouver).atteint).length;
  const genre = genreBloc(c);
  const sur = genre === 'encours' ? (o.coach ? G.sonBloc : G.blocEnCours) : genre === 'passe' ? G.fini : G.blocAVenir;
  const t = String(lire(c, 'titre', '')).trim();
  const titre = t && !/^Bloc \d+$/.test(t) ? t : G.blocDu(date(Number(lire(c, 'debut', 0)), { day: 'numeric', month: 'short' }));
  const bande = h('span.phases-bloc', ...Array.from({ length: e.semaines }, (_, i) => h('span', { class: `${e.phases[i] ?? ''} ${genre === 'encours' && i === e.semaine ? 'actuelle' : ''}` })));
  /** @type {Array<Node|false|null>} */
  let bas;
  if (o.grand) {
    const suivies = toutes.filter(s => ps.some(p => p.id === lire(s, 'prevue', '')) && lire(s, 'fin', 0));
    let prevuesEt = 0, faitesEt = 0;
    for (const s of suivies) { const p = ps.find(x => x.id === lire(s, 'prevue', '')); if (!p) continue; prevuesEt += etapesDe(p).length; faitesEt += (/** @type {unknown[]} */ (lire(s, 'etapesFaites', []))).length; }
    const efforts = suivies.map(s => Number(lire(s, 'effort', 0))).filter(x => x > 0);
    bas = [h('span.stats-bloc',
      h('span', h('b', `${e.faites}/${e.total}`), h('span.petit', G.seancesSuivies)),
      h('span', h('b', prevuesEt ? `${Math.round(faitesEt / prevuesEt * 100)} %` : '—'), h('span.petit', G.etapesFaites)),
      h('span', h('b', efforts.length ? String(Math.round(efforts.reduce((a, b) => a + b, 0) / efforts.length * 10) / 10).replace('.', ',') : '—'), h('span.petit', G.effortMoyen)))];
  } else {
    bas = [h('span.bas-bloc', h('span', `${G.seancesFaites} `, h('b', `${e.faites}/${e.total}`)), feux.length > 0 && h('span', `${G.feuxVertsCourt} `, h('b', `${verts}/${feux.length}`)),
      h('span', { style: 'margin-left:auto' }, `${G.finitLe(date(finDe(c) - JOUR, { day: 'numeric', month: 'short' }))} ›`))];
  }
  return h('button.carte-bloc-mauve', { on: { click: () => ficheDuBloc(racine, c.id, ici) } },
    h('span.tete-bloc', h('span.sur', sur), h('span', genre === 'encours' ? `S${e.semaine + 1}/${e.semaines}${e.phase ? ' · ' + phaseNom(e.phase).toLowerCase() : ''}` : `${date(Number(lire(c, 'debut', 0)), { day: 'numeric', month: 'short' })} → ${date(finDe(c) - JOUR, { day: 'numeric', month: 'short' })}`)),
    h('b.titre-bloc', titre), bande, ...bas);
}

/** « Ensuite » (W1) : les semaines suivantes du bloc, puis « Construire le bloc suivant ». @param {HTMLElement} racine @param {() => void} ici @param {Element} bc @param {Element[]} ps @param {Element[]} toutes */
function carteEnsuite(racine, ici, bc, ps, toutes) {
  const l0 = lundi(Date.now());
  const fin = finDe(bc);
  const semaines = [];
  for (let l = lundi(l0 + 8 * JOUR); l < fin && semaines.length < 3; l = lundi(l + 8 * JOUR)) semaines.push(l);
  return h('section.carte.carte-ensuite',
    h('span.evo-tete', h('b', G.ensuiteTitre)),
    ...semaines.map(l => {
      const b = blocDeLaSemaine(l);
      const pl = ps.filter(p => lundi(Number(lire(p, 'jour', 0))) === l);
      return h('button.ligne-ensuite', { on: { click: () => { etat.vue = 'mois'; const m = new Date(l); const n = new Date(); etat.mois = (m.getFullYear() - n.getFullYear()) * 12 + m.getMonth() - n.getMonth(); etat.jour = l; ici(); } } },
        h('b', b ? `S${b.k}` : `S${numeroSemaine(l)}`), h('span', { style: 'flex:1' }, b?.phase ? phaseNom(b.phase).toLowerCase() : ''),
        h('span.ronds-ensuite', ...pl.map(p => h('span', { class: `${String(lire(p, 'activite', ''))} ${statut(p, toutes) === 'sautee' ? 'saute' : 'prevu'}` }))));
    }),
    h('button.carte-lien.pointilles.apres', { on: { click: () => assistant(racine, ici, ici) } }, h('b', { style: 'flex:1' }, G.apresLe(date(fin - JOUR, { day: 'numeric', month: 'short' }))), h('span.fleche', '›')));
}

/**
 * Vue Bloc (W2) : le bloc en cours en grand, ses feux verts, semaine par semaine prévu contre fait,
 * puis les autres blocs.
 * @param {HTMLElement} racine @param {() => void} ici @param {{toutes: Element[]}} d @param {boolean} coach
 */
function vueBloc(racine, ici, d, coach) {
  const bs = blocsTries();
  const c = blocCourant() ?? bs.find(x => genreBloc(x) === 'suivant') ?? bs.at(-1);
  if (!c) return [h('button.carte-lien.pointilles', { on: { click: () => assistant(racine, ici, ici) } }, h('b', { style: 'flex:1' }, G.rienDePrevu), h('span.fleche', '›'))];
  const ps = prevuesDuCycle(c);
  /** @type {import('../noyau/plan.js').Critere[]} */
  const feux = lire(c, 'feux', []);
  const mesPassages = coffre.liste('passage').filter(p => p.carnet === monCarnet());
  const l0 = lundi(Date.now());
  /** @type {number[]} */
  const ls = [];
  for (let l = lundi(Number(lire(c, 'debut', 0))); l < finDe(c); l = lundi(l + 8 * JOUR)) ls.push(l);
  const autres = bs.filter(x => x.id !== c.id);
  return [
    carteBloc(racine, c, ici, d.toutes, { coach, grand: true }),
    feux.length > 0 && h('section.carte', h('span.evo-tete', h('b', T.evo.feuxVerts)),
      ...feux.map(f => { const a = avancementCritere(f, mesPassages, coffre.trouver); return h('span.evo-feu', { class: a.atteint ? 'vert' : '' }, h('span.point'), h('span', { style: 'flex:1' }, texteFeu(f)), h('b', f.reussite && a.blocs >= a.requis && !a.atteint ? `${a.taux} % / ${f.reussite} %` : `${Math.min(a.blocs, a.requis)}/${a.requis}`)); })),
    h('section.carte.semaine-par-semaine', h('span.evo-tete', h('b', G.semaineParSemaine)),
      ...ls.map((l, i) => {
        const pl = ps.filter(p => lundi(Number(lire(p, 'jour', 0))) === l);
        if (!pl.length) return null;
        const f = pl.filter(p => statut(p, d.toutes) === 'faite').length;
        return h('div.ligne-sps', { class: l === l0 ? 'actuelle' : l > l0 ? 'future' : '' },
          h('b', `S${i + 1}`),
          h('span.pastilles-sps', ...pl.map(p => { const st = statut(p, d.toutes); const act = String(lire(p, 'activite', 'bloc')); return h('button.pastille-act', { class: `${act} ${st === 'faite' ? 'fait' : st === 'sautee' ? 'saute' : 'prevu'}`, on: { click: () => fichePrevue(racine, p.id, ici) } }, `${st === 'faite' ? '✓ ' : ''}${nomAct(act)}`); })),
          h('b.compte', l <= l0 ? `${f}/${pl.length}` : ''));
      })),
    autres.length > 0 && h('section.carte', h('span.evo-tete', h('b', G.autresBlocs)),
      ...autres.reverse().map(x => h('button.ligne', { on: { click: () => ficheDuBloc(racine, x.id, ici) } }, h('span.lib', nomBloc(x), h('span.petit', `${date(Number(lire(x, 'debut', 0)), { day: 'numeric', month: 'short', year: 'numeric' })} · ${genreBloc(x) === 'passe' ? G.fini : G.aVenirBloc}`)), h('span.val', '›')))),
    h('button.carte-lien.pointilles.apres', { on: { click: () => assistant(racine, ici, ici) } }, h('b', { style: 'flex:1' }, G.construireLeSuivant), h('span.fleche', '›'))
  ];
}
/** @param {import('../noyau/plan.js').Critere} c */
const texteFeu = (c) => T.objectif.critere(c.cote, c.blocs, c.discipline, c.inclinaison ? (INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (c.inclinaison)]?.nom ?? '').toLowerCase() : '');

/**
 * Vue Journal (Q186) : bilans à compléter, puis les séances faites, mois par mois.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, ouvrirSeance: (id: string) => void, bilan: (id: string) => void}} nav
 * @param {{faites: Element[]}} d @param {(s: Element) => HTMLElement} ligneFaite
 */
function vueJournal(racine, nav, d, ligneFaite) {
  const ici = nav.revenir;
  const tri = [...d.faites].sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)));
  const aCompleter = tri.filter(s => !lire(s, 'bilanFait', false) && !lire(s, 'groupe', ''));
  const montrees = tri.slice(0, etat.journal);
  /** @type {HTMLElement[]} */
  const out = [];
  let mois = '';
  for (const s of montrees) {
    const m = date(Number(lire(s, 'debut', 0)), { month: 'long', year: 'numeric' });
    if (m !== mois) { out.push(h('span.etiquette', m)); mois = m; }
    out.push(ligneFaite(s));
  }
  return [
    aCompleter.length > 0 && h('section.rappel', h('b', G.bilansAFaire(aCompleter.length)),
      ...aCompleter.slice(0, 3).map(s => h('button.ligne', { on: { click: () => nav.bilan(s.id) } }, h('span.lib', `${titreSeance(s)} · ${date(Number(lire(s, 'debut', 0)), { weekday: 'short', day: 'numeric', month: 'short' })}`), h('span.val', '›')))),
    (!carnetVu() || carnetSansApp()) && h('button.btn.tonal', { on: { click: () => nouvelleSeancePassee(racine, ici) } }, T.journal.plusSeancePassee),
    ...(out.length ? out : [h('div.vide', h('span', T.progres.pasEncoreDonnees))]),
    tri.length > etat.journal && h('button.btn.tonal', { on: { click: () => { etat.journal += 40; ici(); } } }, G.plusAnciennes)
  ];
}

/**
 * « Mes blocs » (W3) : la frise des blocs passés, en cours, à construire.
 * @param {HTMLElement} racine @param {() => void} ici @param {boolean} coach
 */
function frise(racine, ici, coach) {
  const bs = blocsTries().slice(-4);
  if (!bs.length) return null;
  const l0 = lundi(Date.now());
  return h('section.carte.frise-blocs', h('span.evo-tete', h('b', coach ? G.sesBlocs : G.mesBlocs)),
    ...bs.map(c => {
      const n = Number(lire(c, 'semaines', 0));
      /** @type {string[]} */
      const phases = lire(c, 'phases', []);
      const g = genreBloc(c);
      const k = Math.floor((l0 - lundi(Number(lire(c, 'debut', 0))) + JOUR) / (7 * JOUR));
      return h('button.ligne-frise', { class: g, on: { click: () => ficheDuBloc(racine, c.id, ici) } },
        h('b', nomBloc(c).replace(/^(En cours|Suivant|À venir) · /, '')),
        h('span.phases-bloc.petite', ...Array.from({ length: n }, (_, i) => h('span', { class: `${phases[i] ?? ''} ${g === 'encours' && i === k ? 'actuelle' : ''} ${g === 'encours' && i > k ? 'avenir' : ''}` }))),
        h('span.petit', g === 'encours' ? G.enCoursCourt : date(g === 'passe' ? Number(lire(c, 'debut', 0)) : Number(lire(c, 'debut', 0)), { month: 'short' })));
    }),
    h('button.ligne-frise.a-construire', { on: { click: () => assistant(racine, ici, ici) } }, h('b', G.aConstruire), h('span.phases-bloc.petite.vide', ...Array.from({ length: 8 }, () => h('span'))), h('span.petit', '›')));
}

/**
 * « À faire pour … » (W2), dans le carnet d'un grimpeur : séances sautées à replacer,
 * bloc qui finit, programme modifié pas encore envoyé.
 * @param {HTMLElement} racine @param {() => void} ici @param {{toutes: Element[], ps: Element[]}} d
 */
function aFairePour(racine, ici, d) {
  const v = carnetVu();
  if (!v) return null;
  const g = grimpeurs().find(x => lire(x, 'carnetId', '') === v.carnet);
  const prenom = g ? String(lire(g, 'prenom', '')) : '';
  const l = liens().find(x => lire(x, 'carnetAutre', '') === v.carnet);
  const sautees = d.ps.filter(p => { const t = Number(lire(p, 'jour', 0)); return t > Date.now() - 14 * JOUR && statut(p, d.toutes) === 'sautee'; });
  const bc = blocCourant();
  const semRestantes = bc ? Math.ceil((finDe(bc) - Date.now()) / (7 * JOUR)) : 99;
  const dernierEnvoi = l ? Number(lire(l, 'dernierEnvoi', 0)) : 0;
  const modifie = !!l && coffre.tous().some(e => e.carnet === v.carnet && e.type !== 'seance' && e.type !== 'passage' && Object.values(e.champs).some(c => /** @type {any} */ (c).t > dernierEnvoi));
  const lignes = [
    sautees.length > 0 && h('button.ligne-a-faire.grave', { on: { click: () => deplacer(sautees[0], ici) } }, h('span', h('b', G.sauteesN(sautees.length)), ` · ${G.sauteesQuand}`), h('b.action', G.deplacerLien)),
    bc && semRestantes <= 3 && h('button.ligne-a-faire', { on: { click: () => assistant(racine, ici, ici) } }, h('span', h('b', G.blocFinitDans(Math.max(0, semRestantes)))), h('b.action', G.suivant)),
    modifie && l && h('button.ligne-a-faire', { on: { click: () => preparerEnvoi(l, false, ici) } }, h('span', h('b', G.programmeModifie), ` · ${G.pasEnvoye}`), h('b.action', G.envoyer))
  ].filter(x => x instanceof Node);
  if (!lignes.length) return null;
  return h('section.rappel.a-faire-pour', h('b', G.aFairePour(prenom, lignes.length)), ...lignes);
}

/**
 * Le planning du coach (W4) : une ligne par grimpeur, une case par jour (lettre de l'activité ;
 * pleine = faite, contour = prévue, barrée = sautée) ; « À préparer » ; séance de groupe.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, ouvrirSeance: (id: string) => void, bilan: (id: string) => void}} nav
 */
function planningCoach(racine, nav) {
  const ici = nav.revenir;
  const gs = grimpeurs().filter(g => String(lire(g, 'carnetId', '')));
  if (!gs.length) return [h('div.vide', h('span', G.aucunGrimpeur))];
  const l = lundi(lundi(Date.now()) + etat.semaineCoach * 7 * JOUR + JOUR);
  const auj = new Date().setHours(0, 0, 0, 0);
  const jours = Array.from({ length: 7 }, (_, i) => { const t = new Date(l + i * JOUR + 3 * 3600000); t.setHours(0, 0, 0, 0); return t.getTime(); });
  const entrer = (/** @type {string} */ c) => entrerCarnet(c, 'programme', () => { quitterCarnet(); ici(); });
  /** @type {HTMLElement[]} */
  const aPreparer = [];
  const lignes = gs.map(g => {
    const c = String(lire(g, 'carnetId', ''));
    const prenom = nomCourt(String(lire(g, 'prenom', '')), String(lire(g, 'nom', '')));
    const toutes = coffre.liste('seance').filter(s => s.carnet === c);
    const ps = prevuesActives(coffre.liste('prevue').filter(p => p.carnet === c), coffre.liste('programme').filter(p => p.carnet === c));
    const cases = jours.map(de => {
      const f = toutes.filter(s => lire(s, 'fin', 0) && Number(lire(s, 'debut', 0)) >= de && Number(lire(s, 'debut', 0)) < de + JOUR);
      const p = ps.filter(x => Number(lire(x, 'jour', 0)) >= de && Number(lire(x, 'jour', 0)) < de + JOUR && statut(x, toutes) !== 'faite');
      const x = f[0] ? { a: String(lire(f[0], 'activite', '')), e: 'fait' } : p[0] ? { a: String(lire(p[0], 'activite', '')), e: statut(p[0], toutes) === 'sautee' ? 'saute' : 'prevu' } : null;
      return h('span.case-planning', { class: x ? `${x.a} ${x.e}` : '' }, x ? (G.lettres[/** @type {Activite} */ (x.a)] ?? '') : '');
    });
    const pl = ps.filter(x => lundi(Number(lire(x, 'jour', 0))) === l);
    const nf = pl.filter(x => statut(x, toutes) === 'faite').length;
    // à préparer
    const cs = coffre.liste('cycle').filter(x => x.carnet === c);
    const enCours = cs.find(x => lundi(Number(lire(x, 'debut', 0))) <= lundi(Date.now()) && finDe(x) > Date.now());
    const suivant = cs.find(x => lundi(Number(lire(x, 'debut', 0))) > lundi(Date.now()));
    const futur = ps.some(x => Number(lire(x, 'jour', 0)) >= auj);
    const lien = liens().find(x => lire(x, 'carnetAutre', '') === c);
    const recu = lien ? Number(lire(lien, 'dernierRecu', 0)) : 0;
    if (!futur && !enCours) aPreparer.push(h('button.ligne-a-faire', { on: { click: () => entrer(c) } }, h('span', h('b', prenom), ` · ${G.aucunProgramme}`), h('b.action', G.construireUnBloc)));
    else if (enCours && !suivant && finDe(enCours) - Date.now() < 21 * JOUR) aPreparer.push(h('button.ligne-a-faire', { on: { click: () => entrer(c) } }, h('span', h('b', prenom), ` · ${G.blocFiniLe(date(finDe(enCours) - JOUR, { day: 'numeric', month: 'short' }))}`), h('b.action', G.blocSuivant)));
    if (lien && (!recu || Date.now() - recu > 14 * JOUR)) aPreparer.push(h('button.ligne-a-faire', { on: { click: () => preparerEnvoi(lien, false, ici) } }, h('span', h('b', prenom), ` · ${G.rienRecu(recu ? Math.floor((Date.now() - recu) / JOUR) : 99)}`), h('b.action', G.envoyer)));
    return h('button.ligne-planning', { 'data-carnet': c, on: { click: () => entrer(c) } },
      h('span.nom-g', h('span.barre-g', { class: `p${Number(lire(g, 'couleur', 0)) % 8}` }), h('b', prenom)),
      ...cases, h('b.compte', pl.length ? `${nf}/${pl.length}` : '—'));
  });
  return [
    h('div.tete-mois',
      h('button.btn.petit-btn.fleche-nav', { 'aria-label': G.semainePrec, on: { click: () => { etat.semaineCoach--; ici(); } } }, '‹'),
      h('b', G.semaineN(numeroSemaine(l), `${date(l, { day: 'numeric' })} → ${date(l + 6 * JOUR, { day: 'numeric', month: 'short' })}`)),
      h('button.btn.petit-btn.fleche-nav', { 'aria-label': G.semaineSuiv, on: { click: () => { etat.semaineCoach++; ici(); } } }, '›')),
    h('section.carte.planning',
      h('div.ligne-planning.entete', h('span'), ...jours.map((t, i) => h('span', { class: t === auj ? 'aujourdhui' : '' }, h('span', T.aujourdhui.jours[i]), h('span', String(new Date(t).getDate())))), h('span')),
      ...lignes),
    h('section.rappel.a-preparer', h('b', aPreparer.length ? G.aPreparer(aPreparer.length) : G.rienAPreparer), ...aPreparer),
    h('button.carte-lien', { on: { click: () => demarrerSeance(s => nav.ouvrirSeance(s.id)) } }, h('span.corps', h('b', G.seanceGroupe), h('span.petit', G.seanceGroupeAide)), h('span.fleche', '›'))
  ];
}

/** Rappels du suivi : le coach (Q116), le grimpeur (Q120). @param {HTMLElement} racine @param {() => void} ici */
function rappelsSuivi(racine, ici) {
  const out = [];
  for (const l of liens()) {
    const prenom = String(lire(l, 'prenom', '')) || T.coach.sansPrenom;
    const dernierEnvoi = Number(lire(l, 'dernierEnvoi', 0));
    if (String(lire(l, 'role', '')) === 'grimpeur') {
      // je suis son coach
      const recu = Number(lire(l, 'dernierRecu', 0));
      const carnet = String(lire(l, 'carnetAutre', ''));
      // 0.6.6 : les rappels du coach mènent à la page du grimpeur
      const page = () => pageDuCarnet(racine, carnet, ici);
      if (recu && Date.now() - recu > 14 * JOUR) out.push(h('button.ligne', { on: { click: page } }, h('span.lib', T.coach.rienRecuDepuis(prenom, Math.floor((Date.now() - recu) / JOUR))), h('span.val', '›')));
      const modifie = coffre.tous().some(e => e.carnet === carnet && e.type !== 'seance' && e.type !== 'passage' && Object.values(e.champs).some(c => /** @type {any} */ (c).t > dernierEnvoi));
      if (modifie) out.push(h('button.ligne', { on: { click: page } }, h('span.lib', T.coach.programmeModifie(prenom)), h('span.val', `${T.coach.envoyerCourt} ›`)));
      const douleurs = coffre.liste('douleur').filter(x => x.carnet === carnet && Number(lire(x, 'intensite', 0)) >= 7 && Date.now() - Number(lire(x, 'heure', 0)) < 2 * JOUR);
      if (douleurs.length) out.push(h('button.ligne', { on: { click: page } }, h('span.lib', T.coach.douleurForte(prenom, Number(lire(douleurs[0], 'intensite', 0)))), h('span.val', '›')));
    } else if (String(lire(l, 'role', '')) === 'coach') {
      const n = coffre.liste('seance').filter(s => s.carnet === proprietaire() && Number(lire(s, 'fin', 0)) > dernierEnvoi).length;
      if (n > 0) out.push(h('button.ligne', { on: { click: () => preparerEnvoi(l, false, ici) } }, h('span.lib', T.coach.seancesAEnvoyer(n, prenom)), h('span.val', `${T.coach.envoyerCourt} ›`)));
    }
  }
  void estCoach; void grimpeurs;
  return out;
}

/** Nom d'un bloc (14/12) : « En cours · nom », « Suivant · nom », sinon son nom ou « Bloc du 7 déc. ». @param {Element} c @param {'encours'|'suivant'|'avenir'|'passe'} [genre] */
export function nomBloc(c, genre) {
  const t = String(lire(c, 'titre', '')).trim();
  const propre = /^Bloc \d+$/.test(t) ? '' : t;
  if (genre === 'encours') return G.enCoursNom(propre);
  if (genre === 'suivant') return G.suivantNom(propre);
  if (genre === 'avenir') return G.aVenirNom(propre);
  return propre || G.blocDu(date(Number(lire(c, 'debut', 0)), { day: 'numeric', month: 'short', year: 'numeric' }));
}
/** Le genre d'un bloc par rapport à aujourd'hui. @param {Element} c */
export function genreBloc(c) {
  const l = lundi(Date.now());
  if (finDe(c) <= l) return 'passe';
  if (lundi(Number(lire(c, 'debut', 0))) <= l) return 'encours';
  const futurs = blocsTries().filter(x => lundi(Number(lire(x, 'debut', 0))) > l);
  return futurs[0]?.id === c.id ? 'suivant' : 'avenir';
}

/** Q125 : « Pour commencer », tant que la salle, l'objectif et le bloc manquent. @param {HTMLElement} racine @param {() => void} ici */
function cartePourCommencer(racine, ici) {
  const p = coffre.liste('profil').find(x => x.carnet === monCarnet());
  if (!p || lire(p, 'pourCommencerMasque', false)) return null;
  const faits = [coffre.liste('salle').length > 0, !!objectifActif(), cycles().length > 0];
  if (faits.every(Boolean)) return null;
  const actions = [() => nouvelleSalle(racine, ici), () => editeurObjectif(racine, ici), () => assistant(racine, ici, ici)];
  const libs = [G.ajouterSalle, G.fixerObjectif, G.construireBloc];
  return h('section.carte.pour-commencer',
    h('div.ligne-titre', h('b', { style: 'flex:1;font:800 19px/1.1 var(--chiffres)' }, G.pourCommencerTitre), h('button.btn.petit-btn', { on: { click: async () => { await changer(p, { pourCommencerMasque: true }); ici(); } } }, G.masquer)),
    ...libs.map((l, i) => h('button.ligne', { class: faits[i] ? 'fait' : '', on: { click: actions[i] } }, h('span.coche', faits[i] ? '✓' : ''), h('span.lib', l), h('span.val', '›'))),
    h('span.petit', G.puisPremiere));
}

/** ⋯ de Programme (Q64) : Ajouter · Blocs. @param {HTMLElement} racine @param {() => void} ici */
function menuProgramme(racine, ici) {
  const aUnBloc = cycles().length > 0;
  panneau(G.titre, fermer => [
    h('span.etiquette', G.ajouter),
    h('div.lignes',
      // Q144, Q145 : pas de séance notée à la place d'un grimpeur, sauf s'il n'a pas l'app
      (!carnetVu() || carnetSansApp()) && h('button.ligne', { on: { click: () => { fermer(); nouvelleSeancePassee(racine, ici); } } }, h('span.lib', T.journal.plusSeancePassee), h('span.val', '›')),
      (!carnetVu() || carnetSansApp()) && h('button.ligne', { on: { click: () => { fermer(); nouveauPassage(ici); } } }, h('span.lib', T.passage.plus, h('span.petit', T.passage.plusAide)), h('span.val', '›')),
      h('button.ligne', { on: { click: () => { fermer(); editeurPrevue(racine, ici, null, id => seancePassee(racine, id, ici)); } } }, h('span.lib', T.plan.plusPrevue), h('span.val', '›'))),
    h('span.etiquette', G.blocs),
    h('div.lignes',
      h('button.ligne', { on: { click: () => { fermer(); assistant(racine, ici, ici); } } }, h('span.lib', aUnBloc ? G.construireLeSuivant : G.construireBloc), h('span.val', '›')),
      h('button.ligne', { on: { click: () => { fermer(); ecranModeles(racine, ici); } } }, h('span.lib', G.modeles), h('span.val', `${coffre.liste('modele').filter(m => m.carnet === monCarnet()).length} ›`)))
  ]);
}

/**
 * Vue Mois (Q58 à Q60) : calendrier, numéro de semaine à gauche, bande de phase,
 * un point par séance ; toucher un jour montre ses séances dessous.
 * @param {HTMLElement} racine @param {() => void} ici
 * @param {{toutes: Element[], faites: Element[], ps: Element[], lignesEntre: (de: number, a: number) => HTMLElement[]}} d
 * @param {(jour: number) => HTMLElement[]|null} [special] le jour choisi montré autrement (aujourd'hui : la carte du jour)
 */
function vueMois(racine, ici, d, special) {
  const base = new Date(); base.setDate(1); base.setHours(0, 0, 0, 0); base.setMonth(base.getMonth() + etat.mois);
  const debut = base.getTime();
  const fin = new Date(base.getFullYear(), base.getMonth() + 1, 1).getTime();
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  if (!etat.jour) etat.jour = etat.mois === 0 ? auj.getTime() : debut;
  const premierLundi = lundi(debut);
  const habituels = joursDe(proprietaire()).jours.map(x => x.length > 0);
  const o = objectifActif();
  const jalons = o ? jalonsDe(o).map(j => ({ t: Number(lire(j, 'date', 0)), titre: String(lire(j, 'titre', '')) })).filter(j => j.t) : [];
  /** @type {Element|undefined} */
  const aDeplacer = etat.deplacer ? coffre.trouver(etat.deplacer) : undefined;
  /** @param {number} jt */
  const deposer = (jt) => {
    const p = aDeplacer;
    if (!p) return;
    const ancien = Number(lire(p, 'jour', 0));
    const nouveau = jt + (ancien - new Date(ancien).setHours(0, 0, 0, 0));
    etat.deplacer = '';
    if (lundi(ancien) === lundi(nouveau) && new Date(ancien).toDateString() === new Date(nouveau).toDateString()) { ici(); return; }
    panneau(G.deplacerQ, fermer => [
      h('p', G.deplacerVers(String(lire(p, 'titre', '')) || nomAct(String(lire(p, 'activite', 'bloc'))), date(nouveau, { weekday: 'long', day: 'numeric', month: 'long' }))),
      h('div.rangee',
        h('button.btn', { on: { click: () => { fermer(); ici(); } } }, T.cycle.annuler),
        h('button.btn.principal', { on: { click: async () => { fermer(); await changer(p, { jour: nouveau }); etat.jour = jt; ici(); } } }, G.deplacerBtn))]);
  };
  const lignes = [];
  let phaseAvant = '';
  for (let l = premierLundi; l < fin; l += 7 * JOUR) {
    const lu = lundi(l + JOUR);
    const b = blocDeLaSemaine(lu);
    const ph = b?.phase ?? '';
    if (ph && ph !== phaseAvant) lignes.push(h('div.ligne-phase', { class: ph }, G.phaseLigne(phaseNom(ph))));
    phaseAvant = ph;
    const finSem = lu + 7 * JOUR;
    const nbFaites = d.faites.filter(s => { const x = Number(lire(s, 'debut', 0)); return x >= lu && x < finSem; }).length;
    const nbPrevues = d.ps.filter(x => { const y = Number(lire(x, 'jour', 0)); return y >= lu && y < finSem; }).length;
    lignes.push(h('div.ligne-cal',
      h('span.num-semaine', h('span.bande', { class: ph }), h('span.num', `S${numeroSemaine(lu)}`)),
      ...Array.from({ length: 7 }, (_, i) => {
        const t = new Date(lu + i * JOUR + 2 * 3600 * 1000); t.setHours(0, 0, 0, 0);
        const jt = t.getTime();
        if (jt < debut || jt >= fin) return h('span.jour-mois.hors');
        const f = d.faites.filter(s => { const x = Number(lire(s, 'debut', 0)); return x >= jt && x < jt + JOUR; });
        const p = d.ps.filter(x => { const y = Number(lire(x, 'jour', 0)); const st = statut(x, d.toutes); return y >= jt && y < jt + JOUR && st !== 'faite'; });
        const jal = jalons.find(j => j.t >= jt && j.t < jt + JOUR);
        const deplacable = p.find(x => statut(x, d.toutes) !== 'sautee');
        let appui = 0;
        return h('button.jour-mois', {
          class: [jt === auj.getTime() ? 'aujourdhui' : '', jt === etat.jour ? 'choisi' : '', habituels[i] ? 'habituel' : '', aDeplacer && jt !== etat.jour ? 'cible' : '', etat.deplacer && deplacable?.id === etat.deplacer ? 'en-deplacement' : ''].filter(Boolean).join(' '),
          'aria-label': date(jt, { weekday: 'long', day: 'numeric', month: 'long' }),
          on: {
            pointerdown: () => { if (deplacable) appui = window.setTimeout(() => { appui = -1; etat.deplacer = deplacable.id; etat.jour = jt; message(G.toucheArrivee); ici(); }, 600); },
            pointerup: () => { if (appui > 0) clearTimeout(appui); },
            pointerleave: () => { if (appui > 0) clearTimeout(appui); },
            contextmenu: (/** @type {Event} */ e) => e.preventDefault(),
            click: () => { if (appui === -1) { appui = 0; return; } if (aDeplacer) { deposer(jt); return; } etat.jour = jt; ici(); }
          } },
          h('b', String(t.getDate())),
          jal && h('span.drapeau-jalon', { 'aria-label': jal.titre }, picto('M5 21V4h11l-2 4 2 4H5', { taille: 11, plein: true, trait: 1.5 })),
          (() => {
            const pts = [...f.map(s => `${String(lire(s, 'activite', ''))} fait`), ...p.map(x => `${String(lire(x, 'activite', ''))} ${statut(x, d.toutes) === 'sautee' ? 'saute' : 'prevu'}`)];
            // retour de Red (14/12) : au-delà de 3, les points débordaient sur les jours voisins
            return h('span.points-jour', ...pts.slice(0, pts.length > 3 ? 2 : 3).map(c => h('span', { class: c })), pts.length > 3 && h('b.points-plus', `+${pts.length - 2}`));
          })());
      }),
      h('span.faites-prevues', nbPrevues ? `${nbFaites}/${nbPrevues}` : nbFaites ? String(nbFaites) : '')));
  }
  const L = G.legende;
  const legende = h('div.legende-mois',
    ...['bloc', 'voie', 'maison', 'course'].map(a => h('span', h('span.point', { class: `${a} fait` }), nomAct(a))),
    h('span', h('span.point.prevu'), L.prevue), h('span', h('span.point.saute'), L.sautee),
    h('span', h('span.carre-habituel'), L.habituel), h('span', picto('M5 21V4h11l-2 4 2 4H5', { taille: 11, plein: true, trait: 1.5 }), L.jalon),
    h('span', h('b', '2/3'), L.faitesPrevues));
  const choisies = d.lignesEntre(etat.jour, etat.jour + JOUR);
  const passe = etat.jour < auj.getTime() + JOUR;
  return [
    h('div.tete-mois',
      h('button.btn.petit-btn.fleche-nav', { 'aria-label': G.moisPrec, on: { click: () => { etat.mois--; etat.jour = 0; ici(); } } }, '‹'),
      h('b', date(debut, { month: 'long', year: 'numeric' })),
      h('button.btn.tonal.petit-btn', { on: { click: () => { etat.mois = 0; etat.jour = 0; ici(); } } }, G.aujourdhui),
      h('button.btn.petit-btn.fleche-nav', { 'aria-label': G.moisSuiv, on: { click: () => { etat.mois++; etat.jour = 0; ici(); } } }, '›')),
    h('section.carte.cal-mois',
      legende,
      h('div.ligne-cal.entete-cal', h('span'), ...T.aujourdhui.jours.map((x, i) => h('span', { class: habituels[i] ? 'habituel' : '' }, x)), h('span')),
      ...lignes,
      h('span.petit', aDeplacer ? G.toucheArrivee : G.appuiLong)),
    ...(special?.(etat.jour) ?? [h('span.etiquette', date(etat.jour, { weekday: 'long', day: 'numeric', month: 'long' })),
    ...(choisies.length ? choisies : [h('div.carte', h('span.petit', G.jourVide),
      h('button.btn.tonal', { on: { click: () => passe ? nouvelleSeancePassee(racine, ici) : editeurPrevue(racine, ici, null, id => seancePassee(racine, id, ici)) } }, passe ? T.journal.plusSeancePassee : T.plan.plusPrevue))])])
  ];
}

/**
 * Fiche d'une séance prévue (Q61, Q63) : en-tête à la couleur de l'activité,
 * Consigne · Étapes · Fil rouge ; ⋯ Modifier · Déplacer · Supprimer.
 * @param {HTMLElement} racine @param {string} id @param {() => void} retour
 */
export function fichePrevue(racine, id, retour) {
  const p = coffre.trouver(id);
  if (!p) { retour(); return; }
  const ici = () => fichePrevue(racine, id, retour);
  const act = String(lire(p, 'activite', 'bloc'));
  const jour = Number(lire(p, 'jour', 0));
  const salle = coffre.trouver(String(lire(p, 'salle', '')));
  const b = blocDeLaSemaine(lundi(jour));
  const st = statut(p, coffre.liste('seance').filter(s => s.carnet === monCarnet()));
  const etapes = etapesDe(p);
  const cycle = lire(p, 'cycle', '') ? coffre.trouver(String(lire(p, 'cycle', ''))) : undefined;
  const fil = cycle ? String(lire(cycle, 'filRouge', '')) : '';
  const dureeH = dureeHabituelle(coffre.liste('seance').filter(s => s.carnet === monCarnet()), act);
  const options = () => panneau(G.prevue, fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); editeurPrevue(racine, ici, p, sid => seancePassee(racine, sid, ici)); } } }, h('span.lib', G.modifier), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); deplacer(p, ici); } } }, h('span.lib', G.deplacer, h('span.petit', G.deplacerAide)), h('span.val', '›')),
    // Q156 : le coach écrit un mot sur la séance prévue de son grimpeur
    peutEcrire() && h('button.ligne', { on: { click: () => { fermer(); ecrireMot(p, ici); } } }, h('span.lib', motDe(p) ? T.motCoach.modifier : T.motCoach.plus), h('span.val', '›')),
    // Q158 : copier vers une autre date ; marquer sautée (raison facultative)
    h('button.ligne', { on: { click: () => { fermer(); copier(p, ici); } } }, h('span.lib', G.copier, h('span.petit', G.copierAide)), h('span.val', '›')),
    st !== 'faite' && st !== 'en-cours' && h('button.ligne', { on: { click: () => { fermer(); if (lire(p, 'sautee', false)) { changer(p, { sautee: false, raisonSaut: '' }).then(ici); } else marquerSautee(p, ici); } } },
      h('span.lib', lire(p, 'sautee', false) ? G.plusSautee : G.marquerSautee), h('span.val', '›')),
    h('button.ligne', { on: { click: async () => { fermer(); const r = await supprimer([p]); retour(); message(T.plan.supprimee, { annuler: async () => { await r(); retour(); } }); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, G.supprimer)))]);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', G.prevue), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('section.entete-act', { class: act },
        h('span.ligne-titre', h('span.pilule-claire', nomAct(act)), h('span.petit', [date(jour, { weekday: 'short', day: 'numeric', month: 'short' }), salle ? String(lire(salle, 'nom', '')) : ''].filter(Boolean).join(' · '))),
        h('b.titre-act', String(lire(p, 'titre', '')) || nomAct(act)),
        b && h('span.petit', `${G.semaineDuBloc(b.n, b.k, b.s)}${b.phase ? ' · ' + phaseNom(b.phase) : ''}`),
        dureeH && h('span.petit', G.dureeHabituelle(hm(dureeH))),
        lire(p, 'sautee', false) && h('span.petit', G.sauteeCar(String(lire(p, 'raisonSaut', '')))),
        (st === 'aujourdhui') && h('b', { style: 'font-size:13px' }, G.pourCommencer)),
      carteMot(p),
      lire(p, 'consigne', '') && h('section.carte', h('b', G.consigne), h('span', { style: 'font-size:14px;line-height:1.45' }, String(lire(p, 'consigne', '')))),
      h('section.carte', { style: 'gap:0' }, h('b', { style: 'margin-bottom:4px' }, G.etapes),
        ...(etapes.length ? etapes.map((e, i) => {
          const f = fichesCitees(e)[0];
          return f ? h('button.ligne', { style: 'padding:8px 0', on: { click: () => ecranFiche(racine, f, ici) } }, h('span.lib', e), h('span.val', '›'))
            : h('div.ligne', { style: `padding:8px 0;${i ? '' : 'border:none'}` }, h('span.lib', e));
        }) : [h('span.petit', G.sansEtape)])),
      fil && h('section.carte', h('b', G.filRouge), h('span', { style: 'font-size:14px' }, fil)),
      // Q159 : plan B sans partenaire (séance de voie)
      lire(p, 'planB', '') && h('section.carte', h('b', T.cycle.planB), h('span', { style: 'font-size:14px;line-height:1.45' }, String(lire(p, 'planB', '')))))));
}

/** Q158 : copier une séance prévue vers une autre date (une nouvelle séance prévue, la même). @param {Element} p @param {() => void} apres */
function copier(p, apres) {
  const jour = Number(lire(p, 'jour', 0));
  panneau(G.copier, fermer => {
    const c = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: new Date(jour - new Date(jour).getTimezoneOffset() * 60000).toISOString().slice(0, 10) }));
    return [h('span.petit', G.copierAide), h('label.champ', T.plan.jour, c),
      h('button.btn.principal', { on: { click: async () => {
        if (!c.value) return;
        const [a, m, j] = c.value.split('-').map(Number);
        const d = new Date(jour); const n = new Date(a, m - 1, j, d.getHours(), d.getMinutes());
        const valeurs = Object.fromEntries(Object.entries(p.champs).filter(([k]) => !['supprime', 'sautee', 'raisonSaut', 'jour'].includes(k)).map(([k, x]) => [k, /** @type {any} */ (x).v]));
        await ajouter('prevue', { ...valeurs, jour: n.getTime() }); fermer(); message(G.copiee); apres();
      } } }, G.copierBtn)];
  });
}
/** Q158 : marquer une séance prévue sautée, avec une raison facultative. @param {Element} p @param {() => void} apres */
function marquerSautee(p, apres) {
  panneau(G.marquerSautee, fermer => [h('span.petit', G.raisonAide), h('div.lignes',
    ...[...G.raisons, ''].map(r => h('button.ligne', { on: { click: async () => { await changer(p, { sautee: true, raisonSaut: r }); fermer(); message(G.sauteeOk); apres(); } } }, h('span.lib', r || G.sansRaison), h('span.val', '›'))))]);
}

/** Q63 : déplacer une séance prévue à un autre jour (seule cette séance bouge). @param {Element} p @param {() => void} apres */
function deplacer(p, apres) {
  const jour = Number(lire(p, 'jour', 0));
  panneau(G.deplacer, fermer => {
    const c = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: new Date(jour - new Date(jour).getTimezoneOffset() * 60000).toISOString().slice(0, 10) }));
    return [h('span.petit', G.deplacerAide), h('label.champ', T.plan.jour, c),
      h('button.btn.principal', { on: { click: async () => {
        if (!c.value) return;
        const [a, m, j] = c.value.split('-').map(Number);
        const d = new Date(jour); const n = new Date(a, m - 1, j, d.getHours(), d.getMinutes());
        await changer(p, { jour: n.getTime() }); fermer(); message(G.deplacee); apres();
      } } }, T.enregistrer)];
  });
}

/**
 * Fiche du bloc (Q50, Q51, Q66) : en-tête ocre, puis Objectif du bloc · Phases ·
 * Jours · Fil rouge · Séances ; ⋯ Modifier · Enregistrer comme modèle · Terminer · Supprimer.
 * @param {HTMLElement} racine @param {string} id @param {() => void} retour
 */
export function ficheDuBloc(racine, id, retour) {
  const c = coffre.trouver(id);
  if (!c) { retour(); return; }
  const ici = () => ficheDuBloc(racine, id, retour);
  const toutes = coffre.liste('seance').filter(s => s.carnet === monCarnet());
  const pr = prevuesDuCycle(c).filter(p => !lire(p, 'supprime', false));
  const e = etatCycle(c, pr, p => statut(p, toutes));
  const debut = Number(lire(c, 'debut', 0));
  /** @type {import('../noyau/plan.js').Critere[]} */
  const feux = lire(c, 'feux', []);
  const mesPassages = coffre.liste('passage').filter(p => p.carnet === monCarnet());
  const av = feux.map(f => avancementCritere(f, mesPassages, coffre.trouver));
  const o = objectifActif();
  const jalon = o ? etatJalons(jalonsDe(o), mesPassages, coffre.trouver).find(x => x.enCours) : undefined;
  /** @type {Record<string, string>} */
  const jours = lire(c, 'jours', {});
  const C = T.cycle;
  const options = () => panneau(nomBloc(c, genreBloc(c)), fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); assistant(racine, ici, ici, c); } } }, h('span.lib', G.modifierBloc, h('span.petit', G.modifierBlocAide)), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); enregistrerModele(c, ici); } } }, h('span.lib', C.enregistrerModele), h('span.val', '›')),
    !e.fini && h('button.ligne', { on: { click: async () => {
      fermer();
      const auj = Date.now();
      for (const p of pr) if (Number(lire(p, 'jour', 0)) >= new Date().setHours(0, 0, 0, 0) && statut(p, toutes) !== 'faite' && statut(p, toutes) !== 'en-cours') await changer(p, { supprime: true });
      await changer(c, { semaines: Math.max(1, e.semaine + 1), termineLe: auj });
      message(G.termine); ici();
    } } }, h('span.lib', G.terminerMaintenant, h('span.petit', G.terminerAide)), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); panneau(C.supprimer, f2 => [h('p', { style: 'margin:0;line-height:1.45' }, C.supprimerAide),
      h('button.btn.danger', { on: { click: async () => {
        const r = await supprimer([...pr.filter(p => statut(p, toutes) !== 'faite'), c]); f2(); retour(); message(C.supprime, { annuler: async () => { await r(); retour(); } });
      } } }, C.supprimer)]); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, C.supprimer)))]);
  const parSem = Array.from({ length: e.semaines }, (_, k) => {
    const l = lundi(debut) + k * 7 * JOUR;
    const duL = pr.filter(p => lundi(Number(lire(p, 'jour', 0))) === lundi(l + JOUR));
    return G.parSemaine(k + 1, duL.filter(p => statut(p, toutes) === 'faite').length, duL.length);
  });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', G.blocs.replace(/s$/, '')), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('section.carte-ocre.carte-bloc',
        h('b.titre-ocre', { style: 'font-size:22px' }, nomBloc(c, genreBloc(c))),
        h('span.petit', `${date(debut, { day: 'numeric', month: 'short' })} → ${date(finDe(c) - JOUR, { day: 'numeric', month: 'short' })} · S${e.semaine + 1}/${e.semaines} · ${e.avant ? G.aVenirBloc : e.fini ? G.fini : G.enCoursBloc}`),
        h('span', { style: 'display:flex;align-items:center;gap:8px' }, h('span.jauge-blanche', { style: 'flex:1' }, h('span', { style: `width:${e.total ? Math.round(e.faites / e.total * 100) : 0}%` })), h('b', { style: 'font-size:13px' }, G.seancesSur(e.faites, e.total)))),
      carteT('var(--prog)', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', G.objectifBloc, feux.length ? G.feuxVerts(av.filter(a => a.atteint).length, feux.length) : '',
        o && h('span.petit', G.rappelObjectif(String(lire(o, 'titre', '')), jalon ? String(lire(jalon.jalon, 'titre', '')) : '')),
        ...(feux.length ? feux.map((f, i) => h('div.feu', h('span.rond', { class: av[i].atteint ? 'ok' : '' }), h('span', { style: 'flex:1;font-size:14px' }, T.objectif.critere(f.cote, f.blocs, f.discipline, '')), h('b', { style: 'font-size:13px' }, av[i].atteint ? '✓' : T.objectif.avance(av[i].blocs, av[i].requis))))
          : [h('span.petit', G.aucunFeu)]), infoCalcul('feux')),
      carteT('var(--rubrique)', PICTOS.seances, G.phases, `${e.semaines} sem.`,
        h('div.bande-phases', ...e.phases.map((p, w) => h('span.phase', { class: `${p}${!e.avant && !e.fini && w === e.semaine ? ' en-cours' : ''}`, 'aria-label': `S${w + 1} : ${phaseNom(p)}` }, `S${w + 1}`)))),
      carteT('var(--rubrique)', 'M4 5h16v15H4zM4 10h16M8 14h2M12 14h2M16 14h2', G.jours, G.semaineType,
        h('div.jours-bloc', ...C.joursNoms.map((nom, j) => jours[String(j)] ? h('span.jour-bloc', h('span.petit', nom.slice(0, 3)), pilule(jours[String(j)])) : null))),
      carteT('var(--prog)', 'M4 4h5v16H4zM10 4h5v16h-5zM16 5l4 1-3 14-4-1z', G.filRouge, String(lire(c, 'filRouge', '')),
        h('span', { style: 'font-size:14px' }, String(lire(c, 'filRouge', '')) || G.aucunFil)),
      carteT('var(--rubrique)', 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M10 2h4', G.seancesTitre, G.seancesSur(e.faites, e.total),
        h('span', { style: 'font-size:14px;line-height:1.5' }, parSem.join(' · '))))));
}

/** Modèles (Q64) : une carte par modèle → « Construire un bloc » rempli ; ⋯ renommer, supprimer. @param {HTMLElement} racine @param {() => void} retour */
export function ecranModeles(racine, retour) {
  const ici = () => ecranModeles(racine, retour);
  const ms = coffre.liste('modele').filter(m => m.carnet === monCarnet());
  /** @param {Element} m */
  const options = (m) => panneau(String(lire(m, 'nom', '')), fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); panneau(G.renommer, f2 => {
      const c = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', value: String(lire(m, 'nom', '')), maxlength: 60 }));
      return [h('label.champ', T.cycle.nomModele, c), h('button.btn.principal', { on: { click: async () => { await changer(m, { nom: c.value.trim() || String(lire(m, 'nom', '')) }); f2(); ici(); } } }, T.enregistrer)];
    }); } } }, h('span.lib', G.renommer), h('span.val', '›')),
    h('button.ligne', { on: { click: async () => { fermer(); const r = await supprimer([m]); ici(); message(G.modeleSupprime, { annuler: async () => { await r(); ici(); } }); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, G.supprimerModele)))]);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', G.modeles)),
    h('div.contenu',
      ms.length === 0 && h('div.vide', h('span', G.aucunModele)),
      ...ms.map(m => {
        /** @type {string[]} */
        const ph = lire(m, 'phases', []);
        /** @type {Record<string, string>} */
        const js = lire(m, 'jours', {});
        return h('section.carte.carte-modele',
          h('div.ligne-titre', h('button.lien-carte', { on: { click: () => assistant(racine, ici, retour, undefined, m) } }, h('b', String(lire(m, 'nom', '')))), h('button.icone', { 'aria-label': T.options, on: { click: () => options(m) } }, '⋯')),
          h('span.petit', [G.semainesModele(Number(lire(m, 'semaines', 8))), ...T.cycle.joursNoms.map((n, j) => js[String(j)] ? `${n.slice(0, 3)} ${nomAct(js[String(j)]).toLowerCase()}` : '').filter(Boolean)].join(' · ')),
          h('div.bande-phases.mini', ...ph.map(p => h('span.phase', { class: p }))));
      }))));
}

/** La douleur d'hier, redemandée sur une ligne (8/12/2026). @param {() => void} revenir */
function ligneDouleurHier(revenir) {
  const A = T.aujourdhui;
  const moi = monCarnet();
  const minuit = new Date(); minuit.setHours(0, 0, 0, 0);
  const douleurs = coffre.liste('douleur').filter(d => d.carnet === moi);
  const suivies = new Set(douleurs.map(d => String(lire(d, 'suiviDe', ''))));
  const hier = douleurs.find(d => { const t = Number(lire(d, 'heure', 0)); return t >= minuit.getTime() - JOUR && t < minuit.getTime() && !suivies.has(d.id) && !lire(d, 'suiviDe', ''); });
  if (!hier) return null;
  const zone = T.seance.zones[/** @type {keyof typeof T.seance.zones} */ (lire(hier, 'zone', 'autre'))];
  const cote = String(lire(hier, 'cote', '')) === 'deux' ? '' : ` ${T.seance.cotes[/** @type {keyof typeof T.seance.cotes} */ (lire(hier, 'cote', 'gauche'))].toLowerCase()}`;
  /** @param {number} i @param {boolean} passee */
  const repondre = async (i, passee) => { await ajouter('douleur', { suiviDe: hier.id, zone: lire(hier, 'zone', ''), cote: lire(hier, 'cote', ''), intensite: i, passee, heure: Date.now(), seance: '' }); revenir(); };
  return h('div.rappel.rappel-douleur', { style: 'padding:12px;gap:10px' },
    h('div', { style: 'display:flex;align-items:center;gap:8px' }, picto(PICTOS.douleur, { taille: 18, trait: 2.6 }), h('b', { style: 'flex:1' }, A.encoreMal(zone + cote)), h('span.petit', A.hier(Number(lire(hier, 'intensite', 0))))),
    h('div.boites', { role: 'group', 'aria-label': A.encoreMal(zone + cote), style: 'grid-template-columns:repeat(11,1fr);gap:3px' }, ...Array.from({ length: 11 }, (_, i) => h('button.boite', { style: 'padding:0;min-height:44px;font-size:13px', on: { click: () => repondre(i, false) } }, String(i)))),
    h('button.btn.moyen', { on: { click: () => repondre(0, true) } }, A.passee));
}
