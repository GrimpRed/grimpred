// La séance (décisions du 8/12/2026) : démarrer depuis Aujourd'hui (panneau),
// noter au pouce (panneau en bas, grille qui ne bouge pas, 4 tuiles par ligne),
// fil de séance sous le chrono avec ↶, secteurs en segments, « + bloc » et
// « + cote sans bloc », ressenti 5 s après ✓, chrono avec pause, minuteur de
// repos, douleur, fin de séance → bilan. Jamais de message après un passage.

import { ICO } from './tuiles.js';
import { h, afficher, picto, PICTOS, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, choisirCarnet, proprietaire, supprimer } from '../session.js';
import { estCoach, grimpeurs, grimpeurDe, pastille, nomDuCarnet } from './coach.js';
import { nouvelId } from '../noyau/ids.js';
import { lire } from '../noyau/modele.js';
import { duree, chrono, hm, niveauConsolide } from '../noyau/calculs.js';
import { COMMUNE } from '../noyau/echelles.js';
import { duJour, seanceDe, etapesDe, dureeHabituelle } from '../noyau/plan.js';
import { prevues, ligneAFaire, prevueDe } from './programme.js';
import { teinte } from '../noyau/echelles.js';
import { tuile, nomDuBloc, court } from './tuile.js';
import { disciplinesDe, echelleDe, blocsDe, secteursDe, panneauBloc } from './salles.js';
import { vibrer } from '../adaptateurs/vibrer.js';
import { garderEveille } from '../adaptateurs/eveil.js';
import { carteMot } from './motcoach.js';
import { preparerSon, bip } from '../adaptateurs/son.js';
import { FORME, batterie } from './bilan.js';
import { COULEURS_SALLES } from './salles.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {'bloc'|'voie'|'maison'|'course'} Activite */

const X = T.seance;
const ACTIVITES = /** @type {const} */ (['bloc', 'voie', 'maison', 'course']);

/** @type {number|undefined} */
let minuterie;

/** Repos par défaut d'une activité, en minutes (Q148 : Bloc 3, Voie 5, réglable). @param {string} act */
export function reposParDefaut(act) { return Number(localStorage.getItem('grimpred-repos-' + act)) || (act === 'voie' ? 5 : 3); }

/**
 * Panneau « Nouvelle séance ». Avec une séance prévue (v0.4), l'activité et la
 * salle viennent du plan ; s'il y en a une aujourd'hui, on peut la suivre ou
 * faire une séance libre.
 * @param {(seance: Element) => void} fini
 * @param {Element} [prevueChoisie]
 */
export function demarrerSeance(fini, prevueChoisie) {
  const profil = coffre.liste('profil').find(p => p.carnet === monCarnet());
  const salles = coffre.liste('salle');
  const duJourListe = duJour(prevues(), coffre.liste('seance').filter(s => s.carnet === monCarnet())).aujourdhui.filter(p => !seanceDe(p, coffre.liste('seance')));
  // Q68 : forme du jour déjà donnée aujourd'hui (autre séance) = reprise d'office
  const minuitJ = new Date().setHours(0, 0, 0, 0);
  const formeDuJour = coffre.liste('seance').filter(s => s.carnet === monCarnet() && Number(lire(s, 'debut', 0)) >= minuitJ && lire(s, 'forme', '')).map(s => String(lire(s, 'forme', '')))[0] ?? '';
  /** @type {{activite: Activite, salle: string, assurage: string, prevue: Element|undefined, forme: string}} */
  const etat = {
    forme: formeDuJour,
    activite: /** @type {Activite} */ (profil ? lire(profil, 'discipline', 'bloc') : 'bloc'),
    salle: '',
    assurage: 'moulinette',
    prevue: prevueChoisie ?? duJourListe[0]
  };
  // R20 : la salle proposée est la dernière utilisée pour cette activité ;
  // le profil ne sert que tant qu'aucune séance n'a été faite.
  const salleDe = (/** @type {Activite} */ a) => {
    const derniere = coffre.liste('seance').filter(s => s.carnet === monCarnet() && String(lire(s, 'activite', '')) === a && lire(s, 'salle', ''))
      .sort((x, y) => Number(lire(y, 'debut', 0)) - Number(lire(x, 'debut', 0)))[0];
    const id = derniere ? String(lire(derniere, 'salle', '')) : String(profil ? lire(profil, 'salle', '') : '');
    return salles.some(s => s.id === id) ? id : '';
  };
  etat.salle = salleDe(etat.activite);
  const suivrePlan = (/** @type {Element|undefined} */ p) => {
    etat.prevue = p;
    if (p) { etat.activite = /** @type {Activite} */ (lire(p, 'activite', etat.activite)); if (lire(p, 'salle', '')) etat.salle = String(lire(p, 'salle', '')); }
  };
  suivrePlan(etat.prevue);
  const choixPlan = duJourListe.length > 0 || prevueChoisie;
  const derniere = coffre.liste('seance').filter(s => s.carnet === monCarnet() && lire(s, 'prochaineFois', '')).sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)))[0];
  const zone = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
  // v0.6 : séance de groupe (coach) — les carnets des grimpeurs présents.
  /** @type {Set<string>} */
  const groupe = new Set();
  const avecGroupe = estCoach() && grimpeurs().length > 0;
  const dessiner = () => {
    const avecSalle = etat.activite === 'bloc' || etat.activite === 'voie';
    const sallesOk = salles.filter(s => disciplinesDe(s).includes(/** @type {any} */ (etat.activite)));
    if (avecSalle && !sallesOk.some(s => s.id === etat.salle)) etat.salle = sallesOk[0]?.id ?? '';
    const options = prevueChoisie ? [prevueChoisie] : duJourListe;
    zone.replaceChildren(...[
      avecGroupe && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', T.coach.groupe),
        h('div.rangee-initiales', { role: 'group', 'aria-label': T.coach.groupe },
          ...[proprietaire(), ...grimpeurs().map(g => String(lire(g, 'carnetId', '')))].map(c => h('button.initiale-btn', { 'aria-pressed': String(groupe.has(c)), 'aria-label': c === proprietaire() ? T.coach.monCarnet : String(lire(/** @type {Element} */ (grimpeurDe(c)), 'prenom', '')),
            on: { click: () => { if (groupe.has(c)) groupe.delete(c); else groupe.add(c); dessiner(); } } }, pastille(grimpeurDe(c), groupe.has(c)), h('span', c === proprietaire() ? T.coach.monCarnet : String(lire(/** @type {Element} */ (grimpeurDe(c)), 'prenom', '')))))),
        groupe.size > 0 && h('span.petit', T.coach.groupeAide)),
      groupe.size === 0 && choixPlan && h('div.segments', { role: 'group', 'aria-label': T.plan.suivre },
        ...options.map(p => h('button', { 'aria-pressed': String(etat.prevue?.id === p.id), on: { click: () => { suivrePlan(p); dessiner(); } } }, String(lire(p, 'titre', T.plan.suivre)))),
        h('button', { 'aria-pressed': String(!etat.prevue), on: { click: () => { etat.prevue = undefined; dessiner(); } } }, T.plan.libre)),
      etat.prevue && h('span.petit', [T.plan.nEtapes(etapesDe(etat.prevue).length), String(lire(etat.prevue, 'consigne', ''))].filter(Boolean).join(' · ')),
      h('div.boites', { role: 'group', 'aria-label': X.activite, style: 'grid-template-columns:repeat(4,1fr)' },
        ...ACTIVITES.map(a => h('button.boite.activite', { class: a, 'aria-pressed': String(etat.activite === a), style: 'min-height:64px;flex-direction:column', on: { click: () => { etat.activite = a; etat.salle = salleDe(a); dessiner(); } } },
          picto(PICTOS[a], { taille: 22 }), X.activites[a]))),
      avecSalle && (sallesOk.length ? ligneSalle(sallesOk, etat.salle, (/** @type {string} */ id) => { etat.salle = id; dessiner(); }) : h('p.aide', X.sansSalle)),
      etat.activite === 'voie' && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', X.assurage),
        h('div.segments', { role: 'group', 'aria-label': X.assurage }, ...Object.entries(X.assurages).map(([k, lib]) =>
          h('button', { 'aria-pressed': String(etat.assurage === k), on: { click: () => { etat.assurage = k; dessiner(); } } }, lib))))
,
      h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', `${T.bilan.forme} · ${X.facultatif}`),
        h('div.boites', { role: 'radiogroup', 'aria-label': T.bilan.forme, style: 'grid-template-columns:repeat(3,1fr)' },
          ...Object.entries(FORME).map(([k, f]) => h('button.boite.forme', { role: 'radio', 'aria-checked': String(etat.forme === k), class: etat.forme === k ? 'choisi' : '', style: `background:${f.fond};border-color:${f.fond};color:#fff`,
            on: { click: () => { etat.forme = etat.forme === k ? '' : k; dessiner(); } } }, batterie(f.w), T.bilan.formes[/** @type {keyof typeof T.bilan.formes} */ (k)]))))
    ].filter(x => x instanceof Node));
  };
  dessiner();
  panneau(X.nouvelle, fermer => [
    zone,
    derniere && h('div.rappel', { style: 'padding:10px 12px;gap:2px' }, h('b', X.pourAujourdhui), h('span', String(lire(derniere, 'prochaineFois', '')))),
    h('button.btn.principal', { style: 'min-height:56px', on: { click: async () => {
      const avecSalle = etat.activite === 'bloc' || etat.activite === 'voie';
      if (groupe.size > 0) {
        const g = nouvelId();
        const ici = monCarnet();
        /** @type {Element[]} */
        const crees = [];
        for (const c of groupe) {
          choisirCarnet(c);
          crees.push(await ajouter('seance', { activite: etat.activite, salle: avecSalle ? etat.salle : '', debut: Date.now(), pauses: [], assurage: etat.activite === 'voie' ? etat.assurage : '', bilanFait: false, prevue: '', etapesFaites: [], etapesPlusTard: [], groupe: g }));
        }
        choisirCarnet(ici);
        fermer(); fini(crees[0]); return;
      }
      const s = await ajouter('seance', { activite: etat.activite, salle: avecSalle ? etat.salle : '', debut: Date.now(), pauses: [], assurage: etat.activite === 'voie' ? etat.assurage : '', bilanFait: false, prevue: etat.prevue?.id ?? '', etapesFaites: [], etapesPlusTard: [], forme: etat.forme });
      fermer(); fini(s);
    } } }, X.commencerSans)
  ]);
}

/**
 * Q69 : la salle en une ligne à sa couleur, « Changer › » ouvre les salles en petites cartes.
 * @param {Element[]} salles @param {string} choisie @param {(id: string) => void} choisir
 */
function ligneSalle(salles, choisie, choisir) {
  const toutes = coffre.liste('salle').sort((a, b) => String(lire(a, 'nom')).localeCompare(String(lire(b, 'nom')), 'fr'));
  const couleur = (/** @type {Element} */ s) => String(lire(s, 'couleurCarte', '')) || COULEURS_SALLES[Math.max(0, toutes.findIndex(x => x.id === s.id)) % COULEURS_SALLES.length];
  const s = salles.find(x => x.id === choisie) ?? salles[0];
  return h('button.ligne-salle', { style: `background:${couleur(s)}`, 'aria-label': `${X.salle} : ${String(lire(s, 'nom', ''))}`, on: { click: () => panneau(X.salle, fermer => [h('div.mini-salles.grille-salles',
    ...salles.map(x => h('button.mini-salle', { style: `background:${couleur(x)}`, 'aria-pressed': String(x.id === s.id), on: { click: () => { fermer(); choisir(x.id); } } }, h('b', String(lire(x, 'nom', ''))))))]) } },
    h('b', { style: 'flex:1' }, String(lire(s, 'nom', ''))), h('span.petit', X.changerSalle));
}

/**
 * Passages d'une séance, du plus ancien au plus récent.
 * @param {string} idSeance
 */
export const passagesDe = (idSeance) => coffre.liste('passage').filter(p => lire(p, 'seance') === idSeance).sort((a, b) => Number(lire(a, 'heure', 0)) - Number(lire(b, 'heure', 0)));

/** @param {string} idBloc */
const passagesDuBloc = (idBloc) => coffre.liste('passage').filter(p => lire(p, 'bloc') === idBloc && p.carnet === monCarnet());

/**
 * Marque d'un bloc pour cette séance : ✓ / ✓3, s, ✗ / ✗2, ou ✓ « Enfin ! » (premier ✓ après au moins 2 ✗).
 * @param {Element[]} ici  passages de la séance sur ce bloc
 * @param {Element[]} tous passages de toujours sur ce bloc
 * @returns {HTMLElement|null}
 */
function marque(ici, tous) {
  if (!ici.length) return null;
  const ok = ici.filter(p => lire(p, 'resultat') === 'ok').length;
  const ech = ici.filter(p => lire(p, 'resultat') === 'echec').length;
  if (ok) {
    const premierOk = tous.filter(p => lire(p, 'resultat') === 'ok').sort((a, b) => Number(lire(a, 'heure', 0)) - Number(lire(b, 'heure', 0)))[0];
    const avant = tous.filter(p => lire(p, 'resultat') === 'echec' && Number(lire(p, 'heure', 0)) < Number(lire(premierOk, 'heure', 0))).length;
    const enfin = ici.includes(premierOk) && avant >= 2;
    return h('span.marque.ok', { class: enfin ? 'enfin' : '', 'aria-hidden': 'true' }, ok > 1 ? `✓${ok}` : '✓');
  }
  if (ici.some(p => lire(p, 'resultat') === 'sec')) return h('span.marque.sec', { 'aria-hidden': 'true' }, 's');
  return h('span.marque.echec', { 'aria-hidden': 'true' }, ech > 1 ? `✗${ech}` : '✗');
}

/**
 * Écran de séance.
 * @param {HTMLElement} racine
 * @param {string} id
 * @param {{retour: () => void, bilan: (id: string) => void}} nav
 * @param {{choisi?: string, cote?: string, secteur?: string, ressenti?: string, filtre?: string}} [vue]
 */
export function ecranSeance(racine, id, nav, vue = {}) {
  clearInterval(minuterie);
  const seance = coffre.trouver(id);
  if (!seance || lire(seance, 'fin', 0)) { nav.retour(); return; }
  choisirCarnet(seance.carnet);   // ce qui est noté va dans le carnet de cette séance (v0.6)
  garderEveille(true);            // Q148 : l'écran reste allumé pendant la séance
  const groupeId = String(lire(seance, 'groupe', ''));
  const membres = groupeId ? coffre.liste('seance').filter(x => lire(x, 'groupe', '') === groupeId && !lire(x, 'fin', 0)) : [];
  const act = /** @type {Activite} */ (lire(seance, 'activite', 'bloc'));
  const grimpe = act === 'bloc' || act === 'voie';
  const salle = grimpe ? coffre.trouver(String(lire(seance, 'salle', ''))) : undefined;
  const echelle = salle ? echelleDe(salle, /** @type {any} */ (act)) : [];
  const ps = passagesDe(id);
  /** @type {Array<{debut: number, fin?: number}>} */
  const pauses = lire(seance, 'pauses', []);
  const enPause = pauses.some(p => !p.fin);
  const ici = (/** @type {typeof vue} */ v = {}) => ecranSeance(racine, id, nav, { secteur: vue.secteur, filtre: vue.filtre, ...v });
  const gChoisi = membres.length > 1 ? grimpeurDe(seance.carnet) : undefined;
  const couleurGroupe = gChoisi ? String(Number(lire(gChoisi, 'couleur', 0)) % 8) : '';

  // chrono, repos
  const dH = dureeHabituelle(coffre.liste('seance').filter(x => x.carnet === seance.carnet && x.id !== id), act);
  const pausesMs = pauses.reduce((n, p) => n + ((p.fin ?? Date.now()) - p.debut), 0);
  const finEstimee = dH ? new Date(Number(lire(seance, 'debut', 0)) + dH + pausesMs).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) : '';
  const affChrono = h('span.chrono', { 'aria-live': 'off' }, chrono(duree(seance)));
  const finRepos = Number(sessionStorage.getItem('repos-' + id) || 0);
  // Remarque du 14/12 : le compte à rebours s'affiche dans le bouton Repos ; « Repos » en grand quand il ne tourne pas
  const libRepos = h('span.lib-repos', X.reposBtn);
  const affRepos = h('b.temps-repos');
  // Q148 : toucher = repos par défaut de l'activité (ou arrêter) ; appui long = une autre durée
  const reposDefaut = reposParDefaut(act);
  let appui = 0, long = false;
  const btnRepos = h('button.btn.blanc.btn-repos', { 'aria-label': finRepos > Date.now() ? X.reposArreter : X.reposLancer(reposDefaut), on: {
    pointerdown: () => { long = false; appui = window.setTimeout(() => { long = true; preparerSon(); repos(); }, 550); },
    pointerup: () => clearTimeout(appui), pointerleave: () => clearTimeout(appui),
    contextmenu: (/** @type {Event} */ e) => e.preventDefault(),
    click: () => { if (long) return; preparerSon(); if (finRepos > Date.now()) { sessionStorage.removeItem('repos-' + id); ici({}); } else { sessionStorage.setItem('repos-' + id, String(Date.now() + reposDefaut * 60_000)); ici({}); } } } }, libRepos, affRepos);
  const tic = () => {
    affChrono.textContent = chrono(duree(seance));
    const reste = finRepos - Date.now();
    if (finRepos && reste > 0) { affRepos.textContent = chrono(reste); btnRepos.classList.add('en-cours'); }
    else if (finRepos && reste <= 0 && affRepos.textContent) { affRepos.textContent = ''; btnRepos.classList.remove('en-cours'); sessionStorage.removeItem('repos-' + id); vibrer(); bip(); }
  };
  tic();
  if (!enPause) minuterie = window.setInterval(tic, 1000);

  const pause = async () => {
    const p = pauses.map(x => ({ ...x }));
    if (enPause) /** @type {any} */ (p[p.length - 1]).fin = Date.now(); else p.push({ debut: Date.now() });
    await changer(seance, { pauses: p });
    ici({});
  };
  const repos = () => panneau(X.repos, fermer => [1, 2, 3, 4, 5, 6, 8].map(m => h('button.boite', { style: 'min-height:48px;font-size:15px', on: { click: () => { sessionStorage.setItem('repos-' + id, String(Date.now() + m * 60_000)); fermer(); ici({}); } } }, X.minutes(m))));

  // noter
  /** @param {'ok'|'sec'|'echec'} r */
  const noter = async (r) => {
    /** @type {Record<string, unknown>} */
    const v = { seance: id, resultat: r, heure: Date.now(), discipline: act, salle: salle?.id ?? '' };
    if (vue.choisi) v.bloc = vue.choisi; else v.cote = vue.cote;
    if (act === 'voie') v.assurage = lire(seance, 'assurage', '');
    const p = await ajouter('passage', v);
    ici(r === 'ok' ? { ressenti: p.id } : {});
  };
  const annulerDernier = async () => {
    const d = ps[ps.length - 1];
    if (d) { const r = await supprimer([d]); ici({}); message(X.douleurRetiree, { annuler: async () => { await r(); ici({}); } }); }
  };
  // Q71 : ✎ du panneau d'un bloc = le passage (repos après un sec, assurage de ce passage)
  const plus = () => {
    const dernier = ps[ps.length - 1];
    panneau(X.passageTitre, fermer => [
      dernier && lire(dernier, 'resultat') === 'sec' && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', X.nbRepos),
        h('div.boites', { style: 'grid-template-columns:repeat(3,1fr)' }, ...['1', '2', '3+'].map(n => h('button.boite', { 'aria-pressed': String(lire(dernier, 'repos', '') === n), on: { click: async () => { await changer(dernier, { repos: n }); fermer(); } } }, n)))),
      act === 'voie' && dernier && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', X.assuragePassage),
        h('div.boites', { style: 'grid-template-columns:repeat(3,1fr)' }, ...Object.entries(X.assurages).map(([k, lib]) => h('button.boite', { 'aria-pressed': String(lire(dernier, 'assurage', '') === k), on: { click: async () => { await changer(dernier, { assurage: k }); fermer(); } } }, lib)))),
      // Q165 : en groupe, le dernier passage se donne à un autre grimpeur (mauvaise initiale)
      dernier && membres.length > 1 && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', X.donnerA),
        h('div.rangee-initiales', ...membres.filter(m => m.id !== seance.id).map(m => h('button.initiale-btn', { on: { click: async () => {
          const valeurs = Object.fromEntries(Object.entries(dernier.champs).filter(([k]) => k !== 'supprime').map(([k, c]) => [k, /** @type {any} */ (c).v]));
          const ici2 = monCarnet(); choisirCarnet(m.carnet);
          await ajouter('passage', { ...valeurs, seance: m.id });
          choisirCarnet(ici2);
          await supprimer([dernier]);
          fermer(); message(X.donne(nomDuCarnet(m.carnet))); ici({});
        } } }, pastille(grimpeurDe(m.carnet), false), h('span', nomDuCarnet(m.carnet)))))),
      !dernier && h('p.aide', X.rienAPreciser)
    ]);
  };
  // Q71 : ⋯ du haut = la séance (assurage, salle, suivre la séance prévue, + grimpeur, abandonner)
  const menuSeance = () => panneau(X.laSeance, fermer => {
    const duJourP = duJour(prevues(), coffre.liste('seance').filter(x => x.carnet === monCarnet())).aujourdhui.filter(p => !seanceDe(p, coffre.liste('seance')));
    return [h('div.lignes',
      act === 'voie' && h('button.ligne', { on: { click: () => { fermer(); panneau(X.assurageSeance, f2 => [h('div.boites', { style: 'grid-template-columns:repeat(3,1fr)' }, ...Object.entries(X.assurages).map(([k, lib]) => h('button.boite', { 'aria-pressed': String(lire(seance, 'assurage', '') === k), on: { click: async () => { await changer(seance, { assurage: k }); f2(); ici({}); } } }, lib)))]); } } }, h('span.lib', X.changerAssurage), h('span.val', '›')),
      grimpe && h('button.ligne', { on: { click: () => { fermer(); const salles = coffre.liste('salle').filter(x => disciplinesDe(x).includes(/** @type {any} */ (act))); panneau(X.salle, f2 => [h('div.mini-salles.grille-salles', ...salles.map(x => h('button.mini-salle', { style: `background:${String(lire(x, 'couleurCarte', '')) || '#F2D98A'}`, 'aria-pressed': String(x.id === salle?.id), on: { click: async () => { await changer(seance, { salle: x.id }); f2(); ici({}); } } }, h('b', String(lire(x, 'nom', ''))))))]); } } }, h('span.lib', X.changerDeSalle), h('span.val', '›')),
      !prevueDe(seance) && duJourP.length > 0 && h('button.ligne', { on: { click: async () => { fermer(); await changer(seance, { prevue: duJourP[0].id }); ici({}); } } }, h('span.lib', X.suivrePrevue(String(lire(duJourP[0], 'titre', ''))), h('span.petit', X.suivrePrevueAide)), h('span.val', '›')),
      membres.length > 0 && h('button.ligne', { on: { click: () => { fermer(); ajouterAuGroupe(); } } }, h('span.lib', X.plusGrimpeur), h('span.val', '›')),
      h('button.ligne', { on: { click: () => { fermer(); panneau(X.abandonner, f2 => [h('p', { style: 'margin:0;line-height:1.45' }, X.abandonnerAide),
        h('button.btn.danger', { on: { click: async () => { clearInterval(minuterie); for (const p of ps) await changer(p, { supprime: true }); await changer(seance, { supprime: true }); f2(); nav.retour(); } } }, X.abandonnerOui)]); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, X.abandonner)))];
  });
  // Q123 : un grimpeur qui arrive en cours de séance
  const ajouterAuGroupe = () => {
    const deja = new Set(membres.map(m => m.carnet));
    const autres = [proprietaire(), ...grimpeurs().map(g => String(lire(g, 'carnetId', '')))].filter(c => !deja.has(c));
    panneau(X.plusGrimpeur, f2 => [h('div.rangee-initiales', ...autres.map(c => h('button.initiale-btn', { on: { click: async () => {
      const ici2 = monCarnet(); choisirCarnet(c);
      await ajouter('seance', { activite: act, salle: salle?.id ?? '', debut: Date.now(), pauses: [], assurage: lire(seance, 'assurage', ''), bilanFait: false, prevue: '', etapesFaites: [], etapesPlusTard: [], groupe: groupeId });
      choisirCarnet(ici2); f2(); ici({});
    } } }, pastille(grimpeurDe(c), false), h('span', c === proprietaire() ? T.coach.monCarnet : String(lire(/** @type {Element} */ (grimpeurDe(c)), 'prenom', ''))))))]);
  };
  const douleur = () => panneauDouleur(id);

  // grille
  const secteurs = salle ? secteursDe(salle.id, /** @type {any} */ (act)) : [];
  const mesProjets = coffre.liste('projet').filter(p => p.carnet === monCarnet());
  const projets = new Set(mesProjets.filter(p => lire(p, 'actif', false)).map(p => String(lire(p, 'bloc', ''))));
  // Q157 : les ★ « à essayer » viennent en tête, après les projets
  const etoiles = new Set(mesProjets.filter(p => lire(p, 'etoile', false)).map(p => String(lire(p, 'bloc', ''))));
  // Q130 : filtres sur la grille (Ma cote · Projets · Jamais · À retenter)
  const mesPassages = coffre.liste('passage').filter(p => p.carnet === monCarnet());
  const niveau = grimpe ? niveauConsolide(/** @type {any} */ (act), mesPassages, coffre.trouver) : null;
  const commune = grimpe ? COMMUNE[/** @type {'bloc'|'voie'} */ (act)] : [];
  const iNiveau = niveau ? commune.indexOf(niveau) : -1;
  /** @param {Element} b */
  const essaisDe = (b) => mesPassages.filter(p => lire(p, 'bloc') === b.id);
  /** @type {Record<string, (b: Element) => boolean>} */
  const FILTRES = {
    macote: b => { const eq = echelle.find(x => x.n === lire(b, 'niveau'))?.eq; const i = eq ? commune.indexOf(eq) : -1; return i >= 0 && Math.abs(i - iNiveau) <= 1; },
    projets: b => projets.has(b.id) || etoiles.has(b.id),
    jamais: b => essaisDe(b).length === 0,
    retenter: b => { const e = essaisDe(b); return e.some(p => lire(p, 'resultat') === 'echec') && !e.some(p => lire(p, 'resultat') === 'ok'); }
  };
  const filtre = vue.filtre && FILTRES[vue.filtre] && (vue.filtre !== 'macote' || iNiveau >= 0) ? FILTRES[vue.filtre] : null;
  const rang = (/** @type {Element} */ b) => projets.has(b.id) ? 2 : etoiles.has(b.id) ? 1 : 0;
  const blocs = salle ? blocsDe(salle.id).filter(b => lire(b, 'discipline', 'bloc') === act && !lire(b, 'archive', false) && (!vue.secteur || lire(b, 'secteur', '') === vue.secteur) && (!filtre || filtre(b)))
    .sort((a, b) => rang(b) - rang(a) || echelle.findIndex(x => x.n === lire(a, 'niveau')) - echelle.findIndex(x => x.n === lire(b, 'niveau'))) : [];

  const coteSansBloc = () => panneau(X.coteSansBloc, fermer => [h('div.boites', { style: `grid-template-columns:repeat(${Math.min(echelle.length, 5)},1fr)` },
    ...echelle.map(x => h('button.boite', { style: 'min-height:48px;font-size:17px', on: { click: () => { fermer(); ici({ cote: x.n }); } } }, x.n)))]);

  // fil de séance
  const fil = h('div.fil', { 'aria-label': X.fil },
    // F11 : « 0 passage », puis « 4 passages · 2 ✓ »
    h('b.fil-nb', X.nbPassages(ps.length, ps.filter(p => lire(p, 'resultat') === 'ok').length)),
    ...ps.slice(-7).reverse().map(p => {  // Q31 : le plus récent à gauche, à côté du compteur
      const b = coffre.trouver(String(lire(p, 'bloc', '')));
      const c = teinte(String(b ? lire(b, 'couleur', 'blanc') : 'blanc'), String(b ? lire(b, 'nuance', '') : ''));
      const r = String(lire(p, 'resultat', ''));
      return h('span.mini', { style: `background:${c.fond};color:${c.encre}`, title: b ? nomDuBloc(b) : String(lire(p, 'cote', '')) },
        court(String(b ? lire(b, 'niveau', '') : lire(p, 'cote', ''))), h('span.point', { class: r }, r === 'ok' ? '✓' : r === 'sec' ? 's' : '✗'));
    }),
    h('span', { style: 'flex:1' }),
    ps.length > 0 && h('button.btn.petit-btn', { 'aria-label': X.annulerDernier, style: 'border-width:1px;border-color:var(--trait)', on: { click: annulerDernier } }, '↶'));

  // bas de l'écran : panneau du bloc choisi, ressenti, ou Douleur · Fin
  /** @type {HTMLElement} */
  let bas;
  const choisi = vue.choisi ? coffre.trouver(vue.choisi) : undefined;
  if (choisi || vue.cote) {
    const tous = choisi ? passagesDuBloc(choisi.id) : [];
    const ech = tous.filter(p => lire(p, 'resultat') === 'echec').length;
    const c = teinte(String(choisi ? lire(choisi, 'couleur', 'blanc') : 'blanc'), String(choisi ? lire(choisi, 'nuance', '') : ''));
    bas = h('div.bas.panneau-noter', { role: 'region', 'aria-label': X.noter },
      h('div.tete-panneau',
        h('span.mini.grand', { style: `background:${c.fond};color:${c.encre}` }, court(choisi ? String(lire(choisi, 'niveau', '')) : String(vue.cote))),
        h('span', { style: 'flex:1;display:flex;flex-direction:column;line-height:1.2' }, h('b', choisi ? nomDuBloc(choisi) : X.sansBloc(String(vue.cote))), h('span.petit', choisi ? (ech ? X.dejaEchecs(ech) : X.jamaisTente(act)) : X.coteSeule)),
        h('button.btn.petit-btn', { style: 'border-width:1px;border-color:var(--trait)', on: { click: () => ici({}) } }, T.fermer)),
      h('div.rangee', { style: 'flex-wrap:nowrap' },
        h('button.btn.resultat.ok', { 'aria-label': X.reussi, on: { click: () => noter('ok') } }, '✓'),
        h('button.btn.resultat.a-contour', { 'aria-label': X.sec, on: { click: () => noter('sec') } }, 'sec'),
        h('button.btn.resultat.echec', { 'aria-label': X.echoue, on: { click: () => noter('echec') } }, '✗'),
        h('button.btn.resultat.a-contour.crayon-ocre', { style: 'flex:0 0 52px', 'aria-label': X.passageTitre, on: { click: plus } }, '✎')));
  } else if (vue.ressenti) {
    const p = coffre.trouver(vue.ressenti);
    bas = h('div.bas.panneau-noter', { role: 'region', 'aria-label': X.ressenti },
      h('div.tete-panneau', h('b', X.commentCetait), h('span.petit', X.facultatif)),
      // Q154 : une seule rangée ; « À vue » s'ajoute quand c'est un flash (premier essai sur ce bloc)
      h('div.rangee', { style: 'flex-wrap:nowrap' },
        p && lire(p, 'bloc', '') && passagesDuBloc(String(lire(p, 'bloc', ''))).length === 1 && h('button.btn.moyen.a-vue', { 'aria-pressed': String(Boolean(lire(p, 'aVue', false))), on: { click: async () => { await changer(p, { aVue: !lire(p, 'aVue', false) }); ici({ ressenti: p.id }); } } }, X.aVue),
        ...Object.entries(X.ressentis).map(([k, lib]) => h('button.btn.moyen', { on: { click: async () => { if (p) await changer(p, { ressenti: k }); ici({}); } } }, lib))),
      h('div.barre', h('span')));
    setTimeout(() => { if (racine.querySelector('.barre')) ici({}); }, 5000);
  } else {
    bas = h('div.bas.rangee',
      h('button.btn.douleur', { on: { click: douleur } }, picto(ICO.eclair, { taille: 18, plein: true, trait: 1.5 }), X.douleur),
      h('button.btn.principal', { on: { click: async () => {
        clearInterval(minuterie);
        if (membres.length > 1) { for (const m of membres) await changer(m, { fin: Date.now() }); choisirCarnet(proprietaire()); bilansDuGroupe(racine, groupeId, nav); return; }
        await changer(seance, { fin: Date.now() }); nav.bilan(id);
      } } }, X.fin));
  }

  afficher(racine, h('section.ecran.seance',
    h('header.entete', { class: couleurGroupe ? `groupe g${couleurGroupe}` : '' },
      h('button.icone', { 'aria-label': X.quitter, on: { click: () => { clearInterval(minuterie); nav.retour(); } } }, '‹'),
      h('h1', { style: 'font-size:16px;text-align:center' }, membres.length > 1 ? X.pour(nomDuCarnet(seance.carnet), salle ? String(lire(salle, 'nom', '')) : X.activites[act]) : [X.activites[act], salle ? String(lire(salle, 'nom', '')) : ''].filter(Boolean).join(' · ')),
      h('button.icone', { 'aria-label': X.laSeance, on: { click: menuSeance } }, '⋯')),
    h('div.contenu', { style: 'gap:10px' },
      membres.length > 1 && h('div.rangee-initiales', { role: 'group', 'aria-label': T.coach.pourQui },
        ...membres.map(m => { const g = grimpeurDe(m.carnet); const nom = g ? String(lire(g, 'prenom', '')) : T.coach.monCarnet;
          let appui = 0;
          return h('button.initiale-btn', { 'aria-pressed': String(m.id === id), 'aria-label': nom, on: {
            pointerdown: () => { appui = window.setTimeout(() => { appui = -1; panneau(nom, f2 => [h('button.btn.moyen', { on: { click: async () => { await changer(m, { fin: Date.now() }); f2(); message(X.ilPart(nom)); ecranSeance(racine, membres.find(x => x.id !== m.id)?.id ?? id, nav, { secteur: vue.secteur }); } } }, X.ilPartBtn(nom))]); }, 600); },
            pointerup: () => { if (appui > 0) clearTimeout(appui); },
            click: () => { if (appui === -1) { appui = 0; return; } clearInterval(minuterie); ecranSeance(racine, m.id, nav, { secteur: vue.secteur }); } } }, pastille(g, m.id === id), h('span', nom)); })),
      membres.length > 1 && h('span.petit', { style: 'text-align:center' }, T.coach.appuiLongIlPart),
      h('section.carte-chrono', { class: act },
        h('div', { style: 'display:flex;flex-direction:column;flex:1;justify-content:center' }, affChrono, enPause && h('span.petit', { style: 'font-weight:700' }, X.enPause),
          act === 'voie' && h('span.petit', X.assurageDuJour(X.assurages[/** @type {keyof typeof X.assurages} */ (lire(seance, 'assurage', 'moulinette'))] ?? '')),
          // Q158 : heure de fin estimée, d'après la durée habituelle de l'activité
          finEstimee && h('span.petit.fin-estimee', T.prog.finEstimee(finEstimee))),
        h('div.boutons-chrono',
          h('button.btn.contour-blanc', { on: { click: pause } }, enPause ? X.reprendre : X.pause),
          btnRepos)),
      carteMot(prevueDe(seance)),
      ligneAFaire(seance, () => ici({})),
      grimpe && fil,
      grimpe && secteurs.length > 0 && h('div.segments', { role: 'group', 'aria-label': T.salles.secteurs },
        h('button', { 'aria-pressed': String(!vue.secteur), on: { click: () => ici({ secteur: '' }) } }, T.salles.tout),
        ...secteurs.map(s => h('button', { 'aria-pressed': String(s.id === vue.secteur), on: { click: () => ici({ secteur: s.id }) } }, String(lire(s, 'nom', ''))))),
      grimpe && salle && h('div.filtres.filtres-seance', { role: 'group', 'aria-label': X.filtres },
        ...(/** @type {[string, string][]} */ ([['', T.salles.tout], ...(iNiveau >= 0 ? [['macote', X.filtreMaCote(niveau ?? '')]] : []), ['projets', X.filtreProjets], ['jamais', X.filtreJamais], ['retenter', X.filtreRetenter]]))
          .map(([k, lib]) => h('button.puce', { 'aria-pressed': String((vue.filtre ?? '') === k), on: { click: () => ici({ filtre: k }) } }, lib))),
      grimpe && salle && filtre && blocs.length === 0 && h('p.aide', X.filtreVide),
      grimpe && salle && h('div.grille.grande',
        ...blocs.map(b => tuile(b, echelle, { taille: 'grande', etoile: etoiles.has(b.id), choisie: b.id === vue.choisi, marque: marque(ps.filter(p => lire(p, 'bloc') === b.id), passagesDuBloc(b.id)), onclick: () => ici({ choisi: b.id }) })),
        h('button.tuile-ajout', { on: { click: () => panneauBloc({ salle, discipline: /** @type {any} */ (act), secteur: vue.secteur }, b => ici({ choisi: b.id })) } }, act === 'bloc' ? T.salles.plusBloc : T.salles.plusVoie),
        echelle.length > 0 && h('button.tuile-ajout', { on: { click: coteSansBloc } }, X.plusCote)),
      grimpe && !salle && h('p.aide', X.sansSalle),
      !grimpe && !prevueDe(seance) && h('p.aide', act === 'course' ? X.aideCourse : X.aideMaison)),
    bas));
}

/**
 * Panneau « Douleur » (décision du 8/12/2026) : zone, côté, intensité 0 à 10 ; conseil à 7 ou plus.
 * @param {string} idSeance
 * @param {() => void} [apres]
 * @param {number} [heure] heure de la douleur (séance passée : celle de la séance, R19)
 */
export function panneauDouleur(idSeance, apres, heure) {
  const etat = { zone: '', cote: 'gauche', intensite: -1 };
  const conseil = h('div');
  const err = h('p.erreur', { role: 'alert' });
  /** @param {HTMLElement} groupe @param {string} cle @param {string} v */
  const choisir = (groupe, cle, v) => (/** @type {Event} */ e) => {
    /** @type {any} */ (etat)[cle] = cle === 'intensite' ? Number(v) : v;
    groupe.querySelectorAll('[aria-pressed]').forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget)));
    if (cle === 'intensite') conseil.replaceChildren(etat.intensite >= 7 ? h('div.rappel', { style: 'padding:10px 12px' }, h('span', h('b', X.douleurForte), ' ', X.douleurConseil)) : '');
  };
  const zones = h('div.rangee', { role: 'group', 'aria-label': X.ou, style: 'gap:6px' });
  zones.append(...Object.entries(X.zones).map(([k, lib]) => h('button.boite', { 'aria-pressed': 'false', style: 'padding:0 12px;flex:none', on: { click: choisir(zones, 'zone', k) } }, lib)));
  const cotes = h('div.segments', { role: 'group', 'aria-label': X.cote });
  cotes.append(...Object.entries(X.cotes).map(([k, lib]) => h('button', { 'aria-pressed': String(k === 'gauche'), on: { click: choisir(cotes, 'cote', k) } }, lib)));
  const intens = h('div.boites.intensite', { role: 'group', 'aria-label': X.combien, style: 'grid-template-columns:repeat(11,1fr);gap:3px' });
  intens.append(...Array.from({ length: 11 }, (_, i) => h('button.boite', { 'aria-pressed': 'false', style: 'padding:0', on: { click: choisir(intens, 'intensite', String(i)) } }, String(i))));
  panneau(X.douleur, fermer => [
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('span.etiquette', X.ou), zones),
    cotes,
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('span.etiquette', X.combien), intens, h('div', { style: 'display:flex;justify-content:space-between', class: 'petit' }, h('span', X.rien), h('span', X.insupportable))),
    conseil, err,
    h('button.btn.principal', { on: { click: async () => {
      if (!etat.zone || etat.intensite < 0) { err.textContent = X.douleurManque; return; }
      await ajouter('douleur', { seance: idSeance, zone: etat.zone, cote: etat.cote, intensite: etat.intensite, heure: heure ?? Date.now() });
      fermer(); apres?.();
    } } }, X.noterDouleur),
    h('span.petit', { style: 'text-align:center;display:flex;align-items:center;justify-content:center;gap:4px' }, picto(PICTOS.cadenas, { taille: 12 }), X.douleurPrive)
  ]);
}

/**
 * Q122 : après une séance de groupe, une ligne par grimpeur (durée, réussis/essayés) ;
 * toucher ouvre son bilan. Le rappel « Bilan de groupe à compléter » reste tant qu'il en manque un.
 * @param {HTMLElement} racine @param {string} groupe @param {{retour: () => void, bilan: (id: string) => void}} nav
 */
export function bilansDuGroupe(racine, groupe, nav) {
  const ici = () => bilansDuGroupe(racine, groupe, nav);
  const ss = coffre.liste('seance').filter(x => lire(x, 'groupe', '') === groupe);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: nav.retour } }, '‹'), h('h1', T.coach.bilansGroupe)),
    h('div.contenu',
      h('p.aide', T.coach.bilansGroupeAide),
      h('div.lignes', ...ss.map(x => {
        const ps = passagesDe(x.id);
        const g = grimpeurDe(x.carnet);
        return h('button.ligne', { on: { click: () => { choisirCarnet(x.carnet); import('./bilan.js').then(b => b.ecranBilan(racine, x.id, () => { choisirCarnet(proprietaire()); ici(); })); } } },
          pastille(g, true), h('span.lib', nomDuCarnet(x.carnet), h('span.petit', T.coach.resumeGroupe(hm(duree(x)), ps.filter(p => lire(p, 'resultat') === 'ok').length, ps.length))),
          h('span.val', lire(x, 'bilanFait', false) ? T.coach.bilanFait : T.coach.aCompleter), h('span.val', '›'));
      })))));
}
