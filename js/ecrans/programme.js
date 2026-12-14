// Séances prévues : le programme (contenant interne, Q65), l'éditeur d'une séance prévue
// (jour, activité, titre, consigne, étapes une par ligne, répéter chaque semaine),
// « Au programme » pendant la séance et le résumé du plan dans le bilan.

import { h, afficher, message, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, supprimer } from '../session.js';
import { lire } from '../noyau/modele.js';
import { etapesDe, prevuesActives, repeter, suiviEtapes, marquerEtape, seanceDe } from '../noyau/plan.js';
import { disciplinesDe } from './salles.js';
import { panneauFiche, noterFait } from './bibliotheque.js';
import { fichesCitees } from '../noyau/assistant.js';

/** @typedef {import('../noyau/modele.js').Element} Element */

const P = T.plan;
const ACTIVITES = /** @type {const} */ (['bloc', 'voie', 'maison', 'course']);
const moi = () => monCarnet();
export const programmes = () => coffre.liste('programme').filter(p => p.carnet === moi());
export const programmeActif = () => programmes().filter(p => lire(p, 'actif', true)).sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)))[0];
export const prevues = () => prevuesActives(coffre.liste('prevue').filter(p => p.carnet === moi()), programmes());

/** Pastille de statut. @param {string} s */
const pastille = (s) => h('span.statut-prevue', { class: s }, s === 'faite' ? '✓' : s === 'sautee' ? '–' : s === 'aujourdhui' || s === 'en-cours' ? '●' : '○');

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
      prevue && h('button.btn.danger.moyen', { on: { click: async () => { const r = await supprimer([prevue]); retour(); message(P.supprimee, { annuler: async () => { await r(); retour(); } }); } } }, P.supprimer)),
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
      h('b', { style: 'flex:1' }, P.auProgramme(u.faites.length, u.total)), h('span.fleche', ouvert ? '▾' : '▸')),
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

/**
 * V2 (0.6.5) : « 1/3 » pour l'en-tête du bilan.
 * @param {Element} seance
 * @returns {string | null}
 */
export function planCourt(seance) {
  const prevue = prevueDe(seance);
  if (!prevue) return null;
  const u = suiviEtapes(seance, prevue);
  return u.total ? `${u.faites.length}/${u.total}` : null;
}

