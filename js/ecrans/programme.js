// Mon programme (v0.4) : séances prévues par semaine, éditeur simple (jour,
// activité, titre, consigne, étapes une par ligne, répéter chaque semaine),
// carte du jour sur Aujourd'hui, et « À faire » de la séance guidée.
// L'assistant qui construit un plan viendra en v0.5 (D7).

import { h, afficher, panneau, message, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { lundi } from '../noyau/calculs.js';
import { etapesDe, statut, prevuesActives, duJour, parSemaine, repeter, suiviEtapes, marquerEtape, seanceDe } from '../noyau/plan.js';
import { disciplinesDe } from './salles.js';
import { assistant, carteCycle, cycleEnCours } from './assistant.js';
import { ecranBibliotheque, panneauFiche, noterFait } from './bibliotheque.js';
import { fichesCitees } from '../noyau/assistant.js';

/** @typedef {import('../noyau/modele.js').Element} Element */

const P = T.plan;
const ACTIVITES = /** @type {const} */ (['bloc', 'voie', 'maison', 'course']);
/** @type {{ouvertes: Set<number>}} */
const etat = { ouvertes: new Set() };

/** @param {number} t @param {Intl.DateTimeFormatOptions} o */
const date = (t, o) => new Date(t).toLocaleDateString('fr-BE', o);
const moi = () => monCarnet();
export const programmes = () => coffre.liste('programme').filter(p => p.carnet === moi());
export const programmeActif = () => programmes().filter(p => lire(p, 'actif', true)).sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)))[0];
const mesSeances = () => coffre.liste('seance').filter(s => s.carnet === moi());
export const prevues = () => prevuesActives(coffre.liste('prevue').filter(p => p.carnet === moi()), programmes());

/** Pastille de statut. @param {string} s */
const pastille = (s) => h('span.statut-prevue', { class: s }, s === 'faite' ? '✓' : s === 'sautee' ? '–' : s === 'aujourdhui' || s === 'en-cours' ? '●' : '○');

/**
 * Carte « Au programme aujourd'hui » pour l'écran Aujourd'hui.
 * @param {(prevue: Element) => void} commencer  lance (ou reprend) la séance guidée
 * @param {() => void} ouvrirProgramme
 * @returns {HTMLElement|null}
 */
export function carteDuJour(commencer, ouvrirProgramme) {
  const prog = programmeActif();
  if (!prog) return null;
  const ps = prevues();
  const seances = mesSeances();
  const { aujourdhui, ensuite } = duJour(ps, seances);
  const semaine = parSemaine(ps, seances).find(w => w.lundi === lundi(Date.now()));
  const resume = semaine ? P.resumeSemaine(semaine.faites, semaine.prevues.length) : '';
  return h('section.carte.carte-jour',
    h('h2', P.duJour, h('button.btn.petit-btn', { on: { click: ouvrirProgramme } }, String(lire(prog, 'nom', P.titre)) + ' ›')),
    ...(aujourdhui.length ? aujourdhui.map(p => {
      const act = /** @type {typeof ACTIVITES[number]} */ (lire(p, 'activite', 'bloc'));
      const st = statut(p, seances);
      const n = etapesDe(p).length;
      return h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
        h('div', { style: 'display:flex;align-items:center;gap:10px' },
          h('span.icone-act', { class: act }, picto(PICTOS[act], { taille: 20, trait: 2.2 })),
          h('span', { style: 'flex:1;display:flex;flex-direction:column;gap:2px' }, h('b', { style: 'font-size:16px' }, String(lire(p, 'titre', ''))), h('span.petit', [T.seance.activites[act], P.nEtapes(n)].join(' · ')))),
        lire(p, 'consigne', '') && h('span', { style: 'font-size:14px;line-height:1.4' }, String(lire(p, 'consigne', ''))),
        h('button.btn.principal', { on: { click: () => commencer(p) } }, st === 'en-cours' ? P.reprendrePlan : P.commencerPlan));
    }) : [h('span.petit', P.rienAujourdhui)]),
    h('div', { style: 'display:flex;justify-content:space-between;gap:8px' },
      ensuite ? h('span.petit', P.ensuite(date(Number(lire(ensuite, 'jour', 0)), { weekday: 'long', day: 'numeric' }), String(lire(ensuite, 'titre', '')))) : h('span'),
      resume && h('span.petit', resume)));
}

/**
 * Écran « Mon programme ».
 * @param {HTMLElement} racine
 * @param {() => void} retour
 * @param {(seanceId: string) => void} ouvrirSeance  séance faite (journal)
 */
export function ecranProgramme(racine, retour, ouvrirSeance) {
  const ici = () => ecranProgramme(racine, retour, ouvrirSeance);
  const prog = programmeActif();
  if (!prog) {
    afficher(racine, h('section.ecran',
      h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', P.titre)),
      h('div.contenu', h('div.vide', picto(PICTOS.journal, { taille: 28 }), h('strong', P.aucun), h('span', P.aucunAide)),
        h('button.btn.tonal', { on: { click: () => assistant(racine, ici, ici) } }, T.cycle.construire)),
      h('div.bas', h('button.btn.principal', { on: { click: () => creerProgramme(racine, ici, ici) } }, P.creer))));
    return;
  }
  const options = () => panneau(P.options, fermer => [
    h('button.btn.moyen', { on: { click: () => { fermer(); creerProgramme(racine, ici, ici, prog); } } }, P.renommer),
    h('button.btn.moyen', { on: { click: () => { fermer(); creerProgramme(racine, ici, ici); } } }, P.nouveau),
    h('button.btn.danger.moyen', { on: { click: () => { fermer(); panneau(P.terminer, f2 => [h('p', { style: 'margin:0;line-height:1.45' }, P.terminerAide),
      h('button.btn.danger', { on: { click: async () => { await changer(prog, { actif: false }); f2(); message(P.termine); ici(); } } }, P.terminer)]); } } }, P.terminer)]);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', String(lire(prog, 'nom', P.titre))), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      (() => { const c = cycleEnCours(); return c ? carteCycle(racine, c, ici) : null; })(),
      h('button.btn.tonal', { on: { click: () => assistant(racine, ici, ici) } }, T.cycle.construire),
      h('p.aide', P.dansSeances)),
    h('div.bas', h('button.btn.principal', { on: { click: () => editeurPrevue(racine, ici, null, ouvrirSeance) } }, P.plusPrevue))));
}

/**
 * Créer (ou renommer) un programme.
 * @param {HTMLElement} racine @param {() => void} retour @param {() => void} fini @param {Element} [existant]
 */
export function creerProgramme(racine, retour, fini, existant) {
  const iso = (/** @type {number} */ t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const nom = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', value: existant ? String(lire(existant, 'nom', '')) : '', placeholder: P.nomExemple, maxlength: 60 }));
  const debut = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: iso(existant ? Number(lire(existant, 'debut', Date.now())) : Date.now()) }));
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', existant ? P.renommer : P.creer)),
    h('div.contenu', h('label.champ', P.nom, nom), !existant && h('label.champ', P.debut, debut)),
    h('div.bas', h('button.btn.principal', { on: { click: async () => {
      const n = nom.value.trim() || P.titre;
      if (existant) await changer(existant, { nom: n });
      else {
        for (const p of programmes().filter(x => lire(x, 'actif', true))) await changer(p, { actif: false });   // un seul programme suivi à la fois
        const [a, m, j] = (debut.value || iso(Date.now())).split('-').map(Number);
        await ajouter('programme', { nom: n, debut: new Date(a, m - 1, j).getTime(), actif: true });
      }
      fini();
    } } }, P.enregistrer))));
  nom.focus();
}

/**
 * Éditeur d'une séance prévue (nouvelle si prevue = null).
 * @param {HTMLElement} racine @param {() => void} retour @param {Element|null} prevue @param {(seanceId: string) => void} ouvrirSeance
 */
export function editeurPrevue(racine, retour, prevue, ouvrirSeance) {
  // 0.6.2 : plus d'écran « Créer un programme » ; le carnet en reçoit un à la première séance prévue.
  let prog = programmeActif();
  const iso = (/** @type {number} */ t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const e = {
    activite: /** @type {typeof ACTIVITES[number]} */ (prevue ? lire(prevue, 'activite', 'bloc') : 'bloc'),
    salle: prevue ? String(lire(prevue, 'salle', '')) : (coffre.liste('salle')[0]?.id ?? ''),
    semaines: 1
  };
  const jour = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: iso(prevue ? Number(lire(prevue, 'jour', Date.now())) : Date.now()) }));
  const titre = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', value: prevue ? String(lire(prevue, 'titre', '')) : '', placeholder: P.titreExemple, maxlength: 60 }));
  const consigne = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', value: prevue ? String(lire(prevue, 'consigne', '')) : '', placeholder: P.consigneExemple, maxlength: 160 }));
  const etapes = /** @type {HTMLTextAreaElement} */ (h('textarea.texte', { rows: 6, placeholder: P.etapesExemple.replace(/\\n/g, '\n') }));
  etapes.value = prevue ? etapesDe(prevue).join('\n') : '';
  const err = h('p.erreur', { role: 'alert' });
  const zone = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
  const dessiner = () => {
    const grimpe = e.activite === 'bloc' || e.activite === 'voie';
    const sallesOk = coffre.liste('salle').filter(x => disciplinesDe(x).includes(/** @type {any} */ (e.activite)));
    if (grimpe && !sallesOk.some(x => x.id === e.salle)) e.salle = sallesOk[0]?.id ?? '';
    zone.replaceChildren(...[
      h('div.boites', { role: 'group', 'aria-label': T.seance.activite, style: 'grid-template-columns:repeat(4,1fr)' },
        ...ACTIVITES.map(a => h('button.boite.activite', { class: a, 'aria-pressed': String(e.activite === a), style: 'min-height:64px;flex-direction:column', on: { click: () => { e.activite = a; dessiner(); } } }, picto(PICTOS[a], { taille: 22 }), T.seance.activites[a]))),
      grimpe && sallesOk.length > 0 && h('label.champ', T.seance.salle, h('select.choix-liste', { on: { change: (/** @type {Event} */ ev) => { e.salle = /** @type {HTMLSelectElement} */ (ev.target).value; } } },
        ...sallesOk.map(x => h('option', { value: x.id, selected: x.id === e.salle }, String(lire(x, 'nom', '')))))),
      !prevue && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', P.repeter),
        h('div.boites', { role: 'group', 'aria-label': P.repeter, style: 'grid-template-columns:repeat(5,1fr)' },
          ...[1, 2, 4, 6, 8].map(n => h('button.boite', { 'aria-pressed': String(e.semaines === n), style: 'min-height:44px', 'aria-label': P.fois(n), on: { click: () => { e.semaines = n; dessiner(); } } }, n === 1 ? '1×' : `${n} sem.`))))
    ].filter(x => x instanceof Node));
  };
  dessiner();
  const faite = prevue ? seanceDe(prevue, coffre.liste('seance')) : undefined;
  const enregistrer = async () => {
    if (!titre.value.trim()) { err.textContent = P.titreManque; titre.focus(); return; }
    const [a, m, j] = (jour.value || iso(Date.now())).split('-').map(Number);
    const j0 = new Date(a, m - 1, j).getTime();
    const grimpe = e.activite === 'bloc' || e.activite === 'voie';
    if (!prog) prog = await ajouter('programme', { nom: T.plan.titre, debut: Date.now(), actif: true });
    const valeurs = { programme: prog.id, activite: e.activite, salle: grimpe ? e.salle : '', titre: titre.value.trim(), consigne: consigne.value.trim(), etapes: etapes.value.split('\n').map(x => x.trim()).filter(Boolean) };
    if (prevue) await changer(prevue, { ...valeurs, jour: j0 });
    else for (const t of repeter(j0, e.semaines)) await ajouter('prevue', { ...valeurs, jour: t });
    retour();
  };
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', prevue ? P.modifierPrevue : P.prevue)),
    h('div.contenu',
      faite && h('button.carte-lien', { on: { click: () => ouvrirSeance(faite.id) } }, pastille('faite'), h('span.corps', h('b', P.voirFaite)), h('span.fleche', '›')),
      h('label.champ', P.jour, jour),
      zone,
      h('label.champ', P.titreSeance, titre), err,
      h('label.champ', P.consigne, consigne),
      h('label.champ', h('span', P.etapes, ' ', h('span.petit', `(${P.etapesAide})`)), etapes),
      prevue && h('button.btn.danger.moyen', { on: { click: async () => { await changer(prevue, { supprime: true }); message(P.supprimee); retour(); } } }, P.supprimer)),
    h('div.bas', h('button.btn.principal', { on: { click: enregistrer } }, P.enregistrer))));
}

/**
 * La séance prévue suivie par une séance en cours.
 * @param {Element} seance
 */
export function prevueDe(seance) {
  const id = String(lire(seance, 'prevue', ''));
  return id ? coffre.trouver(id) : undefined;
}

/**
 * Ligne « À faire · 1/4 › étape en cours » sous le chrono (séance guidée).
 * @param {Element} seance @param {() => void} apres
 */
export function ligneAFaire(seance, apres) {
  // Q73, Q75 : plus de séance guidée à part ; une carte « Au programme · n/N », repliée,
  // dont les étapes se cochent dans n'importe quel ordre (et se décochent).
  const prevue = prevueDe(seance);
  if (!prevue) return null;
  const u = suiviEtapes(seance, prevue);
  if (!u.total && !lire(prevue, 'consigne', '')) return null;
  const ouvert = auProgrammeOuvert.has(seance.id);
  const basculer = () => { if (ouvert) auProgrammeOuvert.delete(seance.id); else auProgrammeOuvert.add(seance.id); apres(); };
  return h('section.carte.au-programme', { style: 'gap:0' },
    h('button.ligne-titre', { 'aria-expanded': String(ouvert), on: { click: basculer } },
      h('b', { style: 'flex:1' }, P.auProgramme(u.faites.length, u.total)), h('span.fleche', ouvert ? '▴' : '▾')),
    ouvert && lire(prevue, 'consigne', '') && h('span.petit', { style: 'padding:6px 0' }, String(lire(prevue, 'consigne', ''))),
    ...(ouvert ? u.etapes.map((e, i) => {
      const fait = u.faites.includes(i);
      const f = fichesCitees(e)[0];
      return h('div.etape-coche', { class: fait ? 'fait' : '' },
        h('button.coche', { role: 'checkbox', 'aria-checked': String(fait), 'aria-label': e, on: { click: async () => { const s2 = coffre.trouver(seance.id) ?? seance; await changer(s2, marquerEtape(s2, i, fait ? 'aFaire' : 'fait')); if (!fait && f) await noterFait(f); apres(); } } }, fait ? '✓' : ''),
        h('span.lib', e),
        f && h('button.btn.petit-btn', { 'aria-label': f, on: { click: () => panneauFiche(f) } }, '›'));
    }) : []));
}

/** Cartes « Au programme » dépliées (par séance). */
const auProgrammeOuvert = new Set();

/**
 * Panneau « À faire » : consigne, étapes (✓ Fait · Plus tard · Reprendre).
 * @param {string} idSeance @param {() => void} apres
 */
export function panneauAFaire(idSeance, apres) {
  panneau(P.aFaire, fermer => {
    const contenu = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
    const dessiner = () => {
      const seance = coffre.trouver(idSeance);
      const prevue = seance && prevueDe(seance);
      if (!seance || !prevue) { fermer(); return; }
      const u = suiviEtapes(seance, prevue);
      /** @param {number} i @param {'fait'|'plusTard'|'aFaire'} e */
      const marquer = async (i, e) => {
        await changer(seance, marquerEtape(seance, i, e));
        if (e === 'fait') for (const nom of fichesCitees(u.etapes[i])) await noterFait(nom);   // la fiche citée compte comme faite
        dessiner(); apres();
      };
      contenu.replaceChildren(...[
        lire(prevue, 'consigne', '') && h('div.rappel', { style: 'display:block;padding:10px 12px;font-size:14px' }, String(lire(prevue, 'consigne', ''))),
        ...u.etapes.map((txt, i) => {
          const fait = u.faites.includes(i), tard = u.plusTard.includes(i);
          return h('div.etape', { class: fait ? 'faite' : i === u.enCours ? 'courante' : '' },
            h('span.num', fait ? '✓' : String(i + 1)),
            h('span', { style: 'flex:1;display:flex;flex-direction:column;gap:4px' }, h('span', txt), tard && h('span.petit', P.etatsEtape.plusTard),
              ...fichesCitees(txt).map(nom => h('button.btn.petit-btn', { style: 'align-self:flex-start', 'aria-label': `${T.biblio.voirFiche} : ${nom}`, on: { click: () => panneauFiche(nom) } }, `${T.biblio.voirFiche} ›`))),
            fait ? h('button.btn.petit-btn', { on: { click: () => marquer(i, 'aFaire') } }, P.remettre)
              : h('span', { style: 'display:flex;gap:6px' },
                tard ? h('button.btn.petit-btn', { on: { click: () => marquer(i, 'aFaire') } }, P.reprendre) : h('button.btn.petit-btn', { on: { click: () => marquer(i, 'plusTard') } }, P.plusTard),
                h('button.btn.petit-btn.fait', { 'aria-label': `${P.fait} : ${txt}`, on: { click: () => marquer(i, 'fait') } }, P.fait)));
        }),
        u.total > 0 && u.enCours === null && h('p.petit', { style: 'margin:0' }, P.toutFait)
      ].filter(x => x instanceof Node));
    };
    dessiner();
    return [contenu];
  });
}

/**
 * Pour le bilan : où en est le plan de cette séance.
 * @param {Element} seance
 */
export function resumePlan(seance) {
  const prevue = prevueDe(seance);
  if (!prevue) return null;
  const u = suiviEtapes(seance, prevue);
  if (!u.total) return null;
  const nonFaites = u.total - u.faites.length;
  return P.bilanEtapes(u.faites.length, u.total) + (nonFaites ? ` · ${P.sauteesFin(nonFaites)}` : '');
}

