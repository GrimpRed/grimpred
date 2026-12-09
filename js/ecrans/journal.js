// Journal (décisions du 8/12/2026) : par semaines (la semaine en cours
// dépliée, les autres repliées), segment Mois pour le calendrier ; séance
// passée (relire et modifier tout, sans limite) ; « + Séance passée » (seule la
// date compte) ; passage oublié.

import { h, afficher, picto, PICTOS, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { duree, hm, lundi, resume, JOUR } from '../noyau/calculs.js';
import { COULEURS } from '../noyau/echelles.js';
import { passagesDe } from './seance.js';
import { ecranBilan, EFFORT } from './bilan.js';
import { nomDuBloc, tuile } from './tuile.js';
import { disciplinesDe, echelleDe, blocsDe } from './salles.js';

/** @typedef {import('../noyau/modele.js').Element} Element */

const J = T.journal;
/** @type {{vue: 'semaines'|'mois', ouvertes: Set<number>, mois: number}} */
const etat = { vue: 'semaines', ouvertes: new Set(), mois: 0 };

/** Ouvre le Journal sur une semaine (depuis Progrès). @param {number} l lundi de la semaine */
export function montrerSemaine(l) { etat.vue = 'semaines'; etat.ouvertes.add(l); }

const mesSeances = () => coffre.liste('seance').filter(s => s.carnet === monCarnet() && lire(s, 'fin', 0))
  .sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)));

/** @param {number} t @param {Intl.DateTimeFormatOptions} o */
const date = (t, o) => new Date(t).toLocaleDateString('fr-BE', o);

/**
 * Carte d'une séance.
 * @param {Element} s
 * @param {() => void} ouvrir
 */
function carteSeance(s, ouvrir) {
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
 * Contenu de l'onglet Journal.
 * @param {HTMLElement} racine
 * @param {() => void} revenir
 * @returns {HTMLElement[]}
 */
export function ongletJournal(racine, revenir) {
  const seances = mesSeances();
  const ouvrir = (/** @type {Element} */ s) => () => seancePassee(racine, s.id, revenir);
  /** @type {HTMLElement[]} */
  let corps;
  if (etat.vue === 'semaines') {
    /** @type {Map<number, Element[]>} */
    const parSemaine = new Map();
    for (const s of seances) {
      const l = lundi(Number(lire(s, 'debut', 0)));
      parSemaine.set(l, [...(parSemaine.get(l) ?? []), s]);
    }
    const actuelle = lundi(Date.now());
    corps = [...parSemaine.entries()].map(([l, ss]) => {
      const ouverte = l === actuelle || etat.ouvertes.has(l);
      const tot = ss.reduce((t, s) => t + duree(s), 0);
      const titre = l === actuelle ? J.cetteSemaine : J.semaineDu(date(l, { day: 'numeric', month: 'short' }));
      if (ouverte) return h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
        h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline;padding:4px 2px 0' },
          l === actuelle ? h('b', titre) : h('button.btn.petit-btn', { 'aria-expanded': 'true', on: { click: () => { etat.ouvertes.delete(l); revenir(); } } }, '▾ ' + titre),
          h('span.petit', J.resumeSemaine(ss.length, hm(tot)))),
        ...ss.map(s => carteSeance(s, ouvrir(s))));
      return h('div.repli', h('button.tete', { 'aria-expanded': 'false', on: { click: () => { etat.ouvertes.add(l); revenir(); } } },
        h('span', { style: 'color:var(--gris)' }, '▸'), h('span', { style: 'flex:1' }, titre), h('span.resume', J.resumeSemaine(ss.length, hm(tot)))));
    });
  } else {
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
    corps = [h('section.carte',
      h('div', { style: 'display:flex;align-items:center;justify-content:space-between' },
        h('button.btn.petit-btn', { 'aria-label': J.moisPrecedent, on: { click: () => { etat.mois--; revenir(); } } }, '‹'),
        h('b', date(debut, { month: 'long', year: 'numeric' })),
        h('button.btn.petit-btn', { 'aria-label': J.moisSuivant, on: { click: () => { etat.mois++; revenir(); } } }, '›')),
      h('div.cal', ...T.aujourdhui.jours.map(x => h('span.entete-cal', x)), ...cases)),
    ...duMois.map(s => carteSeance(s, ouvrir(s)))];
  }
  return [
    h('header.entete', h('h1.grand', J.titre)),
    h('div.contenu',
      h('div.segments', { role: 'group', 'aria-label': J.vue },
        h('button', { 'aria-pressed': String(etat.vue === 'semaines'), on: { click: () => { etat.vue = 'semaines'; revenir(); } } }, J.semaines),
        h('button', { 'aria-pressed': String(etat.vue === 'mois'), on: { click: () => { etat.vue = 'mois'; revenir(); } } }, J.mois)),
      h('button.btn.ajout.moyen', { on: { click: () => nouvelleSeancePassee(racine, revenir) } }, J.plusSeancePassee),
      seances.length === 0 && h('div.vide', picto(PICTOS.journal, { taille: 28 }), h('strong', J.vide), h('span', J.aide)),
      ...corps)
  ];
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
    h('button.btn.danger.moyen', { on: { click: async () => { await changer(p, { supprime: true }); fermer(); ici(); } } }, J.supprimerPassage)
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

  const options = () => panneau(J.options, fermer => [
    h('button.btn.danger.moyen', { on: { click: () => { fermer(); panneau(J.supprimerSeance, f2 => [
      h('p', { style: 'margin:0' }, J.supprimerSeanceAide),
      h('button.btn.danger', { on: { click: async () => { for (const p of ps) await changer(p, { supprime: true }); await changer(s, { supprime: true }); f2(); retour(); message(J.seanceSupprimee); } } }, J.supprimerOui)]); } } }, J.supprimerSeance)
  ]);

  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', date(Number(lire(s, 'debut', 0)), { weekday: 'long', day: 'numeric', month: 'short' })), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('section.carte',
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center' },
          h('span.pilule', { class: act }, T.seance.activites[/** @type {keyof typeof T.seance.activites} */ (act)]),
          h('span.petit', { style: 'font-weight:600' }, `${heure(Number(lire(s, 'debut', 0)))} – ${heure(Number(lire(s, 'fin', 0)))}`)),
        h('span', { style: 'font-size:14px' }, h('b', salle ? String(lire(salle, 'nom', '')) : ''), ` ${hm(r.duree)}`, (act === 'bloc' || act === 'voie') ? ` · ${J.nbPassages(r.passages, r.ok)}` : '')),
      h('button.carte-lien', { on: { click: () => ecranBilan(racine, id, ici) } },
        h('span.corps', { style: 'gap:4px' }, h('b', J.bilan),
          h('span.petit', [lire(s, 'effort', 0) ? J.effortSur10(Number(lire(s, 'effort', 0))) : '', lire(s, 'forme', '') ? T.bilan.formes[/** @type {keyof typeof T.bilan.formes} */ (lire(s, 'forme', ''))] : '', lire(s, 'bilanFait', false) ? '' : J.aCompleter].filter(Boolean).join(' · ') || J.vide2),
          lire(s, 'appris', '') && h('span', { style: 'font-size:14px' }, h('span.petit', J.appris), String(lire(s, 'appris', ''))),
          lire(s, 'prochaineFois', '') && h('span', { style: 'font-size:14px' }, h('span.petit', J.prochaine), String(lire(s, 'prochaineFois', '')))),
        h('span.fleche', '✎')),
      douleurs.length > 0 && h('section.carte', h('h2', T.seance.douleur), ...douleurs.map(d => h('span', { style: 'font-size:14px' },
        `${T.seance.zones[/** @type {keyof typeof T.seance.zones} */ (lire(d, 'zone', 'autre'))]} ${T.seance.cotes[/** @type {keyof typeof T.seance.cotes} */ (lire(d, 'cote', 'gauche'))].toLowerCase()} : ${lire(d, 'intensite', 0)}/10`))),
      (act === 'bloc' || act === 'voie') && h('section.repli', { 'open-repli': '' },
        h('div.tete', { style: 'min-height:44px;display:flex;align-items:center;gap:10px;padding:0 14px;background:var(--tete);font-weight:700' }, h('span', { style: 'flex:1' }, J.passages), h('span.resume', J.toucherModifier)),
        ...ps.map(p => {
          const b = coffre.trouver(String(lire(p, 'bloc', '')));
          const c = COULEURS[/** @type {keyof typeof COULEURS} */ (b ? lire(b, 'couleur', 'blanc') : 'blanc')] ?? COULEURS.blanc;
          const res = String(lire(p, 'resultat', ''));
          return h('button.ligne', { on: { click: () => modifierPassage(p) } },
            h('span.petit', { style: 'width:40px' }, heure(Number(lire(p, 'heure', 0)))),
            h('span.mini', { style: `background:${c.fond};color:${c.encre}` }, String(b ? lire(b, 'niveau', '') : lire(p, 'cote', ''))),
            h('span', { style: 'flex:1;font-weight:600' }, b ? nomDuBloc(b) : T.seance.sansBloc(String(lire(p, 'cote', '')))),
            h('span.marque-ligne', { class: res === 'ok' ? 'ok' : res === 'echec' ? 'echec' : 'sec' }, res === 'ok' ? '✓' : res === 'sec' ? 's' : '✗'));
        })),
      (act === 'bloc' || act === 'voie') && salle && h('button.btn.ajout.moyen', { on: { click: passageOublie } }, J.plusPassage))));
  if (o.ajout) passageOublie();
}

/**
 * « + Séance passée » : seule la date compte.
 * @param {HTMLElement} racine
 * @param {() => void} retour
 */
function nouvelleSeancePassee(racine, retour) {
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
