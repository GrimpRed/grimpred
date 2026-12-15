// Journal (décisions du 8/12/2026) : par semaines (la semaine en cours
// dépliée, les autres repliées), segment Mois pour le calendrier ; séance
// passée (relire et modifier tout, sans limite) ; « + Séance passée » (seule la
// date compte) ; passage oublié.

import { h, afficher, picto, PICTOS, panneau, message } from './dom.js';
import { T } from '../textes.js';
import { carteEnGros } from './engros.js';
import { carteMot, motDe, ecrireMot, peutEcrire } from './motcoach.js';
import { resumePlan } from './programme.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, supprimer } from '../session.js';
import { lire } from '../noyau/modele.js';
import { duree, hm, resume, JOUR } from '../noyau/calculs.js';
import { teinte } from '../noyau/echelles.js';
import { passagesDe, panneauDouleur } from './seance.js';
import { ecranBilan, EFFORT } from './bilan.js';
import { nomDuBloc, tuile, court } from './tuile.js';
import { disciplinesDe, echelleDe, blocsDe } from './salles.js';

/** @typedef {import('../noyau/modele.js').Element} Element */

const J = T.journal;
/** @type {{mois: number}} */
const etat = { mois: 0 };


const mesSeances = () => coffre.liste('seance').filter(s => s.carnet === monCarnet() && lire(s, 'fin', 0))
  .sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)));

/** @param {number} t @param {Intl.DateTimeFormatOptions} o */
const date = (t, o) => new Date(t).toLocaleDateString('fr-BE', o);

/**
 * Carte d'une séance.
 * @param {Element} s
 * @param {() => void} ouvrir
 */
export function carteSeance(s, ouvrir) {
  const act = String(lire(s, 'activite', 'bloc'));
  const salle = coffre.trouver(String(lire(s, 'salle', '')));
  const r = resume(s, passagesDe(s.id), coffre.trouver);
  const e = Number(lire(s, 'effort', 0));
  const infos = [salle ? String(lire(salle, 'nom', '')) : T.seance.activites[/** @type {keyof typeof T.seance.activites} */ (act)], hm(duree(s))];
  if (act === 'bloc' || act === 'voie') infos.push(J.nbPassages(r.passages, r.ok));
  if (act === 'course' && lire(s, 'distance', '')) infos.push(`${lire(s, 'distance', '')} km`);
  return h('button.carte-lien', { style: 'padding:11px 12px', on: { click: ouvrir } },
    h('span.icone-act', { class: act }, picto(PICTOS[/** @type {keyof typeof PICTOS} */ (act)], { taille: 20, trait: 2.2 })),
    h('span.corps', { style: 'gap:2px' }, h('b', { style: 'font-size:15px' }, date(Number(lire(s, 'debut', 0)), { weekday: 'long', day: 'numeric', month: 'short' })), h('span.petit', infos.join(' · '))),
    e > 0 && h('span.barres', { 'aria-label': J.effortSur10(e) }, ...EFFORT.map((c, i) => h('span', { style: `height:${6 + i}px;background:${i < e ? c : 'var(--creux)'}` }))),
    !lire(s, 'bilanFait', false) && h('span.petit', { style: 'font-weight:700;color:var(--action-texte)' }, J.aCompleter),
    h('span.fleche', '›'));
}

/**
 * Vue du mois (calendrier), ouverte depuis Séances.
 * @param {HTMLElement} racine
 * @param {() => void} retour
 */
export function vueMois(racine, retour) {
  const ici = () => vueMois(racine, retour);
  const seances = mesSeances();
  const ouvrir = (/** @type {Element} */ s) => () => seancePassee(racine, s.id, ici);
  const base = new Date(); base.setDate(1); base.setHours(0, 0, 0, 0); base.setMonth(base.getMonth() + etat.mois);
  const debut = base.getTime();
  const fin = new Date(base.getFullYear(), base.getMonth() + 1, 1).getTime();
  const decalage = (base.getDay() + 6) % 7;
  const nbJours = Math.round((fin - debut) / JOUR);
  const duMois = seances.filter(s => { const t = Number(lire(s, 'debut', 0)); return t >= debut && t < fin; });
  const cases = Array.from({ length: Math.ceil((decalage + nbJours) / 7) * 7 }, (_, i) => {
    const j = i - decalage + 1;
    if (j < 1 || j > nbJours) return h('span');
    const ss = duMois.filter(s => new Date(Number(lire(s, 'debut', 0))).getDate() === j);
    const contenu = [String(j), h('span.points-jour', ...ss.map(s => h('span', { class: String(lire(s, 'activite', '')) })))];
    return ss.length
      ? h('button.jour-cal', { 'aria-label': J.jourAvec(j, ss.length), on: { click: ouvrir(ss[0]) } }, ...contenu)
      : h('span.jour-cal', ...contenu);
  });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: () => { etat.mois = 0; retour(); } } }, '‹'), h('h1', J.mois)),
    h('div.contenu',
      h('section.carte',
        h('div', { style: 'display:flex;align-items:center;justify-content:space-between' },
          h('button.btn.petit-btn.fleche-nav', { 'aria-label': J.moisPrecedent, on: { click: () => { etat.mois--; ici(); } } }, '‹'),
          h('b', date(debut, { month: 'long', year: 'numeric' })),
          h('button.btn.petit-btn.fleche-nav', { 'aria-label': J.moisSuivant, on: { click: () => { etat.mois++; ici(); } } }, '›')),
        h('div.cal', ...T.aujourdhui.jours.map(x => h('span.entete-cal', x)), ...cases)),
      ...duMois.map(s => carteSeance(s, ouvrir(s))))));
}

/**
 * Séance passée : relire et modifier.
 * @param {HTMLElement} racine
 * @param {string} id
 * @param {() => void} retour
 * @param {{ajout?: boolean}} [o]
 */
export function seancePassee(racine, id, retour, o = {}) {
  const s = coffre.trouver(id);
  if (!s) { retour(); return; }
  const ici = () => seancePassee(racine, id, retour);
  const act = String(lire(s, 'activite', 'bloc'));
  const salle = coffre.trouver(String(lire(s, 'salle', '')));
  const ps = passagesDe(id);
  const douleurs = coffre.liste('douleur').filter(d => lire(d, 'seance') === id);
  const r = resume(s, ps, coffre.trouver);
  const heure = (/** @type {number} */ t) => new Date(t).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });

  /** @param {Element} p */
  const modifierPassage = (p) => panneau(J.passage, fermer => [
    h('div.rangee', { style: 'flex-wrap:nowrap' },
      ...(/** @type {const} */ ([['ok', '✓', T.seance.reussi], ['sec', 'sec', T.seance.sec], ['echec', '✗', T.seance.echoue]])).map(([k, sym, lib]) =>
        h('button.btn.resultat', { class: k === 'ok' ? 'ok' : k === 'echec' ? 'echec' : '', 'aria-label': lib, 'aria-pressed': String(lire(p, 'resultat') === k), on: { click: async () => { await changer(p, { resultat: k }); fermer(); ici(); } } }, sym))),
    h('button.btn.danger.moyen', { on: { click: async () => { const r = await supprimer([p]); fermer(); ici(); message(J.passageSupprime, { annuler: async () => { await r(); ici(); } }); } } }, J.supprimerPassage)
  ]);

  const passageOublie = () => {
    if (!salle) return;
    const d = /** @type {any} */ (act);
    const ech = echelleDe(salle, d);
    const blocs = blocsDe(salle.id).filter(b => lire(b, 'discipline', 'bloc') === act && !lire(b, 'archive', false));
    panneau(J.passageOublie, fermer => [h('div.grille', ...blocs.map(b => tuile(b, ech, { onclick: () => { fermer(); resultat(b); } })))]);
  };
  /** @param {Element} b */
  const resultat = (b) => panneau(nomDuBloc(b), fermer => [h('div.rangee', { style: 'flex-wrap:nowrap' },
    ...(/** @type {const} */ ([['ok', '✓', T.seance.reussi], ['sec', 'sec', T.seance.sec], ['echec', '✗', T.seance.echoue]])).map(([k, sym, lib]) =>
      h('button.btn.resultat', { class: k === 'ok' ? 'ok' : k === 'echec' ? 'echec' : '', 'aria-label': lib, on: { click: async () => {
        const quand = Number(lire(s, 'fin', 0)) || Number(lire(s, 'debut', 0));
        await ajouter('passage', { seance: id, bloc: b.id, resultat: k, heure: quand, discipline: act, salle: salle?.id ?? '' });
        fermer(); ici();
      } } }, sym)))]);

  const options = () => panneau(J.options, fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); ecranBilan(racine, id, ici); } } }, h('span.lib', J.modifierSeance, h('span.petit', J.modifierSeanceAide)), h('span.val', '›')),
    // Q156 : le coach écrit un mot sur le bilan de son grimpeur
    peutEcrire() && h('button.ligne', { on: { click: () => { fermer(); ecrireMot(s, ici); } } }, h('span.lib', motDe(s) ? T.motCoach.modifier : T.motCoach.plus), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); panneau(J.supprimerSeance, f2 => [
      h('p', { style: 'margin:0' }, J.supprimerSeanceAide),
      h('button.btn.danger', { on: { click: async () => { const r = await supprimer([...ps, s]); f2(); retour(); message(J.seanceSupprimee, { annuler: async () => { await r(); retour(); } }); } } }, J.supprimerOui)]); } } },
      h('span.lib', { style: 'color:var(--echec-texte)' }, J.supprimerSeance)))]);

  const grimpe = act === 'bloc' || act === 'voie';
  const prevue = lire(s, 'prevue', '') ? coffre.trouver(String(lire(s, 'prevue', ''))) : undefined;
  const titre = prevue ? String(lire(prevue, 'titre', '')) || T.seance.activites[/** @type {keyof typeof T.seance.activites} */ (act)] : T.seance.activites[/** @type {keyof typeof T.seance.activites} */ (act)];
  const plan = resumePlan(s);
  const chiffre = (/** @type {string} */ v, /** @type {string} */ l) => h('span.chiffre-bref', h('b', v), h('span.petit', l));
  const nomZoneD = (/** @type {Element} */ d) => `${T.seance.zones[/** @type {keyof typeof T.seance.zones} */ (lire(d, 'zone', 'autre'))]} ${String(lire(d, 'cote', '')) === 'deux' ? '' : T.seance.cotes[/** @type {keyof typeof T.seance.cotes} */ (lire(d, 'cote', 'gauche'))].toLowerCase()}`;
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', J.seance), h('button.icone', { 'aria-label': J.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      // Q61 : en-tête à la couleur de l'activité
      h('section.entete-act', { class: act },
        h('span.ligne-titre', h('span.pilule-claire', T.seance.activites[/** @type {keyof typeof T.seance.activites} */ (act)]),
          h('span.petit', [date(Number(lire(s, 'debut', 0)), { weekday: 'short', day: 'numeric', month: 'short' }), `${heure(Number(lire(s, 'debut', 0)))} – ${heure(Number(lire(s, 'fin', 0)))}`, salle ? String(lire(salle, 'nom', '')) : ''].filter(Boolean).join(' · '))),
        titre !== T.seance.activites[/** @type {keyof typeof T.seance.activites} */ (act)] && h('b.titre-act', titre), // V4
        h('span.petit', [hm(r.duree), lire(s, 'effort', 0) ? J.effortSur10(Number(lire(s, 'effort', 0))) : '', lire(s, 'forme', '') ? T.bilan.formes[/** @type {keyof typeof T.bilan.formes} */ (lire(s, 'forme', ''))] : ''].filter(Boolean).join(' · '))),
      carteMot(s),
      // En bref
      (grimpe || plan) && h('section.carte', h('b', J.enBref),
        h('div.chiffres-bref',
          grimpe && chiffre(`${r.ok}/${r.passages}`, T.bilan.reussisEssayes),
          grimpe && chiffre(r.meilleure?.eq ?? '—', J.coteMax),
          plan && chiffre(String(plan).replace(/^\D*/, '').split(' ').slice(0, 3).join(' '), T.bilan.plan))),
      // Q162 : « En gros », pour une séance notée après coup
      grimpe && carteEnGros(s),
      // Q62 : « + » à droite du titre
      grimpe && h('section.carte', { style: 'gap:0' },
        h('div.ligne-titre-carte', h('b', J.passages), salle && h('button.btn.ajout.petit-btn', { 'aria-label': J.plusPassage, on: { click: passageOublie } }, '+')),
        ...(ps.some(p => !lire(p, 'enGros', false)) ? [...ps].filter(p => !lire(p, 'enGros', false)).reverse().map(p => {  // Q31 : le plus récent en haut
          const b = coffre.trouver(String(lire(p, 'bloc', '')));
          const c = teinte(String(b ? lire(b, 'couleur', 'blanc') : 'blanc'), String(b ? lire(b, 'nuance', '') : ''));
          const res = String(lire(p, 'resultat', ''));
          return h('button.ligne', { style: 'padding:8px 0', on: { click: () => modifierPassage(p) } },
            h('span.mini', { style: `background:${c.fond};color:${c.encre}` }, court(String(b ? lire(b, 'niveau', '') : lire(p, 'cote', '')))),
            h('span', { style: 'flex:1;font-weight:600' }, b ? nomDuBloc(b) : T.seance.sansBloc(String(lire(p, 'cote', '')))),
            h('span.petit', heure(Number(lire(p, 'heure', 0)))),
            h('span.marque-ligne', { class: res === 'ok' ? 'ok' : res === 'echec' ? 'echec' : 'sec' }, res === 'ok' ? '✓' : res === 'sec' ? 's' : '✗'));
        }) : [h('span.petit', J.aucunPassage)])),
      h('section.carte', { style: 'gap:4px' },
        h('div.ligne-titre-carte', h('b', douleurs.length ? T.seance.douleur : J.aucuneDouleur), h('button.btn.ajout.petit-btn', { 'aria-label': J.plusDouleur, on: { click: () => panneauDouleur(id, ici, Number(lire(s, 'fin', 0)) || Number(lire(s, 'debut', 0))) } }, '+')),
        ...douleurs.map(d => h('span', { style: 'font-size:14px' }, `${nomZoneD(d)} : ${lire(d, 'intensite', 0)}/10`))),
      h('button.carte-lien', { on: { click: () => ecranBilan(racine, id, ici) } },
        h('span.corps', { style: 'gap:4px' }, h('b', J.bilan),
          lire(s, 'prochaineFois', '') && h('span', { style: 'font-size:14px' }, h('span.petit', J.prochaine), String(lire(s, 'prochaineFois', ''))),
          lire(s, 'appris', '') && h('span', { style: 'font-size:14px' }, h('span.petit', J.appris), String(lire(s, 'appris', ''))),
          !lire(s, 'bilanFait', false) && h('span.petit', { style: 'font-weight:700;color:var(--action-texte)' }, J.aCompleter)),
        h('span.fleche', '›')))));
  if (o.ajout) passageOublie();
}

/**
 * « + Séance passée » : seule la date compte.
 * @param {HTMLElement} racine
 * @param {() => void} retour
 */
export function nouvelleSeancePassee(racine, retour) {
  const hier = new Date(Date.now() - JOUR);
  const iso = (/** @type {Date} */ d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const etat2 = { activite: 'bloc', salle: coffre.liste('salle')[0]?.id ?? '' };
  const champDate = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: iso(hier), max: iso(new Date()) }));
  const champHeure = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'time', value: '18:00' }));
  const champDuree = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'number', inputmode: 'numeric', min: 0, max: 600, placeholder: J.dureeExemple }));
  const err = h('p.erreur', { role: 'alert' });
  const zone = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
  const dessiner = () => {
    const sallesOk = coffre.liste('salle').filter(x => disciplinesDe(x).includes(/** @type {any} */ (etat2.activite)));
    if (!sallesOk.some(x => x.id === etat2.salle)) etat2.salle = sallesOk[0]?.id ?? '';
    const grimpe = etat2.activite === 'bloc' || etat2.activite === 'voie';
    zone.replaceChildren(...[
      h('div.boites', { role: 'group', 'aria-label': T.seance.activite, style: 'grid-template-columns:repeat(4,1fr)' },
        ...(/** @type {const} */ (['bloc', 'voie', 'maison', 'course'])).map(a => h('button.boite.activite', { class: a, 'aria-pressed': String(etat2.activite === a), style: 'min-height:64px;flex-direction:column', on: { click: () => { etat2.activite = a; dessiner(); } } }, picto(PICTOS[a], { taille: 22 }), T.seance.activites[a]))),
      grimpe && sallesOk.length > 0 && h('label.champ', T.seance.salle, h('select.choix-liste', { on: { change: (/** @type {Event} */ e) => { etat2.salle = /** @type {HTMLSelectElement} */ (e.target).value; } } },
        ...sallesOk.map(x => h('option', { value: x.id, selected: x.id === etat2.salle }, String(lire(x, 'nom', ''))))))
    ].filter(x => x instanceof Node));
  };
  dessiner();
  const creer = async () => {
    if (!champDate.value) { err.textContent = J.dateManque; champDate.focus(); return; }
    const [a, m, j] = champDate.value.split('-').map(Number);
    const [hh, mm] = (champHeure.value || '18:00').split(':').map(Number);
    const debut = new Date(a, m - 1, j, hh, mm).getTime();
    const min = Math.max(0, Number(champDuree.value) || 0);
    const grimpe = etat2.activite === 'bloc' || etat2.activite === 'voie';
    const s = await ajouter('seance', { activite: etat2.activite, salle: grimpe ? etat2.salle : '', debut, fin: debut + min * 60_000, pauses: [], bilanFait: false, ajoutee: true });
    seancePassee(racine, s.id, retour, { ajout: grimpe && !!etat2.salle });
  };
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', J.seancePassee)),
    h('div.contenu',
      h('p.aide', J.seancePasseeAide),
      h('label.champ', J.date, champDate), err,
      zone,
      h('div.rangee', h('label.champ', { style: 'flex:1' }, J.heureDebut, champHeure), h('label.champ', { style: 'flex:1' }, J.dureeMin, champDuree)),
      h('p.petit', J.ensuite)),
    h('div.bas', h('button.btn.principal', { on: { click: creer } }, J.creerEtNoter))));
}
