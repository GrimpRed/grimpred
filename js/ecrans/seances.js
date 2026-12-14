// Programme (D12 modifiée et détaillée, Q42, Q50 à Q66, Q125) : une ligne du temps
// qui s'ouvre sur la semaine en cours. En tête : filtre Semaines · Mois, carte
// « Aujourd'hui » (toujours repliée en arrivant), carte du bloc en cours.
// Passé au-dessus, prévu en dessous ; semaine en cours dépliée, les autres repliées.
// Les semaines se nomment « Bloc 1 · S5/8 » (ou « Hors bloc ») ; le numéro de
// semaine ne sert que dans les calendriers.

import { h, afficher, panneau, picto, PICTOS, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, seanceEnCours, proprietaire } from '../session.js';
import { lire } from '../noyau/modele.js';
import { duree, hm, lundi, JOUR } from '../noyau/calculs.js';
import { statut, etapesDe, duJour, avancementCritere, etatJalons } from '../noyau/plan.js';
import { etatCycle, NOMS_PHASE, fichesCitees } from '../noyau/assistant.js';
import { seancePassee, nouvelleSeancePassee } from './journal.js';
import { prevues, editeurPrevue } from './programme.js';
import { cycles, prevuesDuCycle, assistant, enregistrerModele } from './assistant.js';
import { ecranFiche } from './bibliotheque.js';
import { lignesRappel } from './sauvegarde.js';
import { bandeau, estCoach, grimpeurs, liens, preparerEnvoi } from './coach.js';
import { objectifActif, jalonsDe, editeurObjectif } from './objectif.js';
import { passagesDe, bilansDuGroupe } from './seance.js';
import { carteT } from './tuiles.js';
import { nouvelleSalle } from './salles.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {'bloc'|'voie'|'maison'|'course'} Activite */

const G = T.prog;
const S = T.seances;
/** État de l'écran (gardé entre deux affichages). */
const etat = {
  avant: 8, vue: /** @type {'semaines'|'mois'} */ ('semaines'), cible: 0, mois: 0, jour: 0,
  /** @type {Set<number>} */ ouvertes: new Set(), aujOuvert: false, rappelsOuverts: false, moisDemande: false
};

/** Ouvre Programme sur une semaine (depuis Évolution). @param {number} l lundi */
export function montrerSemaine(l) { if (etat.moisDemande) { etat.moisDemande = false; return; } etat.cible = l; etat.vue = 'semaines'; etat.ouvertes.add(l); const n = Math.ceil((lundi(Date.now()) - l) / (7 * JOUR)); if (n > etat.avant) etat.avant = n; }
/** Ouvre Programme sur la vue Mois (depuis Évolution › Historique, Q93). @param {number} decalage mois par rapport au mois en cours */
export function montrerMois(decalage) { etat.vue = 'mois'; etat.mois = decalage; etat.jour = 0; etat.moisDemande = true; }
/** La semaine à montrer en ouvrant l'écran (puis on revient à aujourd'hui). */
export function semaineCible() { const c = etat.cible; etat.cible = 0; return c; }
/** Q54 : la carte « Aujourd'hui » se replie quand on quitte la page. */
export function replierAujourdhui() { etat.aujOuvert = false; etat.rappelsOuverts = false; }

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
/** Numéro d'un bloc (1, 2…). @param {Element} c */
export const numeroBloc = (c) => blocsTries().findIndex(x => x.id === c.id) + 1;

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
const bandePhase = (/** @type {string} */ p) => p ? h('span.phase', { class: p }, phaseNom(p)) : null;

/**
 * Une séance sur la ligne : rond plein (faite), vide (prévue) ou gris (sautée).
 * @param {{act: string, titre: string, sous: string, etat: 'fait'|'prevu'|'saute', ouvrir: () => void}} o
 */
function ligneSeance(o) {
  return h('button.ligne-seance', { class: o.etat, on: { click: o.ouvrir } },
    h('span.rond-act', { class: `${o.act} ${o.etat}` }),
    h('span.corps', h('span.titre-ligne', pilule(o.act), h('b', o.titre)), h('span.petit', o.sous)),
    h('span.fleche', '›'));
}

/** Titre d'une séance faite : celui de la séance prévue suivie, sinon l'activité. @param {Element} s */
export function titreSeance(s) {
  const p = lire(s, 'prevue', '') ? coffre.trouver(String(lire(s, 'prevue', ''))) : undefined;
  return p ? String(lire(p, 'titre', '')) || nomAct(String(lire(s, 'activite', 'bloc'))) : nomAct(String(lire(s, 'activite', 'bloc')));
}

/**
 * Contenu de l'onglet Programme.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, ouvrirSeance: (id: string) => void, bilan: (id: string) => void}} nav
 * @returns {HTMLElement[]}
 */
export function ongletProgramme(racine, nav) {
  const moi = monCarnet();
  const toutes = coffre.liste('seance').filter(s => s.carnet === moi);
  const faites = toutes.filter(s => lire(s, 'fin', 0));
  const ps = prevues();
  const actuelle = lundi(Date.now());
  const ici = nav.revenir;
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

  // ---------- les semaines ----------
  const lundis = new Set([actuelle]);
  for (const s of faites) lundis.add(lundi(Number(lire(s, 'debut', 0))));
  for (const p of ps) lundis.add(lundi(Number(lire(p, 'jour', 0))));
  const bc = blocCourant();
  if (bc && finDe(bc) > actuelle) for (let l = Math.max(actuelle, lundi(Number(lire(bc, 'debut', 0)))); l < finDe(bc); l += 7 * JOUR) lundis.add(lundi(l + JOUR));
  const toutesSemaines = [...lundis].sort((a, b) => a - b);
  const passees = toutesSemaines.filter(l => l < actuelle);
  const cachees = Math.max(0, passees.length - etat.avant);
  const semaines = toutesSemaines.filter(l => l >= actuelle || passees.indexOf(l) >= cachees);

  /** @param {number} l */
  const titreSemaine = (l) => {
    const b = blocDeLaSemaine(l);
    return { titre: b ? G.semaineDuBloc(b.n, b.k, b.s) : G.horsBloc, phase: b?.phase ?? '' };
  };
  /** Les 7 jours d'une semaine : un point par jour, couleur de la première séance. @param {number} l */
  const points = (l) => h('span.points-semaine', ...Array.from({ length: 7 }, (_, i) => {
    const de = l + i * JOUR, a = de + JOUR;
    const f = faites.find(s => { const t = Number(lire(s, 'debut', 0)); return t >= de && t < a; });
    const p = ps.find(x => { const t = Number(lire(x, 'jour', 0)); return t >= de && t < a; });
    const act = f ? String(lire(f, 'activite', '')) : p ? String(lire(p, 'activite', '')) : '';
    return h('span', { class: `${act} ${f ? 'fait' : p ? 'prevu' : ''}` });
  }));
  /** @param {number} l */
  const compte = (l) => {
    const duLundi = ps.filter(p => lundi(Number(lire(p, 'jour', 0))) === l);
    if (duLundi.length) return `${duLundi.filter(p => statut(p, toutes) === 'faite').length}/${duLundi.length}`;
    return G.nSeances(faites.filter(s => lundi(Number(lire(s, 'debut', 0))) === l).length);
  };
  /** Le calendrier de 7 jours de la semaine dépliée. @param {number} l */
  const calendrier = (l) => h('div.cal-semaine', ...T.aujourdhui.jours.map((lettre, i) => {
    const de = l + i * JOUR, a = de + JOUR;
    const f = faites.filter(s => { const t = Number(lire(s, 'debut', 0)); return t >= de && t < a; });
    const p = ps.filter(x => { const t = Number(lire(x, 'jour', 0)); const st = statut(x, toutes); return t >= de && t < a && st !== 'faite'; });
    const auj = Date.now() >= de && Date.now() < a;
    return h('span.jour', { class: auj ? 'aujourdhui' : '' },
      h('span.lettre', lettre), h('b.num', String(new Date(de + 2 * 3600 * 1000).getDate())),
      h('span.points-jour', ...f.map(s => h('span', { class: `${String(lire(s, 'activite', ''))} fait` })), ...p.map(x => h('span', { class: `${String(lire(x, 'activite', ''))} prevu` }))));
  }));

  /** @param {number} l */
  const semaine = (l) => {
    const { titre, phase } = titreSemaine(l);
    const classe = l === actuelle ? 'actuelle' : l > actuelle ? 'future' : 'passee';
    const ouverte = l === actuelle ? !etat.ouvertes.has(-l) : etat.ouvertes.has(l);
    const basculer = () => { if (l === actuelle) { if (etat.ouvertes.has(-l)) etat.ouvertes.delete(-l); else etat.ouvertes.add(-l); } else if (etat.ouvertes.has(l)) etat.ouvertes.delete(l); else etat.ouvertes.add(l); ici(); };
    const dates = `${date(l, { day: 'numeric', month: 'short' })} → ${date(l + 6 * JOUR, { day: 'numeric', month: 'short' })}`;
    if (!ouverte) return h('section.semaine-fil', { id: l === actuelle ? 'cette-semaine' : `semaine-${l}`, class: classe },
      h('span.rond-fil', { 'aria-hidden': 'true' }, l < actuelle ? '✓' : ''),
      h('button.semaine-repliee', { 'aria-expanded': 'false', on: { click: basculer } },
        h('span.corps', h('b', titre), points(l)), bandePhase(phase), h('b.compte', compte(l)), h('span.fleche', '▸')));
    const duLundi = ps.filter(p => lundi(Number(lire(p, 'jour', 0))) === l);
    const resume = duLundi.length ? G.faitesPrevues(duLundi.filter(p => statut(p, toutes) === 'faite').length, duLundi.length) : G.nSeances(faites.filter(s => lundi(Number(lire(s, 'debut', 0))) === l).length);
    return h('section.semaine-fil', { id: l === actuelle ? 'cette-semaine' : `semaine-${l}`, class: classe },
      h('span.rond-fil', { 'aria-hidden': 'true' }, l < actuelle ? '✓' : ''),
      h('div.carte.tete-semaine',
        h('button.ligne-titre', { 'aria-expanded': 'true', on: { click: basculer } }, h('b.titre-semaine', titre), bandePhase(phase), h('span.fleche', '▾')),
        h('span.petit', `${dates} · ${resume}`),
        calendrier(l)),
      ...lignesEntre(l, l + 7 * JOUR));
  };

  // ---------- en tête ----------
  const enCours = seanceEnCours();
  const carteAuj = carteAujourdhui(racine, nav, { toutes, faites, ps });
  const carteBloc = bc ? carteDuBloc(racine, bc, ici, toutes) : null;
  const pourCommencer = cartePourCommencer(racine, ici);
  void enCours;

  const tete = [
    h('header.entete', h('h1.grand', G.titre), h('button.icone', { 'aria-label': T.options, on: { click: () => menuProgramme(racine, ici) } }, '⋯')),
  ];
  const segment = h('div.segments', { role: 'group', 'aria-label': G.titre },
    h('button', { 'aria-pressed': String(etat.vue === 'semaines'), on: { click: () => { etat.vue = 'semaines'; ici(); } } }, G.semaines),
    h('button', { 'aria-pressed': String(etat.vue === 'mois'), on: { click: () => { etat.vue = 'mois'; etat.mois = 0; etat.jour = 0; ici(); } } }, G.mois));

  if (etat.vue === 'mois') return [...tete, h('div.contenu', bandeau(racine, ici), segment, carteAuj, carteBloc, ...vueMois(racine, ici, { toutes, faites, ps, lignesEntre }))];

  // fin du prévu : « Après le bloc · Construire le suivant » (Q57)
  const apres = h('section.semaine-fil.future.apres', h('span.rond-fil', { 'aria-hidden': 'true' }),
    h('button.carte-lien.pointilles', { on: { click: () => assistant(racine, ici, ici) } }, h('b', { style: 'flex:1' }, bc && finDe(bc) > actuelle ? G.apresBloc : G.rienDePrevu), h('span.fleche', '›')));

  return [...tete,
    h('div.contenu',
      bandeau(racine, ici),
      segment,
      pourCommencer,
      carteAuj,
      carteBloc,
      cachees > 0 && h('button.btn.tonal', { on: { click: () => { etat.avant += 8; ici(); } } }, S.plusAnciennes(cachees)),
      ...semaines.map(semaine),
      apres)];
}

/**
 * Carte « Aujourd'hui » (Q52 à Q54, Q116, Q120) : toujours repliée en arrivant.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, ouvrirSeance: (id: string) => void, bilan: (id: string) => void}} nav
 * @param {{toutes: Element[], faites: Element[], ps: Element[]}} d
 */
function carteAujourdhui(racine, nav, d) {
  const ici = nav.revenir;
  const enCours = seanceEnCours();
  const { aujourdhui, ensuite } = duJour(d.ps, d.toutes);
  const p = aujourdhui[0];
  const jourCourt = (/** @type {number} */ t) => date(t, { weekday: 'long' });
  // la séance du jour, en une ligne
  /** @type {{act: string, titre: string}|null} */
  let seanceDuJour = null;
  /** @type {HTMLElement} */
  let ligneDuJour;
  if (enCours) {
    seanceDuJour = { act: String(lire(enCours, 'activite', 'bloc')), titre: G.enCours(hm(duree(enCours))) };
    ligneDuJour = h('button.ligne-du-jour', { on: { click: () => nav.ouvrirSeance(enCours.id) } }, h('span.rond-act', { class: `${seanceDuJour.act} fait` }), pilule(seanceDuJour.act), h('b', { style: 'flex:1' }, seanceDuJour.titre), h('span.fleche', '›'));
  } else if (p) {
    const act = String(lire(p, 'activite', 'bloc'));
    seanceDuJour = { act, titre: String(lire(p, 'titre', '')) || nomAct(act) };
    const salle = coffre.trouver(String(lire(p, 'salle', '')));
    ligneDuJour = h('div', { style: 'display:flex;flex-direction:column;gap:4px' },
      h('button.ligne-du-jour', { on: { click: () => fichePrevue(racine, p.id, ici) } }, h('span.rond-act', { class: `${act} prevu` }), pilule(act), h('b', { style: 'flex:1' }, seanceDuJour.titre), h('span.fleche', '›')),
      h('span.petit', [salle ? String(lire(salle, 'nom', '')) : '', G.pourCommencer, ensuite ? G.ensuite(jourCourt(Number(lire(ensuite, 'jour', 0))), nomAct(String(lire(ensuite, 'activite', ''))).toLowerCase()) : ''].filter(Boolean).join(' · ')));
  } else {
    ligneDuJour = h('span', { style: 'font-size:15px' }, h('b', G.repos), ensuite ? ` · ${G.prochaine(jourCourt(Number(lire(ensuite, 'jour', 0))), nomAct(String(lire(ensuite, 'activite', ''))).toLowerCase())}` : '');
  }

  // les rappels
  const aCompleter = d.faites.filter(s => !lire(s, 'bilanFait', false) && !lire(s, 'groupe', '')).sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)));
  const bc = blocCourant();
  const finBloc = bc ? Math.ceil((finDe(bc) - Date.now()) / JOUR) : 99;
  const rappels = /** @type {HTMLElement[]} */ ([
    ligneDouleurHier(ici),
    ...lignesRappel(racine, ici),
    aCompleter.length > 0 && h('button.ligne', { on: { click: () => nav.bilan(aCompleter[0].id) } }, h('span.lib', G.bilanA(jourCourt(Number(lire(aCompleter[0], 'debut', 0))))), h('span.val', '›')),
    bc && finBloc >= 0 && finBloc <= 7 && h('button.ligne', { on: { click: () => assistant(racine, ici, ici) } }, h('span.lib', G.finBloc(finBloc)), h('span.val', `${G.construireSuivant} ›`)),
    ...rappelsSuivi(racine, ici),
    ...[...new Set(coffre.liste('seance').filter(s => lire(s, 'groupe', '') && lire(s, 'fin', 0) && !lire(s, 'bilanFait', false)).map(s => String(lire(s, 'groupe', ''))))].slice(0, 1).map(g =>
      h('button.ligne', { on: { click: () => bilansDuGroupe(racine, g, { retour: ici, bilan: nav.bilan }) } }, h('span.lib', T.coach.bilanGroupeACompleter), h('span.val', '›')))
  ].filter(x => x instanceof Node));

  const titre = G.aujourdhuiDu(date(Date.now(), { weekday: 'short', day: 'numeric', month: 'short' }));
  if (!etat.aujOuvert) return h('button.carte-aujourdhui.repliee', { 'aria-expanded': 'false', on: { click: () => { etat.aujOuvert = true; ici(); } } },
    h('b', G.aujourdhui), h('span.corps', seanceDuJour ? [' · ', pilule(seanceDuJour.act), ' ', seanceDuJour.titre] : ` · ${G.repos}`),
    rappels.length > 0 && h('span.badge-rappels', G.rappels(rappels.length)), h('span.fleche', '▾'));
  return h('section.carte-aujourdhui',
    h('button.ligne-titre', { 'aria-expanded': 'true', on: { click: () => { etat.aujOuvert = false; ici(); } } }, h('b', { style: 'flex:1' }, titre), h('span.fleche', '▴')),
    ligneDuJour,
    rappels.length > 0 && h('button.ligne-rappels', { 'aria-expanded': String(etat.rappelsOuverts), on: { click: () => { etat.rappelsOuverts = !etat.rappelsOuverts; ici(); } } },
      h('b', { style: 'flex:1' }, G.rappels(rappels.length)), h('span.fleche', etat.rappelsOuverts ? '▴' : '▾')),
    etat.rappelsOuverts && h('div.rappels-liste', ...rappels));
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
      if (recu && Date.now() - recu > 14 * JOUR) out.push(h('div.ligne', h('span.lib', T.coach.rienRecuDepuis(prenom, Math.floor((Date.now() - recu) / JOUR))), h('span.val', '')));
      const carnet = String(lire(l, 'carnetAutre', ''));
      const modifie = coffre.tous().some(e => e.carnet === carnet && e.type !== 'seance' && e.type !== 'passage' && Object.values(e.champs).some(c => /** @type {any} */ (c).t > dernierEnvoi));
      if (modifie) out.push(h('button.ligne', { on: { click: () => preparerEnvoi(l, false, ici) } }, h('span.lib', T.coach.programmeModifie(prenom)), h('span.val', `${T.coach.envoyerCourt} ›`)));
      const douleurs = coffre.liste('douleur').filter(x => x.carnet === carnet && Number(lire(x, 'intensite', 0)) >= 7 && Date.now() - Number(lire(x, 'heure', 0)) < 2 * JOUR);
      if (douleurs.length) out.push(h('div.ligne', h('span.lib', T.coach.douleurForte(prenom, Number(lire(douleurs[0], 'intensite', 0)))), h('span.val', '')));
    } else if (String(lire(l, 'role', '')) === 'coach') {
      const n = coffre.liste('seance').filter(s => s.carnet === proprietaire() && Number(lire(s, 'fin', 0)) > dernierEnvoi).length;
      if (n > 0) out.push(h('button.ligne', { on: { click: () => preparerEnvoi(l, false, ici) } }, h('span.lib', T.coach.seancesAEnvoyer(n, prenom)), h('span.val', `${T.coach.envoyerCourt} ›`)));
    }
  }
  void estCoach; void grimpeurs;
  return out;
}

/**
 * La carte du bloc en cours (ocre) : ouvre la fiche du bloc (Q50).
 * @param {HTMLElement} racine @param {Element} c @param {() => void} ici @param {Element[]} toutes
 */
function carteDuBloc(racine, c, ici, toutes) {
  const e = etatCycle(c, prevuesDuCycle(c), p => statut(p, toutes));
  /** @type {import('../noyau/plan.js').Critere[]} */
  const feux = lire(c, 'feux', []);
  const mesPassages = coffre.liste('passage').filter(p => p.carnet === monCarnet());
  const verts = feux.filter(f => avancementCritere(f, mesPassages, coffre.trouver).atteint).length;
  const debut = Number(lire(c, 'debut', 0));
  return h('button.carte-ocre.carte-bloc', { on: { click: () => ficheDuBloc(racine, c.id, ici) } },
    h('span.ligne-titre', h('b.titre-ocre', G.blocTitre(numeroBloc(c), String(lire(c, 'titre', '')))), h('span.badge', e.avant ? G.aVenirBloc : e.fini ? G.fini : `S${e.semaine + 1}/${e.semaines}`)),
    h('span.petit', [`${date(debut, { day: 'numeric', month: 'short' })} → ${date(finDe(c) - JOUR, { day: 'numeric', month: 'short' })}`, G.seancesSur(e.faites, e.total), feux.length ? G.feuxVerts(verts, feux.length) : ''].filter(Boolean).join(' · ') + ' ›'),
    h('span.jauge-blanche', h('span', { style: `width:${e.total ? Math.round(e.faites / e.total * 100) : 0}%` })));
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
      h('button.ligne', { on: { click: () => { fermer(); nouvelleSeancePassee(racine, ici); } } }, h('span.lib', T.journal.plusSeancePassee), h('span.val', '›')),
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
 */
function vueMois(racine, ici, d) {
  const base = new Date(); base.setDate(1); base.setHours(0, 0, 0, 0); base.setMonth(base.getMonth() + etat.mois);
  const debut = base.getTime();
  const fin = new Date(base.getFullYear(), base.getMonth() + 1, 1).getTime();
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  if (!etat.jour) etat.jour = etat.mois === 0 ? auj.getTime() : debut;
  const premierLundi = lundi(debut);
  const lignes = [];
  for (let l = premierLundi; l < fin; l += 7 * JOUR) {
    const lu = lundi(l + JOUR);
    const b = blocDeLaSemaine(lu);
    lignes.push(h('div.ligne-cal',
      h('span.num-semaine', h('span.bande', { class: b?.phase ?? '' }), String(numeroSemaine(lu))),
      ...Array.from({ length: 7 }, (_, i) => {
        const t = new Date(lu + i * JOUR + 2 * 3600 * 1000); t.setHours(0, 0, 0, 0);
        const jt = t.getTime();
        if (jt < debut || jt >= fin) return h('span.jour-mois.hors');
        const f = d.faites.filter(s => { const x = Number(lire(s, 'debut', 0)); return x >= jt && x < jt + JOUR; });
        const p = d.ps.filter(x => { const y = Number(lire(x, 'jour', 0)); const st = statut(x, d.toutes); return y >= jt && y < jt + JOUR && st !== 'faite'; });
        return h('button.jour-mois', { class: `${jt === auj.getTime() ? 'aujourdhui' : ''} ${jt === etat.jour ? 'choisi' : ''}`, on: { click: () => { etat.jour = jt; ici(); } } },
          h('b', String(t.getDate())),
          h('span.points-jour', ...f.map(s => h('span', { class: `${String(lire(s, 'activite', ''))} fait` })), ...p.map(x => h('span', { class: `${String(lire(x, 'activite', ''))} ${statut(x, d.toutes) === 'sautee' ? 'saute' : 'prevu'}` }))));
      })));
  }
  const choisies = d.lignesEntre(etat.jour, etat.jour + JOUR);
  const passe = etat.jour < auj.getTime() + JOUR;
  return [
    h('div.tete-mois',
      h('button.btn.petit-btn', { 'aria-label': G.moisPrec, on: { click: () => { etat.mois--; etat.jour = 0; ici(); } } }, '‹'),
      h('b', date(debut, { month: 'long', year: 'numeric' })),
      h('button.btn.tonal.petit-btn', { on: { click: () => { etat.mois = 0; etat.jour = 0; ici(); } } }, G.aujourdhui),
      h('button.btn.petit-btn', { 'aria-label': G.moisSuiv, on: { click: () => { etat.mois++; etat.jour = 0; ici(); } } }, '›')),
    h('section.carte.cal-mois',
      h('div.ligne-cal.entete-cal', h('span'), ...T.aujourdhui.jours.map(x => h('span', x))),
      ...lignes),
    h('span.etiquette', date(etat.jour, { weekday: 'long', day: 'numeric', month: 'long' })),
    ...(choisies.length ? choisies : [h('div.carte', h('span.petit', G.jourVide),
      h('button.btn.tonal', { on: { click: () => passe ? nouvelleSeancePassee(racine, ici) : editeurPrevue(racine, ici, null, id => seancePassee(racine, id, ici)) } }, passe ? T.journal.plusSeancePassee : T.plan.plusPrevue))])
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
  const options = () => panneau(G.prevue, fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); editeurPrevue(racine, ici, p, sid => seancePassee(racine, sid, ici)); } } }, h('span.lib', G.modifier), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); deplacer(p, ici); } } }, h('span.lib', G.deplacer, h('span.petit', G.deplacerAide)), h('span.val', '›')),
    h('button.ligne', { on: { click: async () => { fermer(); await changer(p, { supprime: true }); message(T.plan.supprimee); retour(); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, G.supprimer)))]);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', G.prevue), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('section.entete-act', { class: act },
        h('span.ligne-titre', h('span.pilule-claire', nomAct(act)), h('span.petit', [date(jour, { weekday: 'short', day: 'numeric', month: 'short' }), salle ? String(lire(salle, 'nom', '')) : ''].filter(Boolean).join(' · '))),
        h('b.titre-act', String(lire(p, 'titre', '')) || nomAct(act)),
        b && h('span.petit', `${G.semaineDuBloc(b.n, b.k, b.s)}${b.phase ? ' · ' + phaseNom(b.phase) : ''}`),
        (st === 'aujourdhui') && h('b', { style: 'font-size:13px' }, G.pourCommencer)),
      lire(p, 'consigne', '') && h('section.carte', h('b', G.consigne), h('span', { style: 'font-size:14px;line-height:1.45' }, String(lire(p, 'consigne', '')))),
      h('section.carte', { style: 'gap:0' }, h('b', { style: 'margin-bottom:4px' }, G.etapes),
        ...(etapes.length ? etapes.map((e, i) => {
          const f = fichesCitees(e)[0];
          return f ? h('button.ligne', { style: 'padding:8px 0', on: { click: () => ecranFiche(racine, f, ici) } }, h('span.lib', e), h('span.val', '›'))
            : h('div.ligne', { style: `padding:8px 0;${i ? '' : 'border:none'}` }, h('span.lib', e));
        }) : [h('span.petit', G.sansEtape)])),
      fil && h('section.carte', h('b', G.filRouge), h('span', { style: 'font-size:14px' }, fil)))));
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
  const options = () => panneau(G.blocTitre(numeroBloc(c), ''), fermer => [h('div.lignes',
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
        for (const p of pr) if (statut(p, toutes) !== 'faite') await changer(p, { supprime: true });
        await changer(c, { supprime: true }); f2(); message(C.supprime); retour();
      } } }, C.supprimer)]); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, C.supprimer)))]);
  const parSem = Array.from({ length: e.semaines }, (_, k) => {
    const l = lundi(debut) + k * 7 * JOUR;
    const duL = pr.filter(p => lundi(Number(lire(p, 'jour', 0))) === lundi(l + JOUR));
    return G.parSemaine(k + 1, duL.filter(p => statut(p, toutes) === 'faite').length, duL.length);
  });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', G.blocN(numeroBloc(c))), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('section.carte-ocre.carte-bloc',
        h('b.titre-ocre', { style: 'font-size:22px' }, G.blocTitre(numeroBloc(c), String(lire(c, 'titre', '')))),
        h('span.petit', `${date(debut, { day: 'numeric', month: 'short' })} → ${date(finDe(c) - JOUR, { day: 'numeric', month: 'short' })} · S${e.semaine + 1}/${e.semaines} · ${e.avant ? G.aVenirBloc : e.fini ? G.fini : G.enCoursBloc}`),
        h('span', { style: 'display:flex;align-items:center;gap:8px' }, h('span.jauge-blanche', { style: 'flex:1' }, h('span', { style: `width:${e.total ? Math.round(e.faites / e.total * 100) : 0}%` })), h('b', { style: 'font-size:13px' }, G.seancesSur(e.faites, e.total)))),
      carteT('var(--ok)', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', G.objectifBloc, feux.length ? G.feuxVerts(av.filter(a => a.atteint).length, feux.length) : '',
        o && h('span.petit', G.rappelObjectif(String(lire(o, 'titre', '')), jalon ? String(lire(jalon.jalon, 'titre', '')) : '')),
        ...(feux.length ? feux.map((f, i) => h('div.feu', h('span.rond', { class: av[i].atteint ? 'ok' : '' }), h('span', { style: 'flex:1;font-size:14px' }, T.objectif.critere(f.cote, f.blocs, f.discipline, '')), h('b', { style: 'font-size:13px' }, av[i].atteint ? '✓' : T.objectif.avance(av[i].blocs, av[i].requis))))
          : [h('span.petit', G.aucunFeu)])),
      carteT('var(--ocre)', PICTOS.seances, G.phases, `${e.semaines} sem.`,
        h('div.bande-phases', ...e.phases.map((p, w) => h('span.phase', { class: `${p}${!e.avant && !e.fini && w === e.semaine ? ' en-cours' : ''}`, 'aria-label': `S${w + 1} : ${phaseNom(p)}` }, `S${w + 1}`)))),
      carteT('var(--voie)', 'M4 5h16v15H4zM4 10h16M8 14h2M12 14h2M16 14h2', G.jours, G.semaineType,
        h('div.jours-bloc', ...C.joursNoms.map((nom, j) => jours[String(j)] ? h('span.jour-bloc', h('span.petit', nom.slice(0, 3)), pilule(jours[String(j)])) : null))),
      carteT('var(--bloc)', 'M4 4h5v16H4zM10 4h5v16h-5zM16 5l4 1-3 14-4-1z', G.filRouge, String(lire(c, 'filRouge', '')),
        h('span', { style: 'font-size:14px' }, String(lire(c, 'filRouge', '')) || G.aucunFil)),
      carteT('var(--t-semaine)', 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M10 2h4', G.seancesTitre, G.seancesSur(e.faites, e.total),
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
    h('button.ligne', { on: { click: async () => { fermer(); await changer(m, { supprime: true }); message(G.modeleSupprime); ici(); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, G.supprimerModele)))]);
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
    h('div.boites', { role: 'group', 'aria-label': A.encoreMal(zone + cote), style: 'grid-template-columns:repeat(11,1fr);gap:3px' }, ...Array.from({ length: 11 }, (_, i) => h('button.boite', { style: 'padding:0;min-height:36px;font-size:13px', on: { click: () => repondre(i, false) } }, String(i)))),
    h('button.btn.moyen', { on: { click: () => repondre(0, true) } }, A.passee));
}
