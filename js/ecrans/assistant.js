// Construire un bloc (v0.5) : un seul écran de réglages (modèle, nom, début,
// semaines, jours, phases, fil rouge, feux verts), puis la proposition semaine
// par semaine, puis « Créer le bloc » : un élément « cycle » et ses séances
// prévues dans le programme suivi. Carte du bloc en cours pour Mon programme.

import { h, afficher, panneau, message, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, supprimer } from '../session.js';
import { lire } from '../noyau/modele.js';
import { JOUR, lundi } from '../noyau/calculs.js';
import { phasesParDefaut, joursHabituels, filRougePropose, proposer, semainesDePratique, prochainLundi, etatCycle, CATEGORIES, PHASES, alertesPlan, feuxRelatifs } from '../noyau/assistant.js';
import { parInclinaison, causes } from '../noyau/progres.js';
import { avancementCritere, statut } from '../noyau/plan.js';
import { COMMUNE } from '../noyau/echelles.js';
import { niveauConsolide } from '../noyau/calculs.js';
import { editeurCriteres, objectifActif, jalonsDe } from './objectif.js';
import { programmeActif } from './programme.js';
import { carteT, ICO } from './tuiles.js';
import { etatJalons } from '../noyau/plan.js';
import { estCoach } from './coach.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {import('../noyau/assistant.js').Plan} Plan */
/** @typedef {import('../noyau/assistant.js').Activite} Activite */
/** @typedef {import('../noyau/assistant.js').Phase} Phase */
/** @typedef {import('../noyau/plan.js').Critere} Critere */

const C = T.cycle;
const ACTS = /** @type {const} */ (['', 'bloc', 'voie', 'maison', 'course']);
const moi = () => monCarnet();
const mesSeances = () => coffre.liste('seance').filter(s => s.carnet === moi());
const mesPassages = () => coffre.liste('passage').filter(p => p.carnet === moi());
export const cycles = () => coffre.liste('cycle').filter(c => c.carnet === moi());
const modeles = () => coffre.liste('modele').filter(m => m.carnet === moi());
/** @param {Element} c */
export const prevuesDuCycle = (c) => coffre.liste('prevue').filter(p => lire(p, 'cycle') === c.id);
const iso = (/** @type {number} */ t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** @param {number} t @param {Intl.DateTimeFormatOptions} o */
const date = (t, o) => new Date(t).toLocaleDateString('fr-BE', o);

/** Feux verts par défaut : ceux du jalon en cours, sinon le niveau consolidé + 1 en bloc. */
function feuxParDefaut() {
  const o = objectifActif();
  if (o) {
    const e = etatJalons(jalonsDe(o), mesPassages(), coffre.trouver).find(x => x.enCours);
    if (e?.criteres.length) return structuredClone(e.criteres);
  }
  const n = niveauConsolide('bloc', mesPassages(), coffre.trouver);
  const i = n ? COMMUNE.bloc.indexOf(n) + 1 : 5;
  return [{ discipline: /** @type {const} */ ('bloc'), cote: COMMUNE.bloc[Math.min(i, COMMUNE.bloc.length - 1)], blocs: 3 }];
}

/**
 * L'assistant « Construire un bloc ».
 * @param {HTMLElement} racine @param {() => void} retour @param {() => void} fini
 * @param {Element} [existant] bloc à modifier (Q51) : les séances déjà faites ne changent pas
 * @param {Element} [modele] modèle de départ (Q64)
 */
export function assistant(racine, retour, fini, existant, modele) {
  const de = Date.now() - 56 * JOUR;
  const propose = filRougePropose(parInclinaison('bloc', mesPassages(), coffre.trouver, de, Infinity), causes('bloc', mesPassages(), coffre.trouver, de, Infinity));
  const o = objectifActif();
  const jalonEnCours = o ? etatJalons(jalonsDe(o), mesPassages(), coffre.trouver).find(x => x.enCours) : undefined;
  // Q29 : s'il y a déjà un bloc en cours ou à venir, le nouveau commence à la suite
  // (lundi après la fin du dernier), ou en remplace un.
  const finDe = (/** @type {Element} */ c) => Number(lire(c, 'debut', 0)) + Number(lire(c, 'semaines', 0)) * 7 * JOUR;
  const prog = programmeActif();
  const actifs = cycles().filter(c => (!prog || lire(c, 'programme') === prog.id) && finDe(c) > Date.now()).sort((a, b) => Number(lire(a, 'debut', 0)) - Number(lire(b, 'debut', 0)));
  const aLaSuite = () => actifs.length ? Math.max(prochainLundi(), finDe(/** @type {Element} */ (actifs.at(-1)))) : prochainLundi();
  /** @type {Plan} */
  const plan = {
    titre: jalonEnCours ? String(lire(jalonEnCours.jalon, 'titre', '')) : C.titreDefaut(cycles().length + 1),
    debut: aLaSuite(), semaines: 8, jours: joursHabituels(mesSeances()), phases: phasesParDefaut(8),
    filRouge: propose?.categorie ?? '', feux: feuxParDefaut(), remplace: ''
  };
  if (existant) {
    plan.titre = String(lire(existant, 'titre', ''));
    plan.debut = Number(lire(existant, 'debut', plan.debut));
    plan.semaines = Number(lire(existant, 'semaines', 8));
    plan.jours = structuredClone(lire(existant, 'jours', plan.jours));
    plan.phases = structuredClone(lire(existant, 'phases', phasesParDefaut(plan.semaines)));
    plan.filRouge = String(lire(existant, 'filRouge', ''));
    plan.feux = structuredClone(lire(existant, 'feux', plan.feux));
  }
  const err = h('p.erreur', { role: 'alert' });
  /** @type {Phase|''} */
  let pinceau = '';
  const zone = h('div', { style: 'display:flex;flex-direction:column;gap:16px' });

  /** @param {Element} m */
  const depuisModele = (m) => {
    plan.semaines = Number(lire(m, 'semaines', 8));
    plan.jours = structuredClone(lire(m, 'jours', plan.jours));
    plan.phases = structuredClone(lire(m, 'phases', phasesParDefaut(plan.semaines)));
    plan.filRouge = String(lire(m, 'filRouge', ''));
    plan.feux = structuredClone(lire(m, 'feux', plan.feux));
    // Q159 : un modèle relatif suit le niveau du grimpeur (« son niveau + n crans »)
    /** @type {any} */
    const rel = lire(m, 'feuxRelatifs', null);
    if (Array.isArray(rel) && rel.length) plan.feux = feuxRelatifs(rel, d => niveauConsolide(d, mesPassages(), coffre.trouver));
    dessiner();
  };

  const dessiner = () => {
    const titre = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', value: plan.titre, maxlength: 60, on: { input: (/** @type {Event} */ e) => { plan.titre = /** @type {HTMLInputElement} */ (e.target).value; } } }));
    const debut = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: iso(plan.debut), on: { change: (/** @type {Event} */ e) => {
      const v = /** @type {HTMLInputElement} */ (e.target).value; if (!v) return;
      const [a, m, j] = v.split('-').map(Number); plan.debut = prochainLundi(new Date(a, m - 1, j).getTime()); dessiner();
    } } }));
    const ms = modeles();
    const nbJours = Object.values(plan.jours).filter(Boolean).length;
    const fin = plan.debut + (plan.semaines * 7 - 1) * JOUR;
    const jj = (/** @type {number} */ t) => date(t, { day: 'numeric', month: 'short' });
    // Q128 : en-tête ocre (nom, place, dates, compteurs), puis cartes teintées dans l'ordre
    // Objectif du bloc · Phases · Jours · Fil rouge · Séances.
    zone.replaceChildren(...[
      h('section.carte-ocre.carte-bloc.entete-bloc',
        h('label.champ-ocre', h('span.petit', C.titre), titre),
        !existant && actifs.length > 0 && h('div.segments.seg-ocre', { role: 'group', 'aria-label': C.placeBloc },
          h('button', { 'aria-pressed': String(!plan.remplace), on: { click: () => { plan.remplace = ''; plan.debut = aLaSuite(); dessiner(); } } }, C.aLaSuite),
          ...actifs.map(c => h('button', { 'aria-pressed': String(plan.remplace === c.id), on: { click: () => { plan.remplace = c.id; plan.debut = Math.max(prochainLundi(), Number(lire(c, 'debut', 0))); dessiner(); } } }, C.remplacer(String(lire(c, 'titre', '')))))),
        // Remarque du 14/12 : Début et Semaines avec ‹ › (une semaine de plus ou de moins)
        h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:10px' },
          h('div.champ-ocre', h('span.petit', C.debut), h('span.pas-a-pas',
            h('button', { 'aria-label': C.semainePrec, disabled: plan.debut - 7 * JOUR < prochainLundi() - 7 * JOUR, on: { click: () => { plan.debut -= 7 * JOUR; dessiner(); } } }, '‹'),
            h('label.valeur-pas', h('b', jj(plan.debut)), debut),
            h('button', { 'aria-label': C.semaineSuiv, on: { click: () => { plan.debut += 7 * JOUR; dessiner(); } } }, '›'))),
          h('div.champ-ocre', h('span.petit', C.semaines), h('span.pas-a-pas',
            h('button', { 'aria-label': C.moinsSemaine, disabled: plan.semaines <= 3, on: { click: () => { plan.semaines--; plan.phases = phasesParDefaut(plan.semaines); dessiner(); } } }, '‹'),
            h('b.valeur-pas', String(plan.semaines)),
            h('button', { 'aria-label': C.plusSemaine, disabled: plan.semaines >= 16, on: { click: () => { plan.semaines++; plan.phases = phasesParDefaut(plan.semaines); dessiner(); } } }, '›')))),
        h('div.compteurs-ocre',
          h('span', h('b', String(plan.semaines)), C.cptSemaines),
          h('span', h('b', String(nbJours)), C.cptParSemaine),
          h('span', h('b', String(nbJours * plan.semaines)), C.cptSeances)),
        h('span.petit', `${jj(plan.debut)} → ${jj(fin)}${!existant && actifs.length ? ' · ' + (plan.remplace ? C.remplacerAide : C.aLaSuiteAide(date(plan.debut, { weekday: 'long', day: 'numeric', month: 'long' }))) : ''}`)),
      ms.length > 0 && h('button.carte-lien', { on: { click: () => panneau(C.modele, fermer => ms.map(m => h('button.ligne', { on: { click: () => { fermer(); depuisModele(m); } } }, h('span.lib', String(lire(m, 'nom', ''))), h('span.val', `${lire(m, 'semaines', '')} sem.`)))) } }, h('b', { style: 'flex:1' }, C.modele), h('span.badge-nombre', String(ms.length)), h('span.fleche', '›')),
      carteT('var(--prog)', ICO.cible, C.feux, '', h('span.petit', C.feuxAide), editeurCriteres(plan.feux, dessiner)),
      carteT('var(--rubrique)', ICO.jours, C.phases, '', h('span.petit', C.phasesAide),
        // Q30 : pinceau — on choisit une phase dans la légende, puis on touche les semaines.
        h('div.legende-phases', { role: 'group', 'aria-label': C.pinceau }, ...PHASES.map(p => h('button.phase', { class: `${p}${pinceau === p ? ' pinceau' : ''}`, 'aria-pressed': String(pinceau === p), on: { click: () => { pinceau = pinceau === p ? '' : p; dessiner(); } } }, C.phasesNoms[p]))),
        h('div.bande-phases', ...plan.phases.map((p, w) => h('button.phase', { class: p, 'aria-label': `${C.semaineN(w + 1)} : ${C.phasesNoms[p]}`, on: { click: () => { plan.phases[w] = pinceau || PHASES[(PHASES.indexOf(p) + 1) % PHASES.length]; dessiner(); } } }, C.semaineN(w + 1))))),
      carteT('var(--rubrique)', ICO.jours, C.jours, C.joursN(nbJours), h('span.petit', C.joursAide),
        h('div.jours-assistant', ...C.joursNoms.map((nom, j) => {
          const a = plan.jours[String(j)] ?? '';
          return h('button', { class: a, 'aria-label': `${nom} : ${a ? T.seance.activites[a] : C.repos}`, on: { click: () => { plan.jours[String(j)] = ACTS[(ACTS.indexOf(a) + 1) % ACTS.length]; dessiner(); } } },
            nom.slice(0, 3), h('span.act', a ? T.seance.activites[a] : '—'));
        }))),
      carteT('var(--prog)', ICO.livres, C.filRouge, '', h('span.petit', C.filRougeAide),
        h('select.choix-liste', { 'aria-label': C.filRouge, on: { change: (/** @type {Event} */ e) => { plan.filRouge = /** @type {HTMLSelectElement} */ (e.target).value; } } },
          h('option', { value: '', selected: !plan.filRouge }, C.aucunFil), ...CATEGORIES.map(c => h('option', { value: c, selected: c === plan.filRouge }, c))),
        propose && h('span.petit', C.propose(propose.categorie, C.raisons[/** @type {keyof typeof C.raisons} */ (propose.raison)] ?? propose.raison))),
      carteT('var(--rubrique)', ICO.drapeau, C.seancesTitre, C.seancesN(nbJours * plan.semaines), h('span.petit', C.seancesAide)),
      err
    ].filter(x => x instanceof Node));
  };
  if (modele) depuisModele(modele); else dessiner();

  const voir = () => {
    if (!plan.titre.trim()) { err.textContent = C.titreManque; return; }
    if (!Object.values(plan.jours).some(Boolean)) { err.textContent = C.aucunJour; return; }
    proposition(racine, plan, () => assistant(racine, retour, fini, existant), fini, existant);
  };
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', C.construire)),
    h('div.contenu', zone),
    h('div.bas', { style: 'display:grid;grid-template-columns:1fr 2fr;gap:10px' },
      h('button.btn.contour', { on: { click: retour } }, C.annuler),
      h('button.btn.principal', { on: { click: voir } }, C.voir))));
}

/**
 * La proposition, semaine par semaine ; « Créer le bloc ».
 * @param {HTMLElement} racine @param {Plan} plan @param {() => void} retour @param {() => void} fini
 * @param {Element} [existant] bloc modifié : seules les séances à venir sont refaites (Q51)
 */
function proposition(racine, plan, retour, fini, existant) {
  const auj = new Date().setHours(0, 0, 0, 0);
  const seances = proposer(plan, semainesDePratique(mesSeances(), plan.debut)).filter(s => !existant || s.jour >= auj);
  const parSemaine = Array.from({ length: plan.semaines }, (_, w) => seances.filter(s => s.semaine === w));
  const creer = async () => {
    let prog = programmeActif();
    if (!prog) prog = await ajouter('programme', { nom: T.plan.titre, debut: plan.debut, actif: true });
    if (plan.remplace) {
      const ancien = coffre.trouver(plan.remplace);
      if (ancien) {
        const ss = mesSeances();
        for (const p of prevuesDuCycle(ancien)) if (statut(p, ss) !== 'faite' && statut(p, ss) !== 'en-cours') await changer(p, { supprime: true });
        await changer(ancien, { supprime: true });
      }
    }
    if (existant) {
      const ss = mesSeances();
      for (const p of prevuesDuCycle(existant)) if (Number(lire(p, 'jour', 0)) >= auj && statut(p, ss) !== 'faite' && statut(p, ss) !== 'en-cours') await changer(p, { supprime: true });
      await changer(existant, { titre: plan.titre.trim(), debut: plan.debut, semaines: plan.semaines, jours: plan.jours, phases: plan.phases, filRouge: plan.filRouge, feux: plan.feux });
      for (const s of seances) await ajouter('prevue', { programme: lire(existant, 'programme', prog.id), cycle: existant.id, phase: s.phase, jour: s.jour, activite: s.activite, salle: '', titre: s.titre, consigne: s.consigne, etapes: s.etapes, planB: s.planB });
      message(C.modifie);
      fini();
      return;
    }
    const cycle = await ajouter('cycle', { programme: prog.id, titre: plan.titre.trim(), debut: plan.debut, semaines: plan.semaines, jours: plan.jours, phases: plan.phases, filRouge: plan.filRouge, feux: plan.feux });
    for (const s of seances) await ajouter('prevue', { programme: prog.id, cycle: cycle.id, phase: s.phase, jour: s.jour, activite: s.activite, salle: '', titre: s.titre, consigne: s.consigne, etapes: s.etapes, planB: s.planB });
    message(C.cree);
    fini();
  };
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', C.proposition)),
    h('div.contenu',
      h('section.carte', h('b', { style: 'font-size:18px' }, plan.titre), h('span.petit', `${date(plan.debut, { day: 'numeric', month: 'long' })} · ${plan.semaines} sem. · ${C.seancesN(seances.length)}${plan.filRouge ? ' · ' + C.filRouge + ' : ' + plan.filRouge : ''}`)),
      // Q159 : alertes (des conseils, jamais bloquants)
      ...alertesPlan(plan, mesSeances()).map(a => h('div.rappel', { style: 'padding:10px 14px;font-size:14px;line-height:1.4' }, h('b', C.conseil), ' ', a)),
      ...parSemaine.map((ss, w) => h('div.groupe',
        h('span.titre', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px' }, `${C.semaineN(w + 1)} · ${date(lundi(plan.debut + w * 7 * JOUR + JOUR), { day: 'numeric', month: 'short' })}`, h('span.phase', { class: plan.phases[w] }, C.phasesNoms[plan.phases[w]])),
        h('div.lignes', ...ss.map(s => h('button.ligne', { on: { click: () => panneau(s.titre, () => [h('ol', { style: 'margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:14px;line-height:1.4' }, ...s.etapes.map(e => h('li', e)))]) } },
          h('span', { style: 'width:62px;font-size:13px;color:var(--gris);font-weight:600' }, date(s.jour, { weekday: 'short', day: 'numeric' })),
          h('span.pilule', { class: s.activite, style: 'flex:none' }, picto(PICTOS[s.activite], { taille: 13, trait: 2.2 }), T.seance.activites[s.activite]),
          h('span', { style: 'flex:1;font-weight:600' }, s.titre),
          h('span.petit', T.plan.nEtapes(s.etapes.length)))))))),
    h('div.bas', h('button.btn.principal', { on: { click: creer } }, C.creer))));
}

/**
 * Le bloc en cours (ou à venir) du programme, pour la carte de Mon programme.
 */
export function cycleEnCours() {
  const prog = programmeActif();
  if (!prog) return undefined;
  const maintenant = Date.now();
  const cs = cycles().filter(c => lire(c, 'programme') === prog.id).sort((a, b) => Number(lire(a, 'debut', 0)) - Number(lire(b, 'debut', 0)));
  const fin = (/** @type {Element} */ c) => Number(lire(c, 'debut', 0)) + Number(lire(c, 'semaines', 0)) * 7 * JOUR;
  return cs.find(c => fin(c) > maintenant) ?? cs.at(-1);
}

/**
 * Carte du bloc : semaine, phase, séances faites, fil rouge, feux verts.
 * @param {HTMLElement} racine @param {Element} c @param {() => void} ici
 */
export function carteCycle(racine, c, ici) {
  const seances = mesSeances();
  const e = etatCycle(c, prevuesDuCycle(c), p => statut(p, seances));
  /** @type {Critere[]} */
  const feux = lire(c, 'feux', []);
  const av = feux.map(f => avancementCritere(f, mesPassages(), coffre.trouver));
  const tousVerts = av.length > 0 && av.every(a => a.atteint);
  const debut = Number(lire(c, 'debut', 0));
  const options = () => panneau(C.options, fermer => [
    h('button.btn.moyen', { on: { click: () => { fermer(); enregistrerModele(c, ici); } } }, C.enregistrerModele),
    h('button.btn.danger.moyen', { on: { click: () => { fermer(); panneau(C.supprimer, f2 => [h('p', { style: 'margin:0;line-height:1.45' }, C.supprimerAide),
      h('button.btn.danger', { on: { click: async () => {
        const r = await supprimer([...prevuesDuCycle(c).filter(p => statut(p, seances) !== 'faite'), c]); f2(); ici(); message(C.supprime, { annuler: async () => { await r(); ici(); } });
      } } }, C.supprimer)]); } } }, C.supprimer)]);
  return h('section.carte.carte-cycle', { style: 'gap:10px' },
    h('h2', h('span', String(lire(c, 'titre', ''))), h('button.icone', { 'aria-label': C.options, style: 'width:34px;height:34px', on: { click: options } }, '⋯')),
    h('span.petit', { style: 'font-weight:700' }, e.avant ? C.aVenir(date(debut, { weekday: 'long', day: 'numeric', month: 'long' })) : e.fini ? C.termine : C.semaineSur(e.semaine + 1, e.semaines),
      e.phase && !e.fini && !e.avant ? h('span.phase', { class: e.phase, style: 'margin-left:8px' }, C.phasesNoms[e.phase]) : null),
    h('div.bande-phases', ...e.phases.map((p, w) => h('span.phase', { class: `${p}${!e.avant && !e.fini && w === e.semaine ? ' en-cours' : ''}`, 'aria-label': `${C.semaineN(w + 1)} : ${C.phasesNoms[p]}` }, C.semaineN(w + 1)))),
    h('span', { style: 'font-size:14px' }, C.faitesSur(e.faites, e.total)),
    h('span.jauge', h('span', { class: 'objectif', style: `width:${e.total ? Math.round(e.faites / e.total * 100) : 0}%` })),
    lire(c, 'filRouge', '') && h('span', { style: 'font-size:14px' }, h('b', `${C.filRouge} : `), String(lire(c, 'filRouge', ''))),
    feux.length > 0 && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('b', { style: 'font-size:14px' }, C.feux),
      ...feux.map((f, i) => h('div.feu', { style: 'font-size:14px' }, h('span.rond', { class: av[i].atteint ? 'ok' : '' }),
        h('span', { style: 'flex:1' }, T.objectif.critere(f.cote, f.blocs, f.discipline, '')), h('b', T.objectif.avance(av[i].blocs, av[i].requis))))),
    tousVerts && h('div.rappel', { style: 'display:block;padding:10px 12px;font-size:14px' }, C.feuVert),
    tousVerts && h('button.btn.moyen', { on: { click: () => assistant(racine, ici, ici) } }, C.suivant));
}

/** @param {Element} c @param {() => void} apres */
export function enregistrerModele(c, apres) {
  panneau(C.enregistrerModele, fermer => {
    const nom = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', value: String(lire(c, 'titre', '')), maxlength: 60 }));
    // Q159 : pour un coach, des feux verts relatifs au niveau (« son niveau + n crans ») servent à d'autres grimpeurs
    /** @type {Array<{discipline: 'bloc'|'voie', cote: string, blocs: number, inclinaison?: string}>} */
    const feux = lire(c, 'feux', []);
    let relatif = estCoach() && feux.length > 0;
    const inter = h('button.carte-lien', { role: 'switch', 'aria-checked': String(relatif), on: { click: () => { relatif = !relatif; inter.setAttribute('aria-checked', String(relatif)); inter.querySelector('.interrupteur')?.setAttribute('aria-checked', String(relatif)); } } },
      h('span.corps', { style: 'gap:2px' }, h('b', C.relatif), h('span.petit', C.relatifAide)), h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(relatif) }));
    return [h('label.champ', C.nomModele, nom),
      estCoach() && feux.length > 0 && inter,
      h('button.btn.principal', { on: { click: async () => {
        const rel = relatif ? feux.map(f => {
          const e = COMMUNE[f.discipline]; const n = niveauConsolide(f.discipline, mesPassages(), coffre.trouver);
          return { discipline: f.discipline, crans: n ? e.indexOf(f.cote) - e.indexOf(n) : 1, blocs: f.blocs, ...(f.inclinaison ? { inclinaison: f.inclinaison } : {}) };
        }) : null;
        await ajouter('modele', { nom: nom.value.trim() || String(lire(c, 'titre', '')), semaines: lire(c, 'semaines', 8), jours: lire(c, 'jours', {}), phases: lire(c, 'phases', []), filRouge: lire(c, 'filRouge', ''), feux, feuxRelatifs: rel });
        fermer(); message(C.modeleEnregistre); apres();
      } } }, T.objectif.enregistrer)];
  });
}


