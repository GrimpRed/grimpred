// Séances (D12, 9/12/2026) : une seule ligne du temps qui s'ouvre sur
// aujourd'hui. Au-dessus, les semaines passées (ancien Journal) ; en dessous,
// les semaines prévues (ancien Mon programme). Chaque semaine : numéro, dates,
// phase, calendrier de 7 jours (R16). En tête : le bloc en cours et Exercices.

import { h, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, monCarnet, seanceEnCours } from '../session.js';
import { lire } from '../noyau/modele.js';
import { duree, hm, lundi, JOUR } from '../noyau/calculs.js';
import { statut, etapesDe } from '../noyau/plan.js';
import { etatCycle } from '../noyau/assistant.js';
import { carteSeance, nouvelleSeancePassee, seancePassee, vueMois } from './journal.js';
import { prevues, programmeActif, editeurPrevue, ecranProgramme } from './programme.js';
import { cycleEnCours, prevuesDuCycle, assistant } from './assistant.js';
import { ecranBibliotheque } from './bibliotheque.js';
import { lignesRappel } from './sauvegarde.js';
import { bandeau } from './coach.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {'bloc'|'voie'|'maison'|'course'} Activite */

const S = T.seances;
/** Combien de semaines passées sont montrées (« Semaines plus anciennes » en ajoute 8). */
const etat = { avant: 8, vue: /** @type {'semaines'|'mois'} */ ('semaines'), cible: 0 };

/** Ouvre Séances sur une semaine (depuis Évolution). @param {number} l lundi */
export function montrerSemaine(l) { etat.cible = l; const n = Math.ceil((lundi(Date.now()) - l) / (7 * JOUR)); if (n > etat.avant) etat.avant = n; }
/** La semaine à montrer en ouvrant l'écran (puis on revient à aujourd'hui). */
export function semaineCible() { const c = etat.cible; etat.cible = 0; return c; }

/** @param {number} t @param {Intl.DateTimeFormatOptions} o */
const date = (t, o) => new Date(t).toLocaleDateString('fr-BE', o);

/** Numéro de semaine ISO. @param {number} t */
export function numeroSemaine(t) {
  const d = new Date(t); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
  const j4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d.getTime() - j4.getTime()) / JOUR - 3 + (j4.getDay() + 6) % 7) / 7);
}

/**
 * Calendrier d'une semaine : faites pleines, prévues en pointillés, aujourd'hui entouré.
 * @param {number} l lundi @param {Element[]} faites @param {Element[]} aFaire prévues pas faites
 */
function calendrier(l, faites, aFaire) {
  const auj = Math.floor((Date.now() - l) / JOUR);
  const jourDe = (/** @type {number} */ t) => Math.floor((t - l) / JOUR);
  return h('div.cal-semaine', { role: 'list' }, ...T.aujourdhui.jours.map((lettre, i) => {
    const f = faites.filter(s => jourDe(Number(lire(s, 'debut', 0))) === i);
    const p = aFaire.filter(x => jourDe(Number(lire(x, 'jour', 0))) === i);
    const act = f.length ? String(lire(f[0], 'activite', '')) : p.length ? String(lire(p[0], 'activite', '')) : '';
    const num = new Date(l + i * JOUR + 2 * 3600 * 1000).getDate();
    const quoi = f.length ? S.jourFait(f.length) : p.length ? S.jourPrevu(p.length) : '';
    return h('span.jour', { role: 'listitem', class: i === auj ? 'aujourdhui' : '', 'aria-label': `${lettre} ${num}${quoi ? ' : ' + quoi : ''}` },
      h('span.lettre', lettre),
      h('span.case', { class: `${act} ${f.length ? 'fait' : p.length ? 'prevu' : ''}` }, String(num)));
  }));
}

/**
 * Ligne d'une séance prévue (pas faite).
 * @param {Element} p @param {Element[]} seances @param {() => void} ouvrir
 */
function lignePrevue(p, seances, ouvrir) {
  const st = statut(p, seances);
  const act = /** @type {Activite} */ (lire(p, 'activite', 'bloc'));
  const salle = coffre.trouver(String(lire(p, 'salle', '')));
  const infos = [date(Number(lire(p, 'jour', 0)), { weekday: 'long', day: 'numeric' }), salle ? String(lire(salle, 'nom', '')) : '', T.plan.nEtapes(etapesDe(p).length)].filter(Boolean);
  return h('button.carte-lien.prevue', { class: st, on: { click: ouvrir } },
    h('span.icone-act.prevu', { class: act }, picto(PICTOS[act], { taille: 20, trait: 2.2 })),
    h('span.corps', { style: 'gap:2px' },
      st === 'aujourdhui' && h('span.sur-titre', S.aujourdhui),
      h('b', { style: 'font-size:15px' }, String(lire(p, 'titre', '')) || T.seance.activites[act]),
      h('span.petit', infos.join(' · ')),
      st === 'aujourdhui' && h('span.petit', { style: 'font-weight:700;color:var(--action-texte)' }, S.toucheLancer)),
    st === 'sautee' ? h('span.petit', T.plan.statuts.sautee) : h('span.fleche', '›'));
}

/**
 * Contenu de l'onglet Séances.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, ouvrirSeance: (id: string) => void, bilan: (id: string) => void, reglages: () => void}} nav
 * @returns {HTMLElement[]}
 */
export function ongletSeances(racine, nav) {
  const moi = monCarnet();
  const toutes = coffre.liste('seance').filter(s => s.carnet === moi);
  const faites = toutes.filter(s => lire(s, 'fin', 0));
  const ps = prevues();
  const actuelle = lundi(Date.now());
  const ouvrirFaite = (/** @type {Element} */ s) => () => seancePassee(racine, s.id, nav.revenir);
  const ouvrirPrevue = (/** @type {Element} */ p) => () => editeurPrevue(racine, nav.revenir, p, id => seancePassee(racine, id, nav.revenir));

  // les semaines : passées (avec séances), la semaine en cours, les prévues
  const lundis = new Set([actuelle]);
  for (const s of faites) lundis.add(lundi(Number(lire(s, 'debut', 0))));
  for (const p of ps) lundis.add(lundi(Number(lire(p, 'jour', 0))));
  const toutesSemaines = [...lundis].sort((a, b) => a - b);
  const passees = toutesSemaines.filter(l => l < actuelle);
  const cachees = passees.length - etat.avant;
  const semaines = toutesSemaines.filter(l => l >= actuelle || passees.indexOf(l) >= cachees);

  const cycle = cycleEnCours();
  const phaseDe = (/** @type {Element[]} */ liste) => String(liste.map(p => lire(p, 'phase', '')).find(Boolean) ?? '');

  /** @param {number} l */
  const semaine = (l) => {
    const f = faites.filter(s => lundi(Number(lire(s, 'debut', 0))) === l).sort((a, b) => Number(lire(a, 'debut', 0)) - Number(lire(b, 'debut', 0)));
    const duLundi = ps.filter(p => lundi(Number(lire(p, 'jour', 0))) === l);
    const aFaire = duLundi.filter(p => { const st = statut(p, toutes); return st !== 'faite' && st !== 'en-cours'; });
    const phase = phaseDe(duLundi);
    const tot = f.reduce((t, s) => t + duree(s), 0);
    const resume = l > actuelle ? S.prevues(aFaire.length)
      : l === actuelle && duLundi.length ? S.faitesSur(duLundi.length - aFaire.filter(p => statut(p, toutes) !== 'sautee').length, duLundi.length)
        : f.length ? T.journal.resumeSemaine(f.length, hm(tot)) : S.rien;
    const elements = [
      ...f.map(s => ({ t: Number(lire(s, 'debut', 0)), el: carteSeance(s, ouvrirFaite(s)) })),
      ...aFaire.map(p => ({ t: Number(lire(p, 'jour', 0)) + 1, el: lignePrevue(p, toutes, ouvrirPrevue(p)) }))
    ].sort((a, b) => a.t - b.t).map(x => x.el);
    return h('section.semaine-fil', { id: l === actuelle ? 'cette-semaine' : `semaine-${l}`, class: l === actuelle ? 'actuelle' : l > actuelle ? 'future' : 'passee' },
      h('span.rond-fil', { 'aria-hidden': 'true' }, l < actuelle ? '✓' : ''),
      h('div.carte.tete-semaine',
        h('div.ligne-titre',
          h('b', S.semaineN(numeroSemaine(l))),
          phase && h('span.phase', { class: phase }, T.cycle.phasesNoms[/** @type {keyof typeof T.cycle.phasesNoms} */ (phase)] ?? phase),
          h('span.resume', resume)),
        h('span.petit', `${date(l, { day: 'numeric', month: 'short' })} → ${date(l + 6 * JOUR, { day: 'numeric', month: 'short' })}`),
        calendrier(l, f, aFaire)),
      ...elements);
  };

  // ce qui attend une réponse (en tête de la semaine en cours)
  const aCompleter = faites.filter(s => !lire(s, 'bilanFait', false)).sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)));
  const rappels = [
    ligneDouleurHier(nav.revenir),
    ...lignesRappel(racine, nav.revenir),
    aCompleter.length > 0 && h('button.carte-lien.rappel-ligne', { on: { click: () => nav.bilan(aCompleter[0].id) } },
      picto(PICTOS.alerte, { taille: 18 }), h('b', { style: 'flex:1' }, T.aujourdhui.aRegler(aCompleter.length)),
      h('span.petit', T.aujourdhui.bilanDe(date(Number(lire(aCompleter[0], 'debut', 0)), { weekday: 'long' }))))
  ].filter(x => x instanceof Node);

  // fin du bloc : construire le suivant
  const fin = (() => {
    const prog = programmeActif();
    const derniere = ps.at(-1);
    if (!prog || !derniere) return h('section.carte.carte-vide-plan', h('b', S.rienDePrevu), h('span.petit', S.rienDePrevuAide),
      h('div.rangee', h('button.btn.tonal', { on: { click: () => assistant(racine, nav.revenir, nav.revenir) } }, T.cycle.construire),
        h('button.btn.tonal', { on: { click: () => editeurPrevue(racine, nav.revenir, null, id => seancePassee(racine, id, nav.revenir)) } }, T.plan.plusPrevue)));
    const jourFin = Number(lire(derniere, 'jour', 0));
    return h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
      h('div.trait-fin', h('span'), S.finDuPlan(date(jourFin, { day: 'numeric', month: 'long' })), h('span')),
      h('section.carte', h('h2', S.etApres),
        h('span.petit', S.etApresAide(date(lundi(jourFin) + 7 * JOUR, { weekday: 'long', day: 'numeric', month: 'long' }))),
        h('div.rangee', h('button.btn.tonal', { on: { click: () => assistant(racine, nav.revenir, nav.revenir) } }, T.cycle.suivant),
          h('button.btn.tonal', { on: { click: () => editeurPrevue(racine, nav.revenir, null, id => seancePassee(racine, id, nav.revenir)) } }, T.plan.plusPrevue))));
  })();

  // en tête : le bloc en cours (ou le programme) et Exercices
  const tete = h('div.acces',
    (() => {
      if (cycle) {
        const e = etatCycle(cycle, prevuesDuCycle(cycle), p => statut(p, toutes));
        return h('button.carte.acces-bloc', { on: { click: () => ecranProgramme(racine, nav.revenir, id => seancePassee(racine, id, nav.revenir)) } },
          h('span.ligne-titre', h('b', String(lire(cycle, 'titre', ''))), h('span.petit', e.avant ? S.bientot : e.fini ? S.fini : `S${e.semaine + 1}/${e.semaines} ›`)),
          h('span.bande-phases.mini', ...e.phases.map((p, w) => h('span.phase', { class: `${p}${!e.avant && !e.fini && w === e.semaine ? ' en-cours' : ''}` }))));
      }
      const prog = programmeActif();
      return h('button.carte.acces-bloc', { on: { click: () => ecranProgramme(racine, nav.revenir, id => seancePassee(racine, id, nav.revenir)) } },
        h('span.ligne-titre', h('b', prog ? String(lire(prog, 'nom', T.plan.titre)) : T.plan.titre), h('span.petit', '›')),
        h('span.petit', prog ? S.programmeSuivi : T.plan.aucun));
    })(),
    h('button.carte.acces-exos', { on: { click: () => ecranBibliotheque(racine, nav.revenir) } },
      picto(PICTOS.exercices, { taille: 22 }), h('b', S.exercices), h('span.fleche', '›')));

  const enCours = seanceEnCours();
  return [
    h('header.entete', h('h1.grand', S.titre),
      h('button.btn.tonal.petit-btn', { on: { click: () => document.getElementById('cette-semaine')?.scrollIntoView({ block: 'start', behavior: 'smooth' }) } }, S.aujourdhuiBouton),
      h('button.icone', { 'aria-label': T.plus.titre, on: { click: nav.reglages } }, '⋯')),
    h('div.contenu',
      bandeau(racine, nav.revenir),
      tete,
      h('div.rangee', h('button.btn.tonal', { on: { click: () => nouvelleSeancePassee(racine, nav.revenir) } }, T.journal.plusSeancePassee),
        h('button.btn.tonal', { on: { click: () => vueMois(racine, nav.revenir) } }, S.vueMois)),
      cachees > 0 && h('button.btn.tonal', { on: { click: () => { etat.avant += 8; nav.revenir(); } } }, S.plusAnciennes(cachees)),
      faites.length === 0 && ps.length === 0 && h('div.vide', picto(PICTOS.journal, { taille: 28 }), h('strong', T.journal.vide), h('span', S.videAide)),
      ...semaines.flatMap(l => l === actuelle
        ? [h('div', { id: 'aujourdhui-ancre' }), rappels.length ? h('div.sur-fil', { style: 'display:flex;flex-direction:column;gap:8px' }, ...rappels) : null, enCours ? h('button.carte-lien.rappel-ligne.sur-fil', { on: { click: () => nav.ouvrirSeance(enCours.id) } }, h('b', { style: 'flex:1' }, S.enCours), h('span.fleche', '›')) : null, semaine(l)]
        : [semaine(l)]),
      fin)
  ];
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
  return h('div.rappel', { style: 'padding:12px;gap:10px' },
    h('div', { style: 'display:flex;align-items:center;gap:8px' }, picto(PICTOS.douleur, { taille: 18, trait: 2.6 }), h('b', { style: 'flex:1' }, A.encoreMal(zone + cote)), h('span.petit', A.hier(Number(lire(hier, 'intensite', 0))))),
    h('div.boites', { role: 'group', 'aria-label': A.encoreMal(zone + cote), style: 'grid-template-columns:repeat(11,1fr);gap:3px' }, ...Array.from({ length: 11 }, (_, i) => h('button.boite', { style: 'padding:0;min-height:36px;font-size:13px', on: { click: () => repondre(i, false) } }, String(i)))),
    h('button.btn.moyen', { on: { click: () => repondre(0, true) } }, A.passee));
}
