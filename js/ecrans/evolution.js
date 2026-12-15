// Évolution repensée (0.7.2, D12 modifiée, Q178 à Q183, toile page 15).
// - Le grimpeur seul : cinq questions, une réponse chacune (S3).
// - Le coach : le tableau de ses grimpeurs (S4) ; « Moi » = sa propre Évolution (S6) ;
//   dans le carnet d'un grimpeur, la même page avec « À surveiller » en tête (S2).
// - La page complète (S6) va du général au détail ; la période choisie vaut pour toute la page
//   (4 sem. · 3 mois · 1 an · Tout · Choisir…, sur une ligne : G8) ; chaque carte ouvre son détail (Q181).

import { h } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { lundi, JOUR, duree } from '../noyau/calculs.js';
import { INCLINAISONS } from '../noyau/echelles.js';
import { ACTIVITES, parCote, parInclinaison, causes, douleursParZone, recordsPeriode, bilanPeriode } from '../noyau/progres.js';
import { periode, avant, nbSemaines, niveau, chiffres, alertes, forcesFaiblesses, courbeAffichable, regularite, parMois } from '../noyau/evolution.js';
import { etatJalons, avancementCritere, statut, prevuesActives } from '../noyau/plan.js';
import { definitions, serie, tendance } from '../noyau/mesures.js';
import { enteteCarnet, carnetVu, estCoach, grimpeurs, liens, entrerCarnet, quitterCarnet } from './coach.js';
import { jalonsDe, ecranObjectif, editeurObjectif } from './objectif.js';
import { detailNiveau, detailSemaines, detailCorps, historiqueDuMois, reglerDetails } from './progres.js';
import { blocCourant } from './seances.js';
import { joursDe } from './profil.js';
import { nomCourt } from '../noyau/personne.js';
import { mesMesures, mesProfil } from './mesures.js';
import { roue } from './roue.js';
import { COULEUR_ACT } from './tuiles.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {import('../noyau/echelles.js').Discipline} Discipline */
/** @typedef {import('../noyau/evolution.js').Periode} Periode */
/** @typedef {import('../noyau/evolution.js').ClePeriode} ClePeriode */
/** @typedef {{retour: () => void, journal: (lundi: number) => void}} Nav */

const E = T.evo;
const NS = 'http://www.w3.org/2000/svg';

/** État gardé entre deux affichages. */
const etat = {
  /** @type {ClePeriode} */ cle: '3m',
  /** @type {ClePeriode} */ cleQuestions: '4s',
  /** @type {{de: number, a: number}|null} */ choix: null,
  /** @type {Discipline} */ disc: 'bloc',
  /** @type {'grimpeurs'|'moi'} */ coach: 'grimpeurs',
  complet: false
};

/** @param {number} t @param {Intl.DateTimeFormatOptions} o */
const date = (t, o) => new Date(t).toLocaleDateString('fr-BE', o);
/** « 4 h 10 », « 40 min ». @param {number} ms */
const hm = (ms) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const virgule = (/** @type {number} */ n, k = 1) => String(Math.round(n * 10 ** k) / 10 ** k).replace('.', ',');
const nomAct = (/** @type {string} */ a) => T.seance.activites[/** @type {'bloc'} */ (a)] ?? a;
const lib = (/** @type {Record<string, string>} */ d, /** @type {string} */ k) => d[k] ?? k;
/** @param {string} zone @param {string} cote */
const nomZone = (zone, cote) => { const z = lib(T.seance.zones, zone); return cote && cote !== 'deux' ? `${z} ${lib(T.seance.cotes, cote).slice(0, 1)}` : z; };

/** Les données d'un carnet. @param {string} c */
function donneesDe(c) {
  const seances = coffre.liste('seance').filter(s => s.carnet === c);
  return {
    seances,
    passages: coffre.liste('passage').filter(p => p.carnet === c),
    douleurs: coffre.liste('douleur').filter(d => d.carnet === c),
    profil: coffre.liste('profil').find(p => p.carnet === c),
    prevues: prevuesActives(coffre.liste('prevue').filter(p => p.carnet === c), coffre.liste('programme').filter(p => p.carnet === c))
  };
}
/** @typedef {ReturnType<typeof donneesDe>} Donnees */

/** Les disciplines pratiquées : celles du profil, sinon celles des passages. @param {Donnees} d @returns {Discipline[]} */
function pratiquees(d) {
  const disc = d.profil ? String(lire(d.profil, 'discipline', '')) : '';
  const vues = new Set(d.passages.map(p => { const b = coffre.trouver(String(lire(p, 'bloc', ''))); return String(b ? lire(b, 'discipline', 'bloc') : lire(p, 'discipline', 'bloc')); }));
  /** @type {Discipline[]} */
  const out = (/** @type {const} */ (['bloc', 'voie'])).filter(x => disc === 'deux' || disc === x || vues.has(x));
  return out.length ? out : ['bloc'];
}

/** L'objectif actif d'un carnet et où il en est. @param {string} c @param {Element[]} passages */
function objectifDe(c, passages) {
  const o = coffre.liste('objectif').filter(x => x.carnet === c && lire(x, 'actif', true) && !lire(x, 'avenir', false))
    .sort((a, b) => Number(lire(b, 'echeance', 0)) - Number(lire(a, 'echeance', 0)))[0];
  if (!o) return null;
  const etats = etatJalons(jalonsDe(o), passages, coffre.trouver);
  const crit = etats.flatMap(e => e.avancement.map(a => e.atteint || a.atteint));
  const i = etats.findIndex(e => e.enCours);
  return { o, etats, atteints: crit.filter(Boolean).length, total: crit.length, i };
}

/** Texte d'un critère. @param {import('../noyau/plan.js').Critere} c */
const texteCritere = (c) => T.objectif.critere(c.cote, c.blocs, c.discipline, c.inclinaison ? (INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (c.inclinaison)]?.nom ?? '').toLowerCase() : '');

// ---------- petits dessins ----------

/** @param {number} w @param {number} hh @param {(el: (t: string, a: Record<string, string|number>) => SVGElement) => void} f */
function svg(w, hh, f) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', `0 0 ${w} ${hh}`); s.setAttribute('width', '100%'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('preserveAspectRatio', 'none');
  f((t, a) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); s.appendChild(e); return e; });
  return s;
}
/** Petite courbe en escalier (niveau) ou lisse (mesures). @param {number[]} vals @param {string} coul @param {{aire?: boolean, w?: number, h?: number}} [o] */
function spark(vals, coul, o = {}) {
  const w = o.w ?? 110, hh = o.h ?? 34;
  const min = Math.min(...vals), max = Math.max(...vals);
  const x = (/** @type {number} */ i) => 3 + i * (w - 6) / Math.max(1, vals.length - 1);
  const y = (/** @type {number} */ v) => max === min ? hh / 2 : hh - 4 - (v - min) / (max - min) * (hh - 8);
  return svg(w, hh, el => {
    const pts = vals.map((v, i) => `${x(i)},${y(v)}`).join(' ');
    if (o.aire) el('polygon', { points: `${x(0)},${hh} ${pts} ${x(vals.length - 1)},${hh}`, fill: coul, opacity: 0.22 });
    el('polyline', { points: pts, fill: 'none', stroke: coul, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' });
    el('circle', { cx: x(vals.length - 1), cy: y(vals[vals.length - 1]), r: 3, fill: coul });
  });
}
/** Anneau d'avancement. @param {number} frac @param {string} texte */
function anneau(frac, texte) {
  const r = 26, c = 2 * Math.PI * r;
  return h('span.evo-anneau', svg(64, 64, el => {
    el('circle', { cx: 32, cy: 32, r, fill: 'none', stroke: 'var(--prog-pale)', 'stroke-width': 8 });
    el('circle', { cx: 32, cy: 32, r, fill: 'none', stroke: 'var(--prog)', 'stroke-width': 8, 'stroke-dasharray': `${c * Math.max(0, Math.min(1, frac))} ${c}`, transform: 'rotate(-90 32 32)', 'stroke-linecap': 'round' });
  }), h('b', { class: texte.length > 4 ? 'long' : '' }, texte));
}
/** Jauge horizontale. @param {number} frac @param {string} [coul] */
const jauge = (frac, coul) => h('span.evo-jauge', h('span', { style: `width:${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%${coul ? ';background:' + coul : ''}` }));

/** Une carte d'Évolution : titre, à droite son résumé et ›, puis son contenu ; toute la carte ouvre le détail. */
function carte(/** @type {string} */ titre, /** @type {string} */ droite, /** @type {(() => void)|null} */ ouvrir, /** @type {Array<Node|string|false|null|undefined>} */ ...corps) {
  return h(ouvrir ? 'button.carte.evo-carte' : 'section.carte.evo-carte', { 'data-carte': titre, on: ouvrir ? { click: ouvrir } : undefined },
    h('span.evo-tete', h('b', titre), h('span.petit', droite), ouvrir && h('span.fleche', '›')), ...corps);
}
/** Une tendance colorée. @param {number} n @param {string} texte @param {boolean} [mauvais] la hausse est une mauvaise nouvelle */
const tendanceTxt = (n, texte, mauvais = false) => h('span.evo-tend', { class: n === 0 ? '' : (n > 0) !== mauvais ? 'bon' : 'mauvais' }, `${n > 0 ? '↑ ' : n < 0 ? '↓ ' : '= '}${texte}`);

// ---------- période ----------

/** La période en cours. @param {Donnees} d @param {ClePeriode} cle */
function periodeDe(d, cle) {
  if (cle === 'choix' && etat.choix) return { cle, ...etat.choix };
  return periode(cle === 'choix' ? '3m' : cle, { seances: d.seances });
}
const moisCourt = (/** @type {number} */ t) => date(t, { month: 'short', year: '2-digit' });

/** Sélecteur de période sur une ligne (G8). @param {ClePeriode[]} cles @param {ClePeriode} cle @param {(c: ClePeriode) => void} choisir @param {Donnees} d */
function selecteur(cles, cle, choisir, d) {
  return h('div.segments.seg-periode', { role: 'group', 'aria-label': E.periode },
    ...cles.map(c => h('button', { 'aria-pressed': String(c === cle), on: { click: () => c === 'choix' ? choisirPeriode(d, choisir) : choisir(c) } },
      c === 'choix' && cle === 'choix' && etat.choix ? `${moisCourt(etat.choix.de)} → ${moisCourt(etat.choix.a - JOUR)}` : E.periodes[c])));
}

/** Choisir… (S7) : roue « du mois année … au mois année » et choix tout faits. @param {Donnees} d @param {(c: ClePeriode) => void} choisir */
function choisirPeriode(d, choisir) {
  const maintenant = new Date();
  const premiere = d.seances.reduce((m, s) => Math.min(m, Number(lire(s, 'debut', 0)) || Infinity), Infinity);
  const an0 = Number.isFinite(premiere) ? new Date(premiere).getFullYear() : maintenant.getFullYear() - 1;
  const ans = Array.from({ length: maintenant.getFullYear() - an0 + 1 }, (_, i) => ({ v: an0 + i, t: String(an0 + i) }));
  const mois = Array.from({ length: 12 }, (_, i) => ({ v: i + 1, t: new Date(2000, i, 1).toLocaleDateString('fr-BE', { month: 'short' }) }));
  const de = etat.choix ? new Date(etat.choix.de) : new Date(maintenant.getFullYear(), maintenant.getMonth() - 2, 1);
  const a = etat.choix ? new Date(etat.choix.a - JOUR) : maintenant;
  const fixer = (/** @type {number} */ x, /** @type {number} */ y) => { etat.choix = { de: x, a: Math.max(y, x + JOUR) }; choisir('choix'); };
  const finAuj = new Date().setHours(0, 0, 0, 0) + JOUR;
  const saison = new Date(maintenant.getMonth() >= 8 ? maintenant.getFullYear() : maintenant.getFullYear() - 1, 8, 1).getTime();
  const bc = blocCourant();
  const ob = objectifDe(monCarnet(), d.passages);
  const depuisOb = ob ? Math.min(...Object.values(ob.o.champs).map(c => Number(/** @type {any} */ (c).t) || Infinity)) : 0;
  roue(E.periode, [
    { valeurs: mois, choix: de.getMonth() + 1 }, { valeurs: ans, choix: de.getFullYear() },
    { valeurs: mois, choix: a.getMonth() + 1 }, { valeurs: ans, choix: a.getFullYear() }
  ], ([m1, y1, m2, y2]) => { const p = periode('choix', { de: `${y1}-${m1}`, a: `${y2}-${m2}` }); fixer(p.de, p.a); }, {
    entetes: [E.du, '', E.au, ''],
    raccourcis: [
      { t: E.cetteSaison, f: () => fixer(saison, finAuj) },
      { t: String(maintenant.getFullYear()), f: () => fixer(new Date(maintenant.getFullYear(), 0, 1).getTime(), finAuj) },
      ...(bc ? [{ t: E.ceBloc, f: () => fixer(lundi(Number(lire(bc, 'debut', 0))), lundi(Number(lire(bc, 'debut', 0))) + Number(lire(bc, 'semaines', 0)) * 7 * JOUR) }] : []),
      ...(depuisOb && Number.isFinite(depuisOb) ? [{ t: E.depuisObjectif, f: () => fixer(new Date(depuisOb).setHours(0, 0, 0, 0), finAuj) }] : [])
    ]
  });
}

// ---------- l'onglet ----------

/**
 * Onglet Évolution.
 * @param {HTMLElement} racine @param {Nav} nav
 * @returns {HTMLElement[]}
 */
export function ongletEvolution(racine, nav) {
  const ici = nav.retour;
  const vu = carnetVu();
  if (vu) return pageComplete(racine, nav, { coach: true });
  if (estCoach() && grimpeurs().some(g => String(lire(g, 'carnetId', '')))) {
    const seg = h('div.segments', { role: 'group', 'aria-label': E.mesGrimpeurs },
      h('button', { 'aria-pressed': String(etat.coach === 'grimpeurs'), on: { click: () => { etat.coach = 'grimpeurs'; ici(); } } }, E.mesGrimpeurs),
      h('button', { 'aria-pressed': String(etat.coach === 'moi'), on: { click: () => { etat.coach = 'moi'; ici(); } } }, E.moi));
    if (etat.coach === 'grimpeurs') return [h('header.entete', h('div.titre-entete', h('h1.grand', E.titreCoach))), h('div.contenu', seg, ...tableauCoach(racine, nav))];
    return pageComplete(racine, nav, { segment: seg });
  }
  if (etat.complet) return pageComplete(racine, nav, { questions: true });
  return questions(racine, nav);
}

// ---------- le grimpeur seul : cinq questions (S3) ----------

/** @param {HTMLElement} racine @param {Nav} nav */
function questions(racine, nav) {
  const ici = nav.retour;
  const d = donneesDe(monCarnet());
  const p = periodeDe(d, etat.cleQuestions);
  const disc = pratiquees(d);
  const sem = nbSemaines(p);
  const allerDetail = (/** @type {() => void} */ f, /** @type {Discipline} */ dd = disc[0]) => () => { reglerDetails({ semaines: Math.round(sem), disc: dd }); f(); };
  /** Une question : titre, réponse, son dessin, « Voir le détail ». */
  const question = (/** @type {string} */ q, /** @type {string} */ reponse, /** @type {string} */ teinte, /** @type {() => void} */ ouvrir, /** @type {string} */ lien, /** @type {Array<Node|string|false|null|undefined>} */ ...corps) =>
    h('button.carte.evo-question', { style: `--q:${teinte}`, on: { click: ouvrir } }, h('span.petit.q', q), h('b.reponse', reponse), ...corps, h('span.voir', lien));

  // 1. progresse ?
  const n0 = niveau(disc[0], d.passages, coffre.trouver, p);
  const crans = n0.crans ?? 0;
  const q1 = n0.niveau
    ? question(E.q.progresse, crans > 0 && n0.depuis ? E.oui(n0.niveau, depuisCourt(n0.depuis)) : E.stable(n0.niveau), crans > 0 ? 'var(--ok)' : 'var(--ocre)', allerDetail(() => detailNiveau(racine, ici)), E.voirDetail,
      h('span.evo-rang', h('span.evo-spark', spark(courbeAffichable(n0.courbe), 'var(--bloc)')),
        h('span.petit', n0.suivant ? `${E.blocsDe(n0.blocs, n0.suivant)} ; ${E.encorePour(n0.requis - n0.blocs, n0.suivant)}` : E.auPlusHaut)))
    : question(E.q.progresse, E.pasEncore, 'var(--anneau)', allerDetail(() => detailNiveau(racine, ici)), E.voirDetail);

  // 2. assez ?
  const jours = joursDe(monCarnet()).jours.filter(x => x.length).length;
  const c = chiffres(d.seances, d.passages, coffre.trouver, p);
  const parSem = virgule(c.maintenant.seancesSem);
  const ecartJ = jours ? c.maintenant.seancesSem - jours : 0;
  const rep2 = !jours ? E.sansJours(parSem) : Math.abs(ecartJ) < 0.5 ? E.commePrevu(parSem) : ecartJ < 0 ? E.moinsQue(parSem, jours) : E.plusQue(parSem, jours);
  const barres = barresSemaines(d, p, { compte: true, cible: jours });
  const q2 = question(E.q.assez, rep2, !jours || Math.abs(ecartJ) < 0.5 ? 'var(--ok)' : ecartJ < 0 ? 'var(--ocre)' : 'var(--t-semaine)', allerDetail(() => detailSemaines(racine, nav)), E.voirDetail,
    barres, jours > 0 && h('span.petit', E.pointillesJours(jours)));

  // 3. objectif
  const ob = objectifDe(monCarnet(), d.passages);
  const q3 = ob
    ? question(E.q.objectif, E.criteresSur(String(lire(ob.o, 'titre', '')), ob.atteints, ob.total), 'var(--prog)', () => ecranObjectif(racine, ici), E.voirDetail,
      h('span.evo-rang', anneau(ob.total ? ob.atteints / ob.total : 0, `${ob.total ? Math.round(ob.atteints / ob.total * 100) : 0} %`),
        ob.i >= 0 && h('span.petit', E.jalonEnCours(String(lire(ob.etats[ob.i].jalon, 'titre', ''))))))
    : question(E.q.objectif, E.pasObjectif, 'var(--prog)', () => editeurObjectif(racine, ici), E.fixerObjectif);

  // 4. travailler
  const ff = forcesFaiblesses(disc[0], d.passages, coffre.trouver, p);
  const nomI = (/** @type {string} */ k) => INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (k)]?.nom ?? k;
  const q4 = ff
    ? question(E.q.travailler, `${ff.faible.incl === 'dalle' ? 'La' : 'Le'} ${nomI(ff.faible.incl).toLowerCase()}`, 'var(--bloc)', allerDetail(() => detailNiveau(racine, ici)), E.voirDetail,
      h('span.evo-deux', h('span.evo-boite.bon', h('span.petit', E.pointFort), h('b', nomI(ff.fort.incl)), h('b.taux', E.reussis(ff.fort.taux))),
        h('span.evo-boite.mauvais', h('span.petit', E.aTravailler), h('b', nomI(ff.faible.incl)), h('b.taux', E.reussis(ff.faible.taux)))))
    : question(E.q.travailler, E.pasAssez, 'var(--anneau)', allerDetail(() => detailNiveau(racine, ici)), E.voirDetail);

  // 5. corps
  const zones = douleursParZone(d.douleurs, p.de, p.a).filter(z => z.fois > 0);
  const q5 = question(E.q.corps, zones.length ? E.corpsAttention(nomZone(zones[0].zone, zones[0].cote).toLowerCase(), zones[0].fois) : E.corpsOui,
    zones.length ? 'var(--douleur)' : 'var(--ok)', allerDetail(() => detailCorps(racine, ici)), E.corpsMesures);

  return [enteteCarnet(racine, ici, T.progres.titre),
    h('div.contenu',
      selecteur(['4s', '3m', '1a'], etat.cleQuestions, k => { etat.cleQuestions = k; ici(); }, d),
      q1, q2, q3, q4, q5,
      h('button.carte-lien', { on: { click: () => { etat.complet = true; ici(); } } }, h('b', { style: 'flex:1' }, E.tousLesChiffres)))];
}
/** « 3 semaines », « 2 mois » depuis une date. @param {number} t */
function depuisCourt(t) {
  const j = Math.max(1, Math.round((Date.now() - t) / JOUR));
  return j < 14 ? `${j} jour${j > 1 ? 's' : ''}` : j < 70 ? `${Math.round(j / 7)} semaines` : `${Math.round(j / 30)} mois`;
}

// ---------- la page complète (S6, S5, S2) ----------

/**
 * @param {HTMLElement} racine @param {Nav} nav
 * @param {{coach?: boolean, segment?: HTMLElement, questions?: boolean}} o coach : le carnet d'un grimpeur (S2)
 */
function pageComplete(racine, nav, o) {
  const ici = nav.retour;
  const c = monCarnet();
  const d = donneesDe(c);
  const p = periodeDe(d, etat.cle);
  const tout = p.cle === 'tout';
  const disc = pratiquees(d);
  if (!disc.includes(etat.disc)) etat.disc = disc[0];
  const sem = nbSemaines(p);
  const details = (/** @type {() => void} */ f, /** @type {Discipline} */ dd = etat.disc) => () => { reglerDetails({ semaines: Math.round(sem), disc: dd }); f(); };

  /** @type {Array<Node|false|null|undefined>} */
  const corps = [];
  if (o.segment) corps.push(o.segment);
  if (o.questions) corps.push(h('button.btn-texte.retour-questions', { on: { click: () => { etat.complet = false; ici(); } } }, E.lesQuestions));
  corps.push(selecteur(['4s', '3m', '1a', 'tout', 'choix'], p.cle, k => { etat.cle = k; ici(); }, d));
  if (o.coach) corps.push(aSurveiller(c, d));

  // le niveau, bloc et voie (chacun sa couleur)
  corps.push(h('button.evo-heros', { on: { click: details(() => detailNiveau(racine, ici)) } },
    h('span.evo-sur', tout ? (o.coach ? E.sonNiveauDebut : E.monNiveauDebut) : o.coach ? E.sonNiveau : E.monNiveau),
    ...disc.map(dd => {
      const n = niveau(dd, d.passages, coffre.trouver, p);
      const coul = `var(--${dd})`;
      return h('span.evo-niv',
        h('span.ligne-niv', h('span.pilule', { class: dd }, nomAct(dd)), h('b.cote', n.niveau ?? '—'), n.niveau && h('span.crans', { class: (n.crans ?? 0) > 0 ? 'bon' : '' }, n.crans === null ? '' : E.crans(n.crans)),
          h('span.evo-spark', spark(courbeAffichable(n.courbe), coul, { aire: tout }))),
        h('span.ligne-niv.petit', h('span', { style: 'flex:1' }, n.depuis ? E.depuisLe(date(n.depuis, { day: 'numeric', month: 'short' })) : n.niveau ? '' : E.pasDeNiveau),
          n.suivant && h('span', E.vers(n.suivant, n.blocs, n.requis)), n.suivant && jauge(n.blocs / n.requis, 'var(--barre-txt)')));
    })));

  // l'objectif ; « Tout » : tous les objectifs, datés
  corps.push(tout ? objectifsDates(racine, ici, c, d) : carteObjectif(racine, ici, c, d, o.coach));

  // les chiffres ; « Tout » : une carte par année
  if (tout) corps.push(cartesAnnees(d, p, disc[0]));
  else {
    const k = chiffres(d.seances, d.passages, coffre.trouver, p, etat.disc);
    const m = k.maintenant, a = k.avant;
    const hausseCharge = a.chargeSem ? Math.round((m.chargeSem / a.chargeSem - 1) * 100) : 0;
    const ouvrir = details(() => detailSemaines(racine, nav));
    corps.push(h('div.evo-kpis',
      kpi(virgule(m.seancesSem), E.seancesSem, tendanceTxt(Math.sign(Math.round((m.seancesSem - a.seancesSem) * 10)), virgule(m.seancesSem - a.seancesSem).replace('-', '')), ouvrir),
      kpi(hm(m.tempsSem), E.parSemaine, tendanceTxt(Math.sign(Math.round((m.tempsSem - a.tempsSem) / 60000)), hm(Math.abs(m.tempsSem - a.tempsSem))), ouvrir),
      kpi(m.reussite === null ? '—' : `${m.reussite} %`, E.reussite(nomAct(etat.disc).toLowerCase()), m.reussite !== null && a.reussite !== null && tendanceTxt(Math.sign(m.reussite - a.reussite), `${Math.abs(m.reussite - a.reussite)} ${E.pts}`), details(() => detailNiveau(racine, ici))),
      kpi(m.chargeSem.toLocaleString('fr-BE'), E.charge, a.chargeSem > 0 && tendanceTxt(Math.sign(hausseCharge), `${Math.abs(hausseCharge)} %${hausseCharge > 30 ? ' : ' + E.attention : ''}`, hausseCharge > 30), ouvrir)));
  }

  // semaines et régularité
  const parMoisVue = sem > 20;
  corps.push(carteSemaines(d, p, parMoisVue, details(() => detailSemaines(racine, nav))));
  corps.push(carteRegularite(d, p, sem, details(() => detailSemaines(racine, nav))));

  // Bloc · Voie, pour ce qui dépend de la discipline
  if (disc.length > 1) corps.push(h('div.segments.seg-disc', { role: 'group', 'aria-label': T.seance.activite },
    ...disc.map(dd => h('button', { class: dd, 'aria-pressed': String(etat.disc === dd), on: { click: () => { etat.disc = dd; ici(); } } }, nomAct(dd)))));
  const dd = etat.disc;
  corps.push(cartePyramide(dd, d, p, details(() => detailNiveau(racine, ici))));
  corps.push(carteInclinaisons(dd, d, p, details(() => detailNiveau(racine, ici))));
  corps.push(carteCauses(dd, d, p, details(() => detailNiveau(racine, ici))));
  corps.push(carteCorps(d, p, details(() => detailCorps(racine, ici))));
  corps.push(carteHistorique(c, d, p, () => historiqueDuMois(racine, ici)));

  return [enteteCarnet(racine, ici, T.progres.titre), h('div.contenu.evolution', ...corps)];
}

/** Un chiffre clé. @param {string} grand @param {string} sous @param {Node|false|null} tend @param {() => void} ouvrir */
const kpi = (grand, sous, tend, ouvrir) => h('button.evo-kpi', { on: { click: ouvrir } }, h('b', grand), h('span.petit', sous), tend);

/** « À surveiller » pour le coach, dans le carnet d'un grimpeur (S2). @param {string} c @param {Donnees} d */
function aSurveiller(c, d) {
  const recu = recuDe(c);
  const sautees = d.prevues.filter(x => { const t = Number(lire(x, 'jour', 0)); return t > Date.now() - 14 * JOUR && statut(x, d.seances) === 'sautee'; }).length;
  const al = alertes({ seances: d.seances, douleurs: d.douleurs, sautees });
  /** @type {HTMLElement[]} */
  const lignes = al.map(a => h('li', { class: a.grave ? 'grave' : '' },
    a.genre === 'charge' ? [h('b', E.chargeMonte(a.valeur)), ` · ${E.chargeSous}`]
      : a.genre === 'douleur' ? [h('b', E.douleurRepetee(zoneLisible(a.zone ?? ''), a.valeur)), ` · ${E.douleurSous}`]
        : [h('b', E.sauteesN(a.valeur)), ` · ${E.sauteesSous}`]));
  if (recu !== null && recu > 14) lignes.push(h('li', h('b', E.rienRecu(recu))));
  if (!lignes.length) return null;
  return h('section.rappel.evo-surveiller', h('b', E.aSurveiller(lignes.length)), h('ul', ...lignes));
}
const zoneLisible = (/** @type {string} */ z) => { const [zone, cote] = z.split(':'); return nomZone(zone, cote ?? ''); };

/** Jours depuis le dernier envoi reçu d'un grimpeur relié (null : pas d'app). @param {string} c */
function recuDe(c) {
  const l = liens().find(x => lire(x, 'carnetAutre', '') === c && String(lire(x, 'role', '')) === 'grimpeur');
  if (!l) return null;
  const t = Number(lire(l, 'dernierRecu', 0));
  return t ? Math.floor((Date.now() - t) / JOUR) : 999;
}

/** L'objectif : anneau, jalon en cours, feux verts du bloc (ou critères du jalon). */
function carteObjectif(/** @type {HTMLElement} */ racine, /** @type {() => void} */ ici, /** @type {string} */ c, /** @type {Donnees} */ d, /** @type {boolean|undefined} */ coach) {
  const ob = objectifDe(c, d.passages);
  if (!ob) return coach ? null : h('button.carte-lien.pointilles', { on: { click: () => editeurObjectif(racine, ici) } }, h('b', { style: 'flex:1' }, E.fixerObjectif));
  const bc = blocCourant();
  /** @type {import('../noyau/plan.js').Critere[]} */
  const feux = bc ? lire(bc, 'feux', []) : [];
  const liste = (feux.length ? feux : ob.i >= 0 ? ob.etats[ob.i].criteres : []).map(k => ({ k, a: avancementCritere(k, d.passages, coffre.trouver) }));
  const ech = Number(lire(ob.o, 'echeance', 0));
  return carte(E.objectif, [String(lire(ob.o, 'titre', '')), ech ? date(ech, { month: 'short', year: 'numeric' }) : ''].filter(Boolean).join(' · '), () => ecranObjectif(racine, ici),
    h('span.evo-rang', anneau(ob.total ? ob.atteints / ob.total : 0, `${ob.atteints}/${ob.total}`),
      h('span.evo-liste',
        ob.i >= 0 && h('span.petit', E.jalonEnCours(String(lire(ob.etats[ob.i].jalon, 'titre', '')))),
        ...liste.slice(0, 4).map(x => h('span.evo-feu', { class: x.a.atteint ? 'vert' : '' }, h('span.point'),
          x.k.reussite && x.a.blocs >= x.a.requis && !x.a.atteint ? E.critereTaux(texteCritere(x.k), x.a.taux, x.k.reussite) : E.critere(texteCritere(x.k), Math.min(x.a.blocs, x.a.requis), x.a.requis))))));
}

/** « Tout » : les objectifs passés datés, celui en cours (S5). */
function objectifsDates(/** @type {HTMLElement} */ racine, /** @type {() => void} */ ici, /** @type {string} */ c, /** @type {Donnees} */ d) {
  const os = coffre.liste('objectif').filter(x => x.carnet === c).sort((a, b) => (Number(lire(a, 'atteintLe', 0)) || Infinity) - (Number(lire(b, 'atteintLe', 0)) || Infinity));
  if (!os.length) return null;
  const ob = objectifDe(c, d.passages);
  return carte(T.objectif.titre ?? E.objectif, String(os.length), () => ecranObjectif(racine, ici),
    ...os.map(x => {
      const at = Number(lire(x, 'atteintLe', 0));
      const enCours = ob && ob.o.id === x.id;
      return h('span.evo-ligne', h('span.rond-obj', { class: at ? 'plein' : '' }), h('span', { style: 'flex:1' }, String(lire(x, 'titre', ''))),
        h('span.petit', at ? E.atteintEn(date(at, { month: 'short', year: 'numeric' })) : enCours && ob ? E.enCours(ob.atteints, ob.total) : E.aVenir));
    }));
}

/** « Tout » : une carte par année (S5). @param {Donnees} d @param {Periode} p @param {Discipline} disc */
function cartesAnnees(d, p, disc) {
  const y0 = new Date(p.de).getFullYear(), y1 = new Date(Math.min(p.a, Date.now())).getFullYear();
  const ans = Array.from({ length: y1 - y0 + 1 }, (_, i) => y1 - i).slice(0, 4).reverse();
  return h('div.evo-kpis', ...ans.map(y => {
    const de = new Date(y, 0, 1).getTime(), a = new Date(y + 1, 0, 1).getTime();
    const b = bilanPeriode(d.seances, d.passages, coffre.trouver, de, a, null);
    const n = niveau(disc, d.passages, coffre.trouver, { cle: 'choix', de, a }, Math.min(a - 1, Date.now()));
    return h('div.evo-kpi.annee', h('span.petit', h('b', String(y))), h('b', E.annee(b.seances)), h('span.petit', E.anneeSous(hm(b.temps), b.ok)), n.niveau && h('span.petit', h('b', E.finAnnee(n.niveau))));
  }));
}

/**
 * Les séances par semaine (ou par mois), empilées par activité ; pointillés : moyenne (ou cible).
 * @param {Donnees} d @param {Periode} p @param {{compte?: boolean, cible?: number, parMois?: boolean}} o compte : hauteur = nombre de séances
 */
function barresSemaines(d, p, o = {}) {
  const fin = Math.min(p.a, Date.now() + JOUR);
  /** @type {Array<{de: number, a: number, lib: string}>} */
  const tranches = [];
  if (o.parMois) for (const m of parMois(d.seances, p)) tranches.push({ de: new Date(m.annee, m.mois, 1).getTime(), a: new Date(m.annee, m.mois + 1, 1).getTime(), lib: date(new Date(m.annee, m.mois, 1).getTime(), { month: 'narrow' }) });
  else for (let l = lundi(Math.max(p.de, fin - 26 * 7 * JOUR)); l < fin; l = lundi(l + 8 * JOUR)) tranches.push({ de: l, a: lundi(l + 8 * JOUR), lib: `S${numeroSemaine(l)}` });
  const ss = d.seances.filter(s => lire(s, 'fin', 0));
  const vals = tranches.map(t => {
    const dans = ss.filter(s => { const x = Number(lire(s, 'debut', 0)); return x >= t.de && x < t.a; });
    /** @type {Record<string, number>} */
    const par = {};
    for (const s of dans) { const a = String(lire(s, 'activite', 'bloc')); par[a] = (par[a] ?? 0) + (o.compte ? 1 : duree(s)); }
    return { ...t, par, total: Object.values(par).reduce((x, y) => x + y, 0) };
  });
  const moyenne = vals.length ? vals.reduce((x, v) => x + v.total, 0) / vals.length : 0;
  const ligne = o.cible ?? moyenne;
  const max = Math.max(1, ligne, ...vals.map(v => v.total));
  return h('div.evo-barres', { 'aria-hidden': 'true' },
    ligne > 0 && h('span.evo-moyenne', { style: `bottom:${ligne / max * 100}%` }),
    ...vals.map(v => h('span.evo-col', ...ACTIVITES.filter(a => v.par[a]).map(a => h('span', { style: `height:${v.par[a] / max * 100}%;background:${COULEUR_ACT[a]}` })))));
}
/** Numéro de semaine ISO. @param {number} t */
function numeroSemaine(t) {
  const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
  const j1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d.getTime() - j1.getTime()) / JOUR - 3 + (j1.getDay() + 6) % 7) / 7);
}

/** Semaines : barres empilées, moyenne, répartition. @param {Donnees} d @param {Periode} p @param {boolean} pm @param {() => void} ouvrir */
function carteSemaines(d, p, pm, ouvrir) {
  const ss = d.seances.filter(s => lire(s, 'fin', 0) && Number(lire(s, 'debut', 0)) >= p.de && Number(lire(s, 'debut', 0)) < p.a);
  /** @type {Record<string, number>} */
  const par = {};
  for (const s of ss) { const a = String(lire(s, 'activite', 'bloc')); par[a] = (par[a] ?? 0) + duree(s); }
  const total = Object.values(par).reduce((x, y) => x + y, 0);
  const n = pm ? parMois(d.seances, p).length : Math.max(1, Math.round(nbSemaines(p)));
  return carte(pm ? E.parMois : E.semaines, `${ss.length} · ${E.moyenne(virgule(ss.length / n))}`, ouvrir,
    barresSemaines(d, p, { parMois: pm }),
    total > 0 && h('span.evo-repartition', ...ACTIVITES.filter(a => par[a]).map(a => h('span', { style: `flex:${par[a]};background:${COULEUR_ACT[a]}` }))),
    total > 0 && h('span.evo-legende', ...ACTIVITES.filter(a => par[a]).map(a => h('span', h('span.carre', { style: `background:${COULEUR_ACT[a]}` }), `${nomAct(a)} ${Math.round(par[a] / total * 100)} %`))),
    total === 0 && h('span.petit', E.rien));
}

/** Régularité : un carré par jour (12 semaines au plus) ; au-delà, un carré par mois (S5). @param {Donnees} d @param {Periode} p @param {number} sem @param {() => void} ouvrir */
function carteRegularite(d, p, sem, ouvrir) {
  if (sem > 14) {
    const ms = parMois(d.seances, p);
    const max = Math.max(1, ...ms.map(m => m.n));
    const ans = [...new Set(ms.map(m => m.annee))].slice(-4);
    return carte(E.regularite, E.parMois, ouvrir,
      h('div.evo-mois', h('span'), ...'JFMAMJJASOND'.split('').map(l => h('span.petit', l)),
        ...ans.flatMap(y => [h('b.petit', String(y)), ...Array.from({ length: 12 }, (_, m) => {
          const x = ms.find(v => v.annee === y && v.mois === m);
          return h('span.case', { class: x ? '' : 'hors', style: x && x.n ? `background:color-mix(in srgb, var(--bloc) ${Math.round(25 + x.n / max * 75)}%, var(--carte))` : '' });
        })])),
      h('span.petit', E.plusFonce));
  }
  const n = Math.max(4, Math.min(12, Math.ceil(sem)));
  const r = regularite(d.seances, n, Math.min(p.a - 1, Date.now()));
  return carte(E.regularite, E.nSemaines(n), ouvrir,
    h('div.evo-regularite', { style: `grid-template-columns:repeat(${n},minmax(0,18px))` },
      ...Array.from({ length: 7 }, (_, j) => Array.from({ length: n }, (_, s) => { const x = r[s * 7 + j]; return h('span', { style: x.acts.length ? `background:${COULEUR_ACT[x.acts[0]] ?? 'var(--gris)'}` : '' }); })).flat()),
    h('span.petit', E.unCarre));
}

/** Pyramide : réussis / essayés par cote. @param {Discipline} dd @param {Donnees} d @param {Periode} p @param {() => void} ouvrir */
function cartePyramide(dd, d, p, ouvrir) {
  const l = parCote(dd, d.passages, coffre.trouver, p.de, p.a).filter(x => x.essayes > 0).slice(0, 6);
  const max = Math.max(1, ...l.map(x => x.essayes));
  return carte(E.pyramide, E.reussisEssayes(nomAct(dd).toLowerCase()), ouvrir,
    ...l.map(x => barre(x.eq, x.reussis, x.essayes, max, `var(--${dd})`, `${x.reussis}/${x.essayes}`)),
    !l.length && h('span.petit', E.rien));
}
/** @param {string} etiq @param {number} ok @param {number} tot @param {number} max @param {string} coul @param {Node|string} droite */
const barre = (etiq, ok, tot, max, coul, droite) => h('span.evo-barre',
  h('b.etiq', etiq), h('span.piste', h('span.fond', { style: `width:${Math.max(4, tot / max * 100)}%;background:color-mix(in srgb, ${coul} 28%, var(--carte))` }, h('span.plein', { style: `width:${tot ? ok / tot * 100 : 0}%;background:${coul}` }))), h('span.val', droite));

/** Inclinaisons : réussite, trait à 50 %, changement par rapport à la période d'avant. @param {Discipline} dd @param {Donnees} d @param {Periode} p @param {() => void} ouvrir */
function carteInclinaisons(dd, d, p, ouvrir) {
  const m = parInclinaison(dd, d.passages, coffre.trouver, p.de, p.a);
  const av = avant(p);
  const a = parInclinaison(dd, d.passages, coffre.trouver, av.de, av.a);
  const ks = Object.keys(INCLINAISONS).filter(k => m[k]?.total);
  return carte(E.inclinaisons, E.reussiteDe(nomAct(dd).toLowerCase()), ouvrir,
    ...ks.map(k => {
      const t = Math.round(m[k].ok / m[k].total * 100);
      const ta = a[k]?.total ? Math.round(a[k].ok / a[k].total * 100) : null;
      return h('span.evo-barre.incl',
        h('span.etiq', INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (k)].nom),
        h('span.piste.cinquante', h('span.fond', { style: 'width:100%;background:var(--creux)' }, h('span.plein', { style: `width:${t}%;background:${t >= 50 ? 'var(--ok)' : 'var(--bloc)'}` }))),
        h('span.val', h('b', `${t} %`), ta !== null && t !== ta && h('span.evo-tend', { class: t > ta ? 'bon' : 'mauvais' }, ` ${t > ta ? '↑+' : '↓'}${t - ta}`)));
    }),
    ks.length > 0 && h('span.petit', E.trait50),
    !ks.length && h('span.petit', E.rien));
}

/** Causes d'échec : les 3 premières. @param {Discipline} dd @param {Donnees} d @param {Periode} p @param {() => void} ouvrir */
function carteCauses(dd, d, p, ouvrir) {
  const r = causes(dd, d.passages, coffre.trouver, p.de, p.a);
  const l = Object.entries(r).filter(([k]) => k).sort((x, y) => y[1] - x[1]).slice(0, 3);
  const tot = l.reduce((x, [, n]) => x + n, 0);
  if (!tot) return null;
  return carte(E.causes, E.troisPremieres(nomAct(dd).toLowerCase()), ouvrir,
    ...l.map(([k, n]) => barre(lib(T.bilan.causes, k), n, n, tot, 'var(--anneau)', `${Math.round(n / tot * 100)} %`)));
}

/** Corps : douleurs par zone, mesures en petites courbes. @param {Donnees} d @param {Periode} p @param {() => void} ouvrir */
function carteCorps(d, p, ouvrir) {
  const zones = douleursParZone(d.douleurs, p.de, p.a).filter(z => z.fois > 0).slice(0, 3);
  const max = Math.max(1, ...zones.map(z => z.fois));
  const { visibles } = definitions(mesProfil());
  const ms = mesMesures();
  const avec = visibles.map(x => ({ x, s: serie(ms, x.cle) })).filter(v => v.s.length).slice(0, 3);
  if (!zones.length && !avec.length && carnetVu()) return null;
  return carte(E.corps, `${E.nDouleurs(zones.length)}${avec.length ? ' · ' + E.nMesures(avec.length) : ''}`, ouvrir,
    ...zones.map(z => barre(nomZone(z.zone, z.cote), z.fois, z.fois, max, 'var(--douleur)', E.fois(z.fois))),
    avec.length > 0 && h('span.evo-mesures', ...avec.map(({ x, s }) => {
      const t = tendance(s, x.sens);
      return h('span', h('span.petit', x.nom), h('b', `${s.at(-1)?.v}${x.unite ? ' ' + x.unite : ''}${t === 'mieux' ? ' ↑' : t === 'moins' ? ' ↓' : ''}`),
        s.length > 1 && h('span.evo-spark', spark(s.slice(-10).map(v => Number(v.v)), 'var(--sarcelle)', { h: 26 })));
    })));
}

/** Historique : records, ce que j'ai appris, exercices, les derniers mois. @param {string} c @param {Donnees} d @param {Periode} p @param {() => void} ouvrir */
function carteHistorique(c, d, p, ouvrir) {
  const recs = recordsPeriode(d.passages, coffre.trouver, p.de, p.a);
  const appris = d.seances.filter(s => String(lire(s, 'appris', '')).trim() && Number(lire(s, 'debut', 0)) >= p.de && Number(lire(s, 'debut', 0)) < p.a)
    .sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)))[0];
  const fiches = coffre.liste('exercice').filter(e => e.carnet === c).map(e => ({ nom: String(lire(e, 'fiche', '')), n: (/** @type {number[]} */ (lire(e, 'faits', []))).filter(t => t >= p.de && t < p.a).length })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 2);
  const ms = parMois(d.seances, p).slice(-4);
  const meilleur = [...parMois(d.seances, p)].sort((a, b) => b.n - a.n)[0];
  const maintenant = new Date();
  return carte(E.historique, E.recordsNotes, ouvrir,
    recs.length > 0 && h('span.evo-texte', h('b', recs.slice(0, 2).map(r => `${T.progres.record[r.genre](nomAct(r.discipline).toLowerCase())} : ${r.valeur}`).join(' · ')),
      meilleur && meilleur.n ? ` · ${E.meilleurMois(date(new Date(meilleur.annee, meilleur.mois, 1).getTime(), { month: 'long' }), meilleur.n)}` : ''),
    appris && h('span.evo-texte.petit', E.appris, `« ${String(lire(appris, 'appris', '')).slice(0, 90)} » (${date(Number(lire(appris, 'debut', 0)), { day: 'numeric', month: 'short' })})`),
    fiches.length > 0 && h('span.evo-texte.petit', E.exercices, fiches.map(f => `${f.nom} ${E.fois(f.n)}`).join(' · ')),
    ms.length > 0 && h('span.evo-mois-tuiles', ...ms.map(m => h('span', { class: m.annee === maintenant.getFullYear() && m.mois === maintenant.getMonth() ? 'en-cours' : '' },
      h('span.petit', date(new Date(m.annee, m.mois, 1).getTime(), { month: 'short' })), h('b', String(m.n))))));
}

// ---------- le coach : ses grimpeurs (S4) ----------

/** @param {HTMLElement} racine @param {Nav} nav */
function tableauCoach(racine, nav) {
  const gs = grimpeurs().filter(g => String(lire(g, 'carnetId', '')));
  if (!gs.length) return [h('div.vide', h('span', E.aucunGrimpeur))];
  const p4 = periode('4s');
  const lun = lundi(Date.now());
  const entrer = (/** @type {string} */ c) => entrerCarnet(c, 'evolution', () => { quitterCarnet(); nav.retour(); });
  /** @type {string[]} */
  const aVoir = [];
  let seancesSem = 0, seancesAvant = 0, progressent = 0, avecDouleur = 0;
  const lignes = gs.map(g => {
    const c = String(lire(g, 'carnetId', ''));
    const prenom = nomCourt(String(lire(g, 'prenom', '')), String(lire(g, 'nom', '')));
    const d = donneesDe(c);
    const recu = recuDe(c);
    const ancien = recu !== null && recu > 14;
    const disc = pratiquees(d)[0];
    const n = niveau(disc, d.passages, coffre.trouver, p4);
    const k = chiffres(d.seances, d.passages, coffre.trouver, p4);
    seancesSem += k.maintenant.seancesSem; seancesAvant += k.avant.seancesSem;
    if ((n.crans ?? 0) > 0) progressent++;
    // la semaine : un point par séance prévue (plein = faite), sinon par séance faite
    const prevuesSem = d.prevues.filter(x => lundi(Number(lire(x, 'jour', 0))) === lun);
    const faitesSem = d.seances.filter(s => lire(s, 'fin', 0) && Number(lire(s, 'debut', 0)) >= lun).length;
    const points = prevuesSem.length ? prevuesSem.map(x => statut(x, d.seances) === 'faite') : Array.from({ length: faitesSem }, () => true);
    // le corps
    const sautees = d.prevues.filter(x => { const t = Number(lire(x, 'jour', 0)); return t > Date.now() - 14 * JOUR && statut(x, d.seances) === 'sautee'; }).length;
    const al = alertes({ seances: d.seances, douleurs: d.douleurs, sautees });
    const douleur = al.find(a => a.genre === 'douleur');
    const recente = douleursParZone(d.douleurs, Date.now() - 10 * JOUR).filter(z => z.fois > 0 && !z.passee)[0];
    if (douleur || recente) avecDouleur++;
    if (douleur) aVoir.push(`${prenom} : ${zoneLisible(douleur.zone ?? '').toLowerCase()} ${douleur.valeur}/10`);
    else if (ancien) aVoir.push(`${prenom} : ${E.rienRecu(recu ?? 0)}`);
    else { const a = al.find(x => x.grave); if (a) aVoir.push(`${prenom} : ${a.genre === 'charge' ? E.chargeMonte(a.valeur).toLowerCase() : E.sauteesN(a.valeur)}`); }
    const corps = douleur ? h('span.etat-corps.douleur', String(douleur.valeur)) : recente ? h('span.etat-corps.douleur', String(recente.max)) : ancien ? h('span.etat-corps.attente', '!') : h('span.etat-corps.ok', '✓');
    const ob = objectifDe(c, d.passages);
    return h('button.ligne-grimpeur', { class: ancien ? 'ancien' : '', 'data-carnet': c, on: { click: () => entrer(c) } },
      h('span.nom-g', h('span.barre-g', { class: `p${Number(lire(g, 'couleur', 0)) % 8}` }), h('span', h('b', prenom), ancien && h('span.petit', E.recuIlYa(recu ?? 0)))),
      h('span.niv-g', h('b', n.niveau ?? '—'), n.niveau && h('span.evo-tend', { class: (n.crans ?? 0) > 0 ? 'bon' : (n.crans ?? 0) < 0 ? 'mauvais' : '' }, (n.crans ?? 0) > 0 ? '↑' : (n.crans ?? 0) < 0 ? '↓' : '=')),
      h('span.sem-g', ...points.slice(0, 7).map(f => h('span', { class: f ? 'fait' : '' })), !points.length && h('span.petit', '—')),
      h('span.corps-g', corps),
      h('span.obj-g', ob ? `${ob.atteints}/${ob.total}` : '—'));
  });
  const ecart = Math.round(seancesSem) - Math.round(seancesAvant);
  return [
    aVoir.length > 0 && h('div.rappel.evo-a-voir', h('b', E.aVoir(aVoir.length)), ` · ${aVoir.join(' · ')}`),
    h('div.entete-tableau', ...Object.values(E.col).map(t => h('span', t))),
    ...lignes,
    h('section.carte.evo-groupe',
      h('span.evo-tete', h('b', E.leGroupe), h('span.petit', E.quatreSemaines)),
      h('div.evo-kpis.trois',
        h('div.evo-kpi', h('b', virgule(seancesSem)), h('span.petit', E.seancesSem), tendanceTxt(Math.sign(ecart), String(Math.abs(ecart)))),
        h('div.evo-kpi', h('b', E.progressent(progressent, gs.length)), h('span.petit', E.progressentSous)),
        h('div.evo-kpi', h('b', String(avecDouleur)), h('span.petit', E.douleursSous))))
  ].filter(x => x instanceof Node);
}

