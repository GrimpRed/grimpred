// Progrès (v0.3, Q18 à Q22) : 4 cartes de synthèse, chacune avec « Voir le
// détail » (niveau, semaines, corps, historique mois · année). Pas de mesures
// en v0.3 (Q20 = C). Les calculs sont dans noyau/progres.js.

import { h, afficher, picto, PICTOS } from './dom.js';
import { bandeau } from './coach.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { hm, lundi, JOUR } from '../noyau/calculs.js';
import { INCLINAISONS } from '../noyau/echelles.js';
import { versSuivant, semaines, statsSemaines, douleursParZone, bilanPeriode, parCote, parInclinaison, causes, annee, depuisLeDebut, ACTIVITES, SEMAINES_PROGRES } from '../noyau/progres.js';
import { seancePassee } from './journal.js';
import { carteObjectif } from './objectif.js';

/** @typedef {import('../noyau/echelles.js').Discipline} Discipline */
/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {{retour: () => void, journal: (lundi: number) => void, reglages?: () => void}} Nav */

const G = T.progres;
/** @type {{disc: Discipline, vue: 'mois'|'annee', mois: number, annee: number}} */
const etat = { disc: 'bloc', vue: 'mois', mois: 0, annee: new Date().getFullYear() };

const donnees = () => {
  const moi = monCarnet();
  return {
    seances: coffre.liste('seance').filter(s => s.carnet === moi),
    passages: coffre.liste('passage').filter(p => p.carnet === moi),
    douleurs: coffre.liste('douleur').filter(d => d.carnet === moi),
    profil: coffre.liste('profil').find(p => p.carnet === moi)
  };
};
/** @param {number} t @param {Intl.DateTimeFormatOptions} o */
const date = (t, o) => new Date(t).toLocaleDateString('fr-BE', o);
const majuscule = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);
/** @param {number} n @param {number} p @param {(x: number) => string} [f] */
const ecart = (n, p, f = String) => n === p ? '=' : (n > p ? '+' : '−') + f(Math.abs(n - p));
const lib = (/** @type {Record<string, string>} */ d, /** @type {string} */ k) => d[k] ?? k;

/** Barres empilées des 8 semaines. @param {ReturnType<typeof semaines>} ss @param {number} hauteur @param {(l: number) => void} [toucher] */
function barresSemaines(ss, hauteur, toucher) {
  const max = Math.max(1, ...ss.map(s => s.total));
  const cols = ss.map((s, i) => {
    const pile = h('span.pile', { style: `height:${hauteur}px` }, ...ACTIVITES.filter(a => s.par[a] > 0).map(a => h('span', { class: a, style: `height:${Math.max(6, s.par[a] / max * (hauteur - 4))}px` })));
    const etiquette = i === ss.length - 1 ? 'cette' : date(s.lundi, { day: 'numeric', month: 'numeric' });
    const contenu = [pile, h('span.etiquette-sem', { class: i === ss.length - 1 ? 'en-cours' : '' }, etiquette)];
    return toucher ? h('button.col-sem', { 'aria-label': `${G.semaineDu(date(s.lundi, { day: 'numeric', month: 'long' }))} : ${s.nb} · ${hm(s.total)}`, on: { click: () => toucher(s.lundi) } }, ...contenu)
      : h('span.col-sem', ...contenu);
  });
  return h('div.barres-sem', { role: toucher ? undefined : 'img', 'aria-label': toucher ? undefined : G.huit }, ...cols);
}

const legende = () => h('div.legende', ...ACTIVITES.map(a => h('span', h('span.carre', { class: a }), T.seance.activites[a])));

/** @param {string} titre @param {string} droite @param {(HTMLElement|false|null|undefined)[]} corps @param {() => void} ouvrir @param {string} [teinte] */
const carte = (titre, droite, corps, ouvrir, teinte = '') => h('button.carte.carte-bouton', { class: teinte ? `teinte ${teinte}` : '', on: { click: ouvrir } },
  h('h2', titre, h('span.petit', droite)), ...corps, h('span.voir', G.voirDetail));

/**
 * Onglet Progrès : 4 cartes.
 * @param {HTMLElement} racine
 * @param {Nav} nav
 * @returns {HTMLElement[]}
 */
export function ongletProgres(racine, nav) {
  const { seances, passages, douleurs, profil } = donnees();
  /** @type {Record<string, string>} */
  const depart = profil ? lire(profil, 'niveauDepart', {}) : {};
  const ici = () => nav.retour();

  const niveaux = /** @type {const} */ (['bloc', 'voie']).map(d => {
    const v = versSuivant(d, passages, coffre.trouver);
    const chiffre = v.niveau ?? depart[d] ?? '';
    const texte = v.niveau ? (v.suivant ? G.vers(v.suivant, v.blocs, v.requis, d) : G.sommet) : G.pourUnNiveau(v.blocs, v.requis, d);
    return h('div',
      h('span.pilule', { class: d, style: 'align-self:flex-start' }, picto(PICTOS[d], { taille: 13, trait: 2.2 }), T.seance.activites[d]),
      chiffre ? h('span', { style: 'display:flex;align-items:baseline;gap:8px' }, h('b.grand-chiffre', chiffre), h('span.petit', v.niveau && v.depuis ? G.depuis(date(v.depuis, { day: 'numeric', month: 'short' })) : (chiffre ? G.depart : ''))) : h('span.petit', G.aucun),
      h('span', { style: 'font-size:13px' }, texte),
      h('span.jauge', h('span', { class: d, style: `width:${Math.round(v.blocs / v.requis * 100)}%` })));
  });

  const ss = semaines(seances);
  const cette = ss[ss.length - 1];

  const zones = douleursParZone(douleurs, Date.now() - 28 * JOUR);
  const corps = zones.length ? zones.slice(0, 3).map(z => h('div.ligne-douleur',
    h('span.point', { class: z.passee ? 'passee' : '' }),
    h('span', { style: 'flex:1' }, h('b', nomZone(z.zone, z.cote)), ` · ${z.fois} fois`),
    h('span.petit', z.passee ? G.passee : G.max(z.max)))) : [h('span.petit', G.aucuneDouleur)];

  const debutMois = new Date(); debutMois.setDate(1); debutMois.setHours(0, 0, 0, 0);
  const avant = new Date(debutMois); avant.setMonth(avant.getMonth() - 1);
  const m = bilanPeriode(seances, passages, coffre.trouver, debutMois.getTime(), Infinity, null);
  const jour = new Date().getDate();
  const mp = bilanPeriode(seances, passages, coffre.trouver, avant.getTime(), memePeriode(avant, jour), null);
  const chiffre = (/** @type {string} */ v, /** @type {string} */ l) => h('span', { style: 'display:flex;flex-direction:column;align-items:center;text-align:center' }, h('b', { style: 'font-size:22px' }, v), h('span.petit', l));

  return [
    h('header.entete', h('h1.grand', G.titre), nav.reglages && h('button.icone', { 'aria-label': T.plus.titre, on: { click: nav.reglages } }, '⋯')),
    h('div.contenu',
      bandeau(racine, ici),
      carteObjectif(racine, ici),
      carte(G.niveau, G.niveauDroite, [h('div.niveaux', ...niveaux)], () => detailNiveau(racine, ici), 't-niveau'),
      carte(G.semaines, G.cetteSemaine(hm(cette.total)), [barresSemaines(ss, 64)], () => detailSemaines(racine, nav), 't-semaine'),
      carte(G.corps, G.corpsDroite, corps, () => detailCorps(racine, ici), 't-corps'),
      carte(majuscule(date(debutMois.getTime(), { month: 'long' })), G.compareDebut(jour, date(avant.getTime(), { month: 'long' })), [
        h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px' },
          chiffre(String(m.seances), `${G.seancesCourt} · ${ecart(m.seances, mp.seances)}`),
          chiffre(m.reussite === null ? '—' : `${m.reussite} %`, G.reussiteCourt + (m.reussite !== null && mp.reussite !== null ? ` · ${ecart(m.reussite, mp.reussite)}` : '')),
          chiffre(m.meilleur?.eq ?? '—', m.meilleur?.discipline === 'voie' ? G.meilleureVoie : G.meilleurBloc))
      ], () => { etat.vue = 'mois'; etat.mois = 0; historique(racine, ici); }, 't-histo'))
  ];
}

/**
 * Fin de la même période dans le mois d'avant (du 1er au même jour), pour ne pas
 * comparer un mois commencé à un mois entier.
 * @param {Date} debutAvant @param {number} jour
 */
function memePeriode(debutAvant, jour) {
  const finAvant = new Date(debutAvant.getFullYear(), debutAvant.getMonth() + 1, 1).getTime();
  return Math.min(finAvant, new Date(debutAvant.getFullYear(), debutAvant.getMonth(), jour + 1).getTime());
}

/** @param {string} zone @param {string} cote */
function nomZone(zone, cote) {
  const z = lib(T.seance.zones, zone);
  return cote && cote !== 'deux' ? `${z} ${lib(T.seance.cotes, cote).toLowerCase()}` : z;
}

/** @param {string} titre @param {() => void} retour @param {...(HTMLElement|false|null|undefined|string)} contenu */
const ecran = (titre, retour, ...contenu) => h('section.ecran',
  h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', titre)),
  h('div.contenu', ...contenu));

/** @param {() => void} f */
const segDisc = (f) => h('div.segments', { role: 'group', 'aria-label': T.seance.activite },
  ...(/** @type {const} */ (['bloc', 'voie'])).map(d => h('button', { 'aria-pressed': String(etat.disc === d), on: { click: () => { etat.disc = d; f(); } } }, T.seance.activites[d])));

/** @param {string} titre @param {...(HTMLElement|false|null|undefined)} corps */
const groupe = (titre, ...corps) => h('div.groupe', h('span.titre', titre), ...corps);
/** @param {string} lib @param {string} val @param {string} [aide] */
const ligne = (lib, val, aide) => h('div.ligne', h('span.lib', lib, aide && h('span.petit', aide)), h('span.val', val));

/** Détail du niveau (Q22). @param {HTMLElement} racine @param {() => void} retour */
export function detailNiveau(racine, retour) {
  const d = etat.disc;
  const { passages, profil } = donnees();
  const v = versSuivant(d, passages, coffre.trouver);
  /** @type {Record<string, string>} */
  const depart = profil ? lire(profil, 'niveauDepart', {}) : {};
  const de = Date.now() - SEMAINES_PROGRES * 7 * JOUR, a = Infinity;
  const cotes = parCote(d, passages, coffre.trouver, de, a);
  const incl = parInclinaison(d, passages, coffre.trouver, de, a);
  const cs = causes(d, passages, coffre.trouver, de, a);
  const ici = () => detailNiveau(racine, retour);
  const chiffre = v.niveau ?? depart[d] ?? '';
  afficher(racine, ecran(G.niveau, retour,
    segDisc(ici),
    h('section.carte',
      h('span', { style: 'display:flex;align-items:baseline;gap:10px' }, h('b.grand-chiffre', { style: 'font-size:44px' }, chiffre || '—'),
        h('span.petit', v.niveau && v.depuis ? G.depuis(date(v.depuis, { day: 'numeric', month: 'long' })) : (chiffre ? G.depart : G.aucun))),
      h('span', { style: 'font-size:14px;line-height:1.4' }, G.regle(v.requis, d), ' ',
        h('b', v.niveau ? (v.suivant ? G.vers(v.suivant, v.blocs, v.requis, d) : G.sommet) : G.pourUnNiveau(v.blocs, v.requis, d)), '.')),
    groupe(G.parCote, h('section.carte', { style: 'gap:10px' }, ...(cotes.length ? cotes.map(c => h('div.ligne-cote',
      h('b', { style: 'width:44px' }, c.eq),
      h('span.barre-cote', { role: 'img', 'aria-label': G.sur(c.reussis, c.essayes) }, h('span', { style: `width:${Math.round(c.reussis / c.essayes * 100)}%` })),
      h('span', { style: 'width:52px;text-align:right;font-size:13px' }, h('b', String(c.reussis)), `/${c.essayes}`))) : [h('span.petit', G.rien)]))),
    groupe(G.parIncl, h('section.carte', { style: 'gap:10px' }, ...(Object.keys(incl).length ? Object.entries(INCLINAISONS).filter(([k]) => incl[k]).map(([k, i]) => {
      const x = incl[k], pc = Math.round(x.ok / x.total * 100);
      return h('div.ligne-cote', h('span', { style: 'width:70px' }, i.nom),
        h('span.barre-incl', { role: 'img', 'aria-label': `${pc} %` }, h('span', { style: `width:${pc}%` })),
        h('span', { style: 'width:100px;text-align:right;font-size:13px;white-space:nowrap' }, h('b', `${pc} %`), ` · ${x.ok}/${x.total}`));
    }) : [h('span.petit', G.rien)]))),
    groupe(G.causes, h('section.carte', { style: 'flex-direction:row;flex-wrap:wrap;gap:8px' }, ...(Object.keys(cs).length
      ? Object.entries(cs).sort((x, y) => (x[0] === '' ? 1 : 0) - (y[0] === '' ? 1 : 0) || y[1] - x[1]).map(([k, n]) => h('span.etiquette-cause', k ? h('b', lib(T.bilan.causes, k)) : G.nonDit, ` ${n}`))
      : [h('span.petit', G.rien)])))));
}

/** Détail des semaines. @param {HTMLElement} racine @param {Nav} nav */
export function detailSemaines(racine, nav) {
  const { seances } = donnees();
  const ss = semaines(seances);
  const st = statsSemaines(seances);
  const nbTemps = (/** @type {number} */ nb, /** @type {number} */ t) => `${String(Math.round(nb * 10) / 10).replace('.', ',')} · ${hm(t)}`;
  afficher(racine, ecran(G.semaines, nav.retour,
    h('section.carte', h('h2', G.huit, h('span.petit', G.tempsActivite)), barresSemaines(ss, 130, nav.journal), legende()),
    h('div.lignes',
      ligne(G.moyenne, st.moyenneNb === null || st.moyenneTemps === null ? '—' : nbTemps(st.moyenneNb, st.moyenneTemps), st.moyenneNb === null ? G.moyennePasEncore : G.moyenneAide),
      ligne(G.cette, nbTemps(st.cette.nb, st.cette.total), `${date(st.cette.lundi, { day: 'numeric', month: 'short' })} → ${date(st.cette.lundi + 6 * JOUR, { day: 'numeric', month: 'short' })}`),
      st.plusChargee && ligne(G.plusChargee, nbTemps(st.plusChargee.nb, st.plusChargee.total), G.semaineDu(date(st.plusChargee.lundi, { day: 'numeric', month: 'short' }))),
      ligne(G.effortMoyen, st.effortMoyen === null ? '—' : String(Math.round(st.effortMoyen * 10) / 10).replace('.', ','), G.effortAide)),
    h('p.petit', G.toucherSemaine)));
}

/** Détail du corps : douleurs seulement (Q20 = C). @param {HTMLElement} racine @param {() => void} retour */
export function detailCorps(racine, retour) {
  const { douleurs } = donnees();
  const fin = Date.now(), de = fin - SEMAINES_PROGRES * 7 * JOUR;
  const zones = douleursParZone(douleurs, de, fin);
  const x = (/** @type {number} */ t) => Math.max(2, Math.min(98, (t - de) / (fin - de) * 100));
  afficher(racine, ecran(G.corps, retour,
    h('div.rappel', { style: 'flex-direction:row;align-items:center;gap:8px;padding:10px 14px;font-size:13px' }, picto(PICTOS.cadenas, { taille: 16, trait: 2.4 }), G.sante),
    groupe(G.douleurs8, h('section.carte', { style: 'gap:14px' },
      ...(zones.length ? zones.map(z => h('div', { style: 'display:flex;flex-direction:column;gap:6px' },
        h('div', { style: 'display:flex;justify-content:space-between;gap:8px;font-size:14px' }, h('b', nomZone(z.zone, z.cote)),
          h('span.petit', [`${z.fois} fois`, G.max(z.max), z.passee ? G.passee : G.derniere(date(z.derniere, { weekday: 'short', day: 'numeric' }))].join(' · '))),
        h('div.frise-douleur', { role: 'img', 'aria-label': z.points.map(p => `${date(p.t, { day: 'numeric', month: 'short' })} : ${p.passee ? G.passee : p.i}`).join(', ') },
          ...z.points.map(p => h('span', { class: p.passee ? 'passee' : '', style: `left:${x(p.t)}%;width:${8 + p.i * 1.4}px;height:${8 + p.i * 1.4}px` })))))
        : [h('span.petit', G.aucuneDouleur)]),
      zones.length > 0 && h('div', { style: 'display:flex;justify-content:space-between' }, h('span.petit', date(de, { day: 'numeric', month: 'short' })), h('span.petit', T.aujourdhui.titre.toLowerCase()))))));
}

/** Historique, mois ou année (Q21 = B). @param {HTMLElement} racine @param {() => void} retour */
export function historique(racine, retour) {
  const ici = () => historique(racine, retour);
  const { seances, passages, douleurs } = donnees();
  const d = etat.disc;
  const segVue = h('div.segments', { role: 'group', 'aria-label': G.historique },
    ...(/** @type {const} */ ([['mois', G.mois], ['annee', G.annee]])).map(([v, l]) => h('button', { 'aria-pressed': String(etat.vue === v), on: { click: () => { etat.vue = v; ici(); } } }, l)));
  /** @param {string} titre @param {string} lp @param {string} ls @param {() => void} prec @param {() => void} suiv @param {boolean} suivPossible */
  const fleches = (titre, lp, ls, prec, suiv, suivPossible) => h('div', { style: 'display:flex;align-items:center;justify-content:space-between' },
    h('button.icone', { 'aria-label': lp, on: { click: prec } }, '‹'), h('b', { style: 'font-size:17px' }, titre),
    h('button.icone', { 'aria-label': ls, disabled: !suivPossible, on: { click: suiv } }, '›'));

  if (etat.vue === 'mois') {
    const base = new Date(); base.setDate(1); base.setHours(0, 0, 0, 0); base.setMonth(base.getMonth() + etat.mois);
    const de = base.getTime();
    const a = new Date(base.getFullYear(), base.getMonth() + 1, 1).getTime();
    const avant = new Date(base.getFullYear(), base.getMonth() - 1, 1).getTime();
    const b = bilanPeriode(seances, passages, coffre.trouver, de, a, d);
    const enCours = etat.mois === 0;
    const jour = new Date().getDate();
    const p = bilanPeriode(seances, passages, coffre.trouver, avant, enCours ? memePeriode(new Date(avant), jour) : de, d);
    const moisAvant = date(avant, { month: 'long' });
    const nouveau = b.meilleur && (!p.meilleur || p.meilleur.eq !== b.meilleur.eq) && bilanPeriode(seances, passages, coffre.trouver, 0, de, d).meilleur?.eq !== b.meilleur.eq;
    const blocMeilleur = b.meilleur ? coffre.trouver(String(lire(b.meilleur.passage, 'bloc', ''))) : undefined;
    // calendrier : toutes les séances du mois
    const duMois = seances.filter(s => { const t = Number(lire(s, 'debut', 0)); return t >= de && t < a && lire(s, 'fin', 0); });
    const decalage = (base.getDay() + 6) % 7;
    const nbJours = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    const cases = Array.from({ length: Math.ceil((decalage + nbJours) / 7) * 7 }, (_, i) => {
      const j = i - decalage + 1;
      if (j < 1 || j > nbJours) return h('span');
      const s = duMois.find(x => new Date(Number(lire(x, 'debut', 0))).getDate() === j);
      return s ? h('button.jour-hist', { class: String(lire(s, 'activite', '')), 'aria-label': `${j} : ${lib(T.seance.activites, String(lire(s, 'activite', '')))}`, on: { click: () => seancePassee(racine, s.id, ici) } }, String(j))
        : h('span.jour-hist', String(j));
    });
    afficher(racine, ecran(G.historique, retour,
      segVue,
      fleches(majuscule(date(de, { month: 'long', year: 'numeric' })), G.moisPrecedent, G.moisSuivant, () => { etat.mois--; ici(); }, () => { etat.mois++; ici(); }, etat.mois < 0),
      segDisc(ici),
      h('div.lignes',
        ligne(G.seances, `${b.seances} · ${ecart(b.seances, p.seances)}`, enCours ? G.compareDebut(jour, moisAvant) : G.compare(moisAvant)),
        ligne(G.temps, `${hm(b.temps)} · ${ecart(b.temps, p.temps, hm)}`),
        ligne(G.passages, `${b.passages} · ${b.ok}`, G.dontReussis),
        ligne(G.reussite, b.reussite === null ? '—' : `${b.reussite} %${p.reussite !== null ? ' · ' + ecart(b.reussite, p.reussite) : ''}`),
        ligne(G.meilleur, b.meilleur ? `${b.meilleur.eq}${nouveau ? ' · ' + G.nouveau : ''}` : G.aucunReussi,
          b.meilleur ? [blocMeilleur ? String(lire(blocMeilleur, 'nom', '')) : '', date(Number(lire(b.meilleur.passage, 'heure', 0)), { weekday: 'short', day: 'numeric' })].filter(Boolean).join(', ') : undefined)),
      h('section.carte', h('div.cal', ...T.aujourdhui.jours.map(x => h('span.entete-cal', x)), ...cases)),
      h('p.petit', G.toucherJour)));
    return;
  }

  // année
  const an = annee(etat.annee, d, seances, passages, coffre.trouver);
  const max = Math.max(1, ...an.map(m => m.seances));
  const deb = depuisLeDebut(seances, passages, coffre.trouver, d);
  const niveauxConnus = an.filter(m => m.niveau);
  const debutAn = new Date(etat.annee, 0, 1).getTime(), finAn = new Date(etat.annee + 1, 0, 1).getTime();
  const bAn = bilanPeriode(seances, passages, coffre.trouver, debutAn, finAn, d);
  const nbDouleurs = douleurs.filter(x => { const t = Number(lire(x, 'heure', 0)); return t >= debutAn && t < finAn && !lire(x, 'passee', false) && !lire(x, 'suiviDe', ''); }).length;
  const anneeEnCours = new Date().getFullYear();
  afficher(racine, ecran(G.historique, retour,
    segVue,
    fleches(String(etat.annee), G.anneePrecedente, G.anneeSuivante, () => { etat.annee--; ici(); }, () => { etat.annee++; ici(); }, etat.annee < anneeEnCours),
    segDisc(ici),
    h('section.carte', h('h2', G.parMois, h('span.petit', G.niveauAuDessus)),
      h('div.barres-mois', ...an.map(m => {
        const contenu = [h('span.niv', m.niveau ?? ''), h('span.barre', { class: m.seances ? d : '', style: `height:${m.seances ? Math.max(4, m.seances / max * 80) : 2}px` }),
          h('span.etiquette-sem', 'JFMAMJJASOND'[m.mois])];
        return m.avenir || !m.seances ? h('span.col-mois', ...contenu)
          : h('button.col-mois', { 'aria-label': `${majuscule(date(m.debut, { month: 'long' }))} : ${m.seances} ${G.seancesCourt}${m.niveau ? ', ' + m.niveau : ''}`, on: { click: () => {
            const now = new Date(); etat.mois = (etat.annee - now.getFullYear()) * 12 + m.mois - now.getMonth(); etat.vue = 'mois'; ici();
          } } }, ...contenu);
      }))),
    h('div.lignes',
      ligne(G.depuisDebut, deb.premier ? `${deb.seances} · ${hm(deb.temps)}` : '—', deb.premier ? date(deb.premier, { day: 'numeric', month: 'long', year: 'numeric' }) : G.pasEncoreDonnees),
      niveauxConnus.length > 0 && ligne(G.niveauEvol, G.deA(/** @type {string} */ (niveauxConnus[0].niveau), /** @type {string} */ (niveauxConnus[niveauxConnus.length - 1].niveau))),
      ligne(G.reussite, bAn.reussite === null ? '—' : `${bAn.reussite} %`),
      ligne(G.douleursAnnee, String(nbDouleurs))),
    h('p.petit', G.toucherMois)));
}
