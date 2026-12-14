// Progrès (v0.3, Q18 à Q22) : 4 cartes de synthèse, chacune avec « Voir le
// détail » (niveau, semaines, corps, historique mois · année). Pas de mesures
// en v0.3 (Q20 = C). Les calculs sont dans noyau/progres.js.

import { h, afficher, picto, PICTOS } from './dom.js';
import { bandeau } from './coach.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { hm, lundi, JOUR, duree } from '../noyau/calculs.js';
import { INCLINAISONS } from '../noyau/echelles.js';
import { versSuivant, semaines, statsSemaines, douleursParZone, bilanPeriode, parCote, parInclinaison, causes, annee, depuisLeDebut, ACTIVITES, SEMAINES_PROGRES } from '../noyau/progres.js';
import { seancePassee } from './journal.js';
import { objectifActif, jalonsDe, ecranObjectif, editeurObjectif } from './objectif.js';
import { etatJalons, avancementCritere } from '../noyau/plan.js';
import { blocCourant } from './seances.js';
import { grandeTuile, drapeau, carteT, segPeriode, septJours } from './tuiles.js';
import { montrerMois } from './seances.js';

/** @typedef {import('../noyau/echelles.js').Discipline} Discipline */
/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {{retour: () => void, journal: (lundi: number) => void, reglages?: () => void}} Nav */

const G = T.progres;
/** @type {{disc: Discipline, vue: 'mois'|'annee', mois: number, annee: number, periode: number, semaineChoisie: number, parTemps: boolean}} */
const etat = { disc: 'bloc', vue: 'mois', mois: 0, annee: new Date().getFullYear(), periode: 8, semaineChoisie: 0, parTemps: false };
/** Navigation vers Programme › Mois (Q93), fixée par l'onglet. */
const nav0 = /** @type {{programmeMois?: (l: number) => void}} */ ({});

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
 * Onglet Évolution (Q44, Q81 à Q83) : carte ocre de l'objectif (avec « Pour avancer »),
 * puis 4 grandes tuiles au chiffre clé (Niveau · Semaine · Corps · Historique).
 * @param {HTMLElement} racine
 * @param {Nav} nav
 * @returns {HTMLElement[]}
 */
export function ongletProgres(racine, nav) {
  const { seances, passages, douleurs, profil } = donnees();
  /** @type {Record<string, string>} */
  const depart = profil ? lire(profil, 'niveauDepart', {}) : {};
  const ici = () => nav.retour();
  nav0.programmeMois = nav.journal;
  const disc = profil ? String(lire(profil, 'discipline', 'bloc')) : 'bloc';
  // Q82 : bloc et voie sur deux lignes dès qu'on pratique les deux
  const pratiquees = /** @type {const} */ (['bloc', 'voie']).filter(d => disc === 'deux' || disc === d || passages.some(p => lire(p, 'discipline', 'bloc') === d));
  const niv = pratiquees.map(d => { const v = versSuivant(d, passages, coffre.trouver); return { d, n: v.niveau ?? depart[d] ?? '', depuis: v.niveau ? v.depuis : null }; });
  const premier = niv[0];
  const ss = semaines(seances);
  const cette = ss[ss.length - 1];
  const st = statsSemaines(seances);
  const zones = douleursParZone(douleurs, Date.now() - 7 * JOUR);
  const debutMois = new Date(); debutMois.setDate(1); debutMois.setHours(0, 0, 0, 0);
  const avant = new Date(debutMois); avant.setMonth(avant.getMonth() - 1);
  const m = bilanPeriode(seances, passages, coffre.trouver, debutMois.getTime(), Infinity, null);
  const mp = bilanPeriode(seances, passages, coffre.trouver, avant.getTime(), memePeriode(avant, new Date().getDate()), null);
  return [
    h('header.entete', h('h1.grand', G.titre)),
    h('div.contenu',
      bandeau(racine, ici),
      carteObjectifEvolution(racine, ici),
      h('div.grille-tuiles',
        grandeTuile({ teinte: 'var(--t-niveau)', ico: ICO_NIV, titre: G.niveauCourt, nom: 'niveau',
          grand: premier?.n ? `${T.seance.activites[premier.d]} ${premier.n}` : G.aucun,
          sous: [premier?.depuis ? G.depuis(date(premier.depuis, { day: 'numeric', month: 'short' })) : '', ...niv.slice(1).filter(x => x.n).map(x => `${T.seance.activites[x.d]} ${x.n}`)].filter(Boolean).join(' · '),
          onclick: () => { if (premier) etat.disc = premier.d; detailNiveau(racine, ici); } }),
        grandeTuile({ teinte: 'var(--t-semaine)', ico: ICO_SEM, titre: G.semaineCourt, plein: true, nom: 'semaine', grand: G.nSeances(cette.nb),
          sous: `${hm(cette.total)}${st.moyenneNb !== null ? ' · ' + G.moyenneCourt(String(Math.round(st.moyenneNb * 10) / 10).replace('.', ',')) : ''}`, onclick: () => detailSemaines(racine, nav) }),
        grandeTuile({ teinte: 'var(--t-corps)', ico: ICO_CORPS, titre: G.corpsCourt, nom: 'corps', grand: zones.length ? G.nDouleurs(zones.length) : G.rienASignaler,
          sous: zones.length ? `${zones.slice(0, 2).map(z => nomZone(z.zone, z.cote).toLowerCase()).join(', ')}, ${G.cetteSemaineCourt}` : '', onclick: () => detailCorps(racine, ici) }),
        grandeTuile({ teinte: 'var(--t-histo)', ico: ICO_HISTO, titre: G.historique, nom: 'historique', grand: `${majuscule(date(debutMois.getTime(), { month: 'long' }))} · ${m.seances}`,
          sous: G.parRapport(ecart(m.seances, mp.seances), date(avant.getTime(), { month: 'long' })), onclick: () => { etat.vue = 'mois'; etat.mois = 0; historique(racine, ici); } })))
  ];
}

const ICO_NIV = 'M3 17l6-6 4 4 7-7M14 8h6v6';
const ICO_SEM = 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M10 2h4';
const ICO_CORPS = 'M12 3l10 18H2zM12 10v5M12 18v.5';
const ICO_HISTO = 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4';

/**
 * Q81 : carte ocre de l'objectif — titre et échéance, frise des jalons (drapeaux, H5),
 * « Jalon 2/4 : … », « Pour avancer : » = feux verts pas encore verts du bloc en cours
 * (sans bloc : critères du jalon en cours), 2 lignes au plus. Toucher → Mon objectif.
 * @param {HTMLElement} racine @param {() => void} retour
 */
function carteObjectifEvolution(racine, retour) {
  const o = objectifActif();
  if (!o) return h('button.carte-lien.pointilles', { on: { click: () => editeurObjectif(racine, retour) } }, h('b', { style: 'flex:1' }, G.fixerObjectif), h('span.fleche', '›'));
  const { passages } = donnees();
  const etats = etatJalons(jalonsDe(o), passages, coffre.trouver);
  const i = etats.findIndex(e => e.enCours);
  const ech = Number(lire(o, 'echeance', 0));
  const bc = blocCourant();
  /** @type {import('../noyau/plan.js').Critere[]} */
  const feux = bc ? lire(bc, 'feux', []) : [];
  const manquants = (feux.length ? feux : i >= 0 ? etats[i].criteres : []).map(c => ({ c, a: avancementCritere(c, passages, coffre.trouver) })).filter(x => !x.a.atteint).slice(0, 2);
  return h('button.carte-ocre.carte-objectif-evol', { on: { click: () => ecranObjectif(racine, retour) } },
    h('span.ligne-titre', h('span.petit', G.monObjectif), h('span', '›')),
    h('b.titre-ocre', { style: 'font-size:21px' }, `${String(lire(o, 'titre', ''))}${ech ? ' · ' + G.dIci(date(ech, { month: 'long' })) : ''}`),
    etats.length > 0 && h('div.frise-drapeaux', ...etats.map(e => h('span.pas', { class: e.atteint ? 'atteint' : e.enCours ? 'en-cours' : '' },
      h('span.rond', e.atteint ? '✓' : ''), h('span.nom', drapeau(), String(lire(e.jalon, 'titre', '')).slice(0, 10))))),
    i >= 0 && h('span', { style: 'font-size:13px' }, G.jalonN(i + 1, etats.length), h('b', String(lire(etats[i].jalon, 'titre', '')))),
    manquants.length > 0 && h('span.pour-avancer', h('b', G.pourAvancer), manquants.map(x => G.encore(x.a.requis - x.a.blocs, T.objectif.critere(x.c.cote, x.c.blocs, x.c.discipline, '').replace(/^\d+\s*/, ''))).join(' · ')));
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

/** Barres horizontales : plein = réussis, clair = essayés. @param {string} lib @param {number} ok @param {number} tot @param {number} max @param {string} coul @param {string} [droite] */
const barreH = (lib, ok, tot, max, coul, droite) => h('div.barre-h',
  h('b.lib-h', lib),
  h('span.piste', h('span.fond-h', { style: `width:${Math.max(4, tot / Math.max(1, max) * 100)}%;background:${coul}` }, h('span.plein-h', { style: `width:${tot ? ok / tot * 100 : 0}%;background:${coul}` }))),
  h('span.val-h', droite ?? `${ok}/${tot}`));

/** Petite courbe en SVG (texte en DOM, pas d'injection). @param {Array<number|null>} vals @param {string} coul @param {string[]} etiquettes @param {Array<number>} [fond] */
function courbe(vals, coul, etiquettes, fond) {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 320, H = 110, n = vals.length;
  const nums = /** @type {number[]} */ (vals.filter(v => v !== null));
  const max = Math.max(1, ...nums, ...(fond ?? [])), min = 0;
  const x = (/** @type {number} */ i) => 14 + i * (W - 28) / Math.max(1, n - 1);
  const y = (/** @type {number} */ v) => H - 18 - (v - min) / (max - min) * (H - 30);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', '100%'); svg.setAttribute('aria-hidden', 'true');
  const el = (/** @type {string} */ t, /** @type {Record<string, string|number>} */ a) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); svg.appendChild(e); return e; };
  if (fond) fond.forEach((v, i) => el('rect', { x: x(i) - 9, y: y(v), width: 18, height: H - 18 - y(v), rx: 3, fill: 'var(--creux)' }));
  const pts = vals.map((v, i) => v === null ? null : `${x(i)},${y(v)}`).filter(Boolean).join(' ');
  if (pts) el('polyline', { points: pts, fill: 'none', stroke: coul, 'stroke-width': 3, 'stroke-linejoin': 'round' });
  vals.forEach((v, i) => { if (v !== null) el('circle', { cx: x(i), cy: y(v), r: 4, fill: coul }); });
  etiquettes.forEach((t, i) => { if (!t) return; const e = el('text', { x: x(i), y: H - 3, 'font-size': 10, 'text-anchor': 'middle', fill: 'var(--gris)' }); e.textContent = t; });
  return svg;
}

/** Détail du niveau (Q84 à Q86). @param {HTMLElement} racine @param {() => void} retour */
export function detailNiveau(racine, retour) {
  const d = etat.disc;
  const { passages, profil } = donnees();
  const v = versSuivant(d, passages, coffre.trouver);
  /** @type {Record<string, string>} */
  const depart = profil ? lire(profil, 'niveauDepart', {}) : {};
  const de = Date.now() - etat.periode * 7 * JOUR, a = Infinity;
  const cotes = parCote(d, passages, coffre.trouver, de, a);
  const incl = parInclinaison(d, passages, coffre.trouver, de, a);
  const cs = Object.entries(causes(d, passages, coffre.trouver, de, a)).filter(([k]) => k).sort((x, y) => y[1] - x[1]).slice(0, 3);
  const ici = () => detailNiveau(racine, retour);
  const chiffre = v.niveau ?? depart[d] ?? '';
  const o = objectifActif();
  const jalon = o ? etatJalons(jalonsDe(o), passages, coffre.trouver).find(x => x.enCours) : undefined;
  const bc = blocCourant();
  /** @type {import('../noyau/plan.js').Critere[]} */
  const feux = bc ? lire(bc, 'feux', []) : [];
  const seuil = feux.find(f => f.reussite)?.reussite ?? 50;
  const an = annee(new Date().getFullYear(), d, donnees().seances, passages, coffre.trouver);
  const maxC = Math.max(1, ...cotes.map(c => c.essayes));
  afficher(racine, ecran(G.niveau, retour,
    segDisc(ici),
    o && h('span.petit', G.rappelObjectif(String(lire(o, 'titre', '')), jalon ? String(lire(jalon.jalon, 'titre', '')) : '')),
    carteT('var(--t-niveau)', ICO_NIV, G.niveau, '',
      h('span', { style: 'display:flex;align-items:baseline;gap:10px' }, h('b.grand-chiffre', { style: 'font-size:40px' }, chiffre || '—'),
        h('span.petit', v.niveau && v.depuis ? G.depuis(date(v.depuis, { day: 'numeric', month: 'long' })) : (chiffre ? G.depart : G.aucun))),
      h('span', { style: 'font-size:14px' }, h('b', v.niveau ? (v.suivant ? G.vers(v.suivant, v.blocs, v.requis, d) : G.sommet) : G.pourUnNiveau(v.blocs, v.requis, d))),
      h('span.jauge', h('span', { class: d, style: `width:${Math.round(v.blocs / Math.max(1, v.requis) * 100)}%` })),
      h('span.petit', G.regle(v.requis, d))),
    segPeriode(etat.periode, n => { etat.periode = n; ici(); }),
    carteT('var(--t-histo)', ICO_NIV, G.pyramide, G.reussisEssayes,
      ...(cotes.length ? [...cotes].reverse().map(c => barreH(c.eq, c.reussis, c.essayes, maxC, `var(--${d})`)) : [h('span.petit', G.rienPeriode)])),
    carteT('var(--t-niveau)', 'M5 20L19 4M5 20h6', G.parInclCourt, G.reussite,
      ...(Object.keys(incl).length ? Object.entries(INCLINAISONS).filter(([k]) => incl[k]).map(([k, i]) => {
        const x = incl[k], pc = Math.round(x.ok / x.total * 100);
        return barreH(i.nom, pc, 100, 100, pc >= seuil ? 'var(--ok)' : 'var(--ocre)', `${pc} %`);
      }).concat([h('span.petit', G.vertQuand(seuil))]) : [h('span.petit', G.rienPeriode)])),
    carteT('var(--t-histo)', ICO_NIV, G.niveauParMois, String(new Date().getFullYear()),
      (() => {
        const echelle = [...new Set(an.map(m => m.niveau).filter(Boolean))];
        if (!echelle.length) return h('span.petit', G.rien);
        const rang = (/** @type {string|null} */ n) => n ? echelle.indexOf(n) + 1 : null;
        return h('div', courbe(an.map(m => m.avenir ? null : rang(m.niveau)), `var(--${d})`, an.map(m => 'JFMAMJJASOND'[m.mois])),
          h('span.petit', an.filter(m => m.niveau).map(m => `${'JFMAMJJASOND'[m.mois]} ${m.niveau}`).join(' · ')));
      })()),
    carteT('var(--t-corps)', ICO_CORPS, G.causesCourt, G.troisPremieres,
      ...(cs.length ? cs.map(([k, n]) => barreH(lib(T.bilan.causes, k), n, n, cs[0][1], 'var(--t-corps)', String(n))) : [h('span.petit', G.rienPeriode)]))));
}

/** Détail de la semaine (Q87 à Q89). @param {HTMLElement} racine @param {Nav} nav */
export function detailSemaines(racine, nav) {
  const { seances } = donnees();
  const ici = () => detailSemaines(racine, nav);
  const ss = semaines(seances, etat.periode);
  const cette = ss[ss.length - 1];
  const st = statsSemaines(seances);
  const prev = coffre.liste('prevue').filter(p => p.carnet === monCarnet() && lundi(Number(lire(p, 'jour', 0))) === cette.lundi);
  const faitesCette = seances.filter(s => lire(s, 'fin', 0) && lundi(Number(lire(s, 'debut', 0))) === cette.lundi);
  const actsJours = Array.from({ length: 7 }, (_, i) => { const s = faitesCette.find(x => Math.floor((Number(lire(x, 'debut', 0)) - cette.lundi) / JOUR) === i); return s ? String(lire(s, 'activite', '')) : ''; });
  const max = Math.max(1, ...ss.map(s => s.total));
  const moy = st.moyenneTemps;
  const totalPer = ACTIVITES.map(a => ({ a, t: ss.reduce((n, s) => n + (s.par[a] ?? 0), 0) }));
  const tot = totalPer.reduce((n, x) => n + x.t, 0);
  // charge = durée (min) × effort, par semaine (Q88)
  const charge = ss.map(s => seances.filter(x => lire(x, 'fin', 0) && lundi(Number(lire(x, 'debut', 0))) === s.lundi).reduce((n, x) => n + Math.round(duree(x) / 60000) * Number(lire(x, 'effort', 0)), 0));
  const sansEffort = seances.filter(x => lire(x, 'fin', 0) && Number(lire(x, 'debut', 0)) >= ss[0].lundi && !Number(lire(x, 'effort', 0))).length;
  const moyAvant = (/** @type {number} */ i) => { const v = charge.slice(Math.max(0, i - 4), i); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const choisie = etat.semaineChoisie ? ss.find(s => s.lundi === etat.semaineChoisie) : undefined;
  afficher(racine, ecran(G.semaineCourt, nav.retour,
    carteT('var(--t-semaine)', ICO_SEM, G.cette, `${date(cette.lundi, { day: 'numeric', month: 'short' })} → ${date(cette.lundi + 6 * JOUR, { day: 'numeric', month: 'short' })}`,
      septJours(actsJours),
      h('span', { style: 'font-size:14px' }, h('b', hm(cette.total)), ` · ${G.nSeances(cette.nb)}${prev.length ? ' · ' + T.prog.faitesPrevues(faitesCette.filter(s => lire(s, 'prevue', '')).length, prev.length) : ''}`)),
    segPeriode(etat.periode, n => { etat.periode = n; etat.semaineChoisie = 0; ici(); }),
    carteT('var(--t-semaine)', ICO_HISTO, G.lesSemaines, G.moyennePointilles,
      h('div.barres-sem.v2', { style: 'position:relative' },
        moy !== null && h('span.ligne-moyenne', { style: `bottom:${18 + moy / max * 110}px` }),
        ...ss.map((s, i) => h('button.col-sem', { 'aria-label': `${G.semaineDu(date(s.lundi, { day: 'numeric', month: 'long' }))} : ${s.nb} · ${hm(s.total)}`, class: s.lundi === etat.semaineChoisie ? 'choisie' : '', on: { click: () => { etat.semaineChoisie = s.lundi; ici(); } } },
          h('span.pile', { style: 'height:110px' }, ...ACTIVITES.filter(a => s.par[a] > 0).map(a => h('span', { class: a, style: `height:${Math.max(5, s.par[a] / max * 106)}px` }))),
          h('span.etiquette-sem', ss.length > 12 ? (i % 4 === 0 ? date(s.lundi, { day: 'numeric', month: 'numeric' }) : '') : i === ss.length - 1 ? 'cette' : date(s.lundi, { day: 'numeric', month: 'numeric' }))))),
      legende(),
      choisie && h('div.detail-semaine',
        h('b', G.semaineDu(date(choisie.lundi, { day: 'numeric', month: 'long' }))),
        h('span.petit', [hm(choisie.total), G.nSeances(choisie.nb), ...ACTIVITES.filter(a => choisie.par[a] > 0).map(a => `${T.seance.activites[a].toLowerCase()} ${hm(choisie.par[a])}`)].join(' · ')),
        h('button.btn.tonal.petit-btn', { style: 'align-self:flex-start', on: { click: () => nav.journal(choisie.lundi) } }, G.voirDansProgramme))),
    carteT('var(--t-semaine)', ICO_HISTO, G.repartition, '',
      tot ? h('div.repartition', ...totalPer.filter(x => x.t).map(x => h('span', { class: x.a, style: `flex:${x.t}` }))) : h('span.petit', G.rienPeriode),
      tot > 0 && h('span.petit', totalPer.filter(x => x.t).map(x => `${T.seance.activites[x.a].toLowerCase()} ${Math.round(x.t / tot * 100)} %`).join(' · '))),
    carteT('var(--ocre)', ICO_NIV, G.charge, G.chargeDroite,
      courbe(charge, 'var(--ocre-f)', ss.map((s, i) => ss.length > 12 ? '' : i === ss.length - 1 ? 'cette' : date(s.lundi, { day: 'numeric', month: 'numeric' }))),
      h('span.petit', [moyAvant(charge.length - 1) !== null ? G.chargeMoyenne(charge[charge.length - 1], Math.round(/** @type {number} */ (moyAvant(charge.length - 1)))) : '', sansEffort ? G.sansEffort(sansEffort) : ''].filter(Boolean).join(' · ')))));
}

/** Détail du corps (Q90 à Q92). @param {HTMLElement} racine @param {() => void} retour */
export function detailCorps(racine, retour) {
  const { douleurs, seances } = donnees();
  const ici = () => detailCorps(racine, retour);
  const recentes = douleursParZone(douleurs, Date.now() - 14 * JOUR);
  const fin = Date.now(), de = fin - etat.periode * 7 * JOUR;
  const zones = douleursParZone(douleurs, de, fin);
  const maxF = Math.max(1, ...zones.map(z => z.fois));
  const ss = semaines(seances, etat.periode);
  const charge = ss.map(s => seances.filter(x => lire(x, 'fin', 0) && lundi(Number(lire(x, 'debut', 0))) === s.lundi).reduce((n, x) => n + Math.round(duree(x) / 60000) * Number(lire(x, 'effort', 0)), 0));
  const z0 = zones[0];
  const parSem = z0 ? ss.map(s => { const vs = z0.points.filter(p => p.t >= s.lundi && p.t < s.lundi + 7 * JOUR && !p.passee).map(p => p.i); return vs.length ? Math.max(...vs) : null; }) : [];
  const maxCharge = Math.max(1, ...charge);
  afficher(racine, ecran(G.corpsCourt, retour,
    carteT('var(--t-corps)', ICO_CORPS, G.enCeMoment, G.quatorze,
      ...(recentes.length ? recentes.map(z => {
        const pts = z.points.filter(p => !p.passee);
        const der = pts.at(-1)?.i ?? 0, avant = pts.at(-2)?.i;
        const fl = avant === undefined ? '' : der > avant ? ' ↑' : der < avant ? ' ↓' : ' =';
        return h('div.ligne', { style: 'padding:6px 0' }, h('span.lib', nomZone(z.zone, z.cote), h('span.petit', z.passee ? G.passee : G.derniere(date(z.derniere, { weekday: 'short', day: 'numeric' })))), h('span.val', h('b', `${der}/10${fl}`)));
      }) : [h('span', { style: 'font-size:15px;font-weight:700' }, G.rienASignaler)])),
    segPeriode(etat.periode, n => { etat.periode = n; ici(); }),
    carteT('var(--t-corps)', ICO_CORPS, G.parZone, G.foisMax,
      ...(zones.length ? zones.map(z => barreH(nomZone(z.zone, z.cote), z.fois, z.fois, maxF, 'var(--t-corps)', `${z.fois} · max ${z.max}`)) : [h('span.petit', G.aucuneDouleur)])),
    z0 && carteT('var(--t-corps)', ICO_NIV, G.auFil, nomZone(z0.zone, z0.cote).toLowerCase(),
      courbe(parSem, 'var(--t-corps)', ss.map((s, i) => ss.length > 12 ? '' : date(s.lundi, { day: 'numeric', month: 'numeric' })), charge.map(c => c / maxCharge * 10)),
      h('span.petit', G.fondCharge)),
    h('div.rappel', { style: 'flex-direction:row;align-items:center;gap:8px;padding:10px 14px;font-size:13px' }, picto(PICTOS.cadenas, { taille: 16, trait: 2.4 }), G.santeLongue)));
}

/** Historique (Q93 à Q95). @param {HTMLElement} racine @param {() => void} retour */
export function historique(racine, retour) {
  const ici = () => historique(racine, retour);
  const { seances, passages } = donnees();
  const d = etat.disc;
  const segVue = h('div.segments', { role: 'group', 'aria-label': G.historique },
    ...(/** @type {const} */ ([['mois', G.mois], ['annee', G.annee]])).map(([v, l]) => h('button', { 'aria-pressed': String(etat.vue === v), on: { click: () => { etat.vue = v; ici(); } } }, l)));
  /** @param {string} titre @param {string} lp @param {string} ls @param {() => void} prec @param {() => void} suiv @param {boolean} suivPossible */
  const fleches = (titre, lp, ls, prec, suiv, suivPossible) => h('div', { style: 'display:flex;align-items:center;justify-content:space-between' },
    h('button.btn.petit-btn', { 'aria-label': lp, on: { click: prec } }, '‹'), h('b', { style: 'font:800 19px/1.1 var(--chiffres)' }, titre),
    h('button.btn.petit-btn', { 'aria-label': ls, disabled: !suivPossible, on: { click: suiv } }, '›'));

  if (etat.vue === 'mois') {
    const base = new Date(); base.setDate(1); base.setHours(0, 0, 0, 0); base.setMonth(base.getMonth() + etat.mois);
    const de = base.getTime();
    const a = new Date(base.getFullYear(), base.getMonth() + 1, 1).getTime();
    const avant = new Date(base.getFullYear(), base.getMonth() - 1, 1).getTime();
    const b = bilanPeriode(seances, passages, coffre.trouver, de, a, null);
    const enCours = etat.mois === 0;
    const jour = new Date().getDate();
    const p = bilanPeriode(seances, passages, coffre.trouver, avant, enCours ? memePeriode(new Date(avant), jour) : de, null);
    const moisAvant = date(avant, { month: 'long' });
    afficher(racine, ecran(G.historique, retour,
      segVue,
      fleches(majuscule(date(de, { month: 'long', year: 'numeric' })), G.moisPrecedent, G.moisSuivant, () => { etat.mois--; ici(); }, () => { etat.mois++; ici(); }, etat.mois < 0),
      carteT('var(--t-histo)', ICO_HISTO, G.compareA(moisAvant), enCours ? G.memePeriode : '',
        ligne(G.seances, `${b.seances} · ${ecart(b.seances, p.seances)}`),
        ligne(G.temps, `${hm(b.temps)} · ${ecart(b.temps, p.temps, hm)}`),
        ligne(G.passages, `${b.passages} · ${ecart(b.passages, p.passages)}`),
        ligne(G.reussisCourt, `${b.ok} · ${ecart(b.ok, p.ok)}`),
        ligne(G.meilleur, b.meilleur ? b.meilleur.eq : G.aucunReussi)),
      h('button.carte-lien', { on: { click: () => { const l = lundi(de + 3 * JOUR); montrerMois(etat.mois); nav0.programmeMois?.(l); } } }, h('b', { style: 'flex:1' }, G.voirCalendrier), h('span.fleche', '›'))));
    return;
  }

  // année (Q94, Q95)
  const an = annee(etat.annee, d, seances, passages, coffre.trouver);
  const debutAn = new Date(etat.annee, 0, 1).getTime();
  const anneeEnCours = new Date().getFullYear();
  const fins = seances.filter(s => lire(s, 'fin', 0));
  const moisL = Array.from({ length: 12 }, (_, m) => {
    const d0 = new Date(etat.annee, m, 1).getTime(), d1 = new Date(etat.annee, m + 1, 1).getTime();
    const nb = new Date(etat.annee, m + 1, 0).getDate();
    const ss = fins.filter(s => { const t = Number(lire(s, 'debut', 0)); return t >= d0 && t < d1; });
    const temps = ss.reduce((n, s) => n + duree(s), 0);
    return { m, d0, nb, ss, temps, par: Object.fromEntries(ACTIVITES.map(a => [a, ss.filter(s => lire(s, 'activite') === a).length])) };
  });
  const maxS = Math.max(1, ...moisL.map(x => etat.parTemps ? x.temps : x.ss.length));
  void debutAn;
  afficher(racine, ecran(G.historique, retour,
    segVue,
    fleches(String(etat.annee), G.anneePrecedente, G.anneeSuivante, () => { etat.annee--; ici(); }, () => { etat.annee++; ici(); }, etat.annee < anneeEnCours),
    carteT('var(--t-histo)', ICO_HISTO, G.calendrierAnnee, G.nJours(new Set(fins.filter(s => new Date(Number(lire(s, 'debut', 0))).getFullYear() === etat.annee).map(s => new Date(Number(lire(s, 'debut', 0))).toDateString())).size),
      h('div.cal-annee', ...moisL.map(x => h('div.mois-annee', h('span.nom-mois', majuscule(date(x.d0, { month: 'short' }))),
        h('span.cases', ...Array.from({ length: 31 }, (_, j) => { const s = j < x.nb ? x.ss.find(y => new Date(Number(lire(y, 'debut', 0))).getDate() === j + 1) : undefined; return h('span', { class: j >= x.nb ? 'hors' : s ? String(lire(s, 'activite', '')) : '' }); })))))),
    carteT('var(--t-histo)', ICO_NIV, G.parMoisCourt, '',
      h('div.segments', h('button', { 'aria-pressed': String(!etat.parTemps), on: { click: () => { etat.parTemps = false; ici(); } } }, G.seances), h('button', { 'aria-pressed': String(etat.parTemps), on: { click: () => { etat.parTemps = true; ici(); } } }, G.temps)),
      h('div.barres-annee', ...moisL.map(x => h('span.col-annee',
        h('span.pile', { style: 'height:90px' }, ...ACTIVITES.filter(a => x.par[a]).map(a => h('span', { class: a, style: `height:${Math.max(3, (etat.parTemps ? x.ss.filter(s => lire(s, 'activite') === a).reduce((n, s) => n + duree(s), 0) : x.par[a]) / maxS * 86)}px` }))),
        h('span.etiquette-sem', 'JFMAMJJASOND'[x.m]),
        h('span.niv-mois', an[x.m].niveau ?? '')))),
      h('span.petit', G.niveauSous(T.seance.activites[d]))),
    segDisc(ici)));
}
