// Progrès (v0.3, Q18 à Q22) : 4 cartes de synthèse, chacune avec « Voir le
// détail » (niveau, semaines, corps, historique mois · année). Pas de mesures
// en v0.3 (Q20 = C). Les calculs sont dans noyau/progres.js.

import { h, afficher, picto, PICTOS, amenerEnHaut } from './dom.js';
import { enteteCarnet } from './coach.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { hm, lundi, JOUR, duree } from '../noyau/calculs.js';
import { INCLINAISONS } from '../noyau/echelles.js';
import { versSuivant, semaines, statsSemaines, douleursParZone, bilanPeriode, parCote, parInclinaison, causes, annee, ACTIVITES, recordsPeriode, anneeGlissante, inclinaisonTrimestres } from '../noyau/progres.js';
import { seancePassee } from './journal.js';
import { objectifActif, jalonsDe, ecranObjectif, editeurObjectif } from './objectif.js';
import { etatJalons, avancementCritere } from '../noyau/plan.js';
import { blocCourant } from './seances.js';
import { grandeTuile, drapeau, carteT, segPeriode, septJours } from './tuiles.js';
import { montrerMois, blocDeLaSemaine } from './seances.js';
import { ecranMesures, mesMesures, mesProfil } from './mesures.js';
import { infoCalcul } from './aide.js';
import { definitions, serie, tendance } from '../noyau/mesures.js';

/** @typedef {import('../noyau/echelles.js').Discipline} Discipline */
/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {{retour: () => void, journal: (lundi: number) => void, reglages?: () => void}} Nav */

const G = T.progres;
/** @type {{disc: Discipline, annee: number, moisChoisi: number, periode: number, semaineChoisie: number, parTemps: boolean, ouverts: Set<string>, defiler: string}} */
const etat = { defiler: '', disc: 'bloc', annee: new Date().getFullYear(), moisChoisi: 0, periode: 8, semaineChoisie: 0, parTemps: false, ouverts: new Set() };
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

const legende = () => h('div.legende', ...ACTIVITES.map(a => h('span', h('span.carre', { class: a }), T.seance.activites[a])));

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
    enteteCarnet(racine, ici, G.titre),
    h('div.contenu',
      carteObjectifEvolution(racine, ici),
      carteProchaineDure(),
      h('div.grille-tuiles',
        grandeTuile({ teinte: 'var(--t-niveau)', ico: ICO_NIV, titre: G.niveauCourt, nom: 'niveau',
          grand: premier?.n ? `${T.seance.activites[premier.d]} ${premier.n}` : G.aucun,
          sous: [premier?.depuis ? G.depuis(date(premier.depuis, { day: 'numeric', month: 'short' })) : '', ...niv.slice(1).filter(x => x.n).map(x => `${T.seance.activites[x.d]} ${x.n}`)].filter(Boolean).join(' · '),
          onclick: () => { if (premier) etat.disc = premier.d; detailNiveau(racine, ici); } }),
        grandeTuile({ teinte: 'var(--t-semaine)', plein: true, ico: ICO_SEM, titre: G.semaineCourt, nom: 'semaine', grand: G.nSeances(cette.nb),
          sous: `${hm(cette.total)}${st.moyenneNb !== null ? ' · ' + G.moyenneCourt(String(Math.round(st.moyenneNb * 10) / 10).replace('.', ',')) : ''}`, onclick: () => detailSemaines(racine, nav) }),
        grandeTuile({ teinte: zones.length ? 'var(--douleur)' : 'var(--t-corps)', ico: ICO_CORPS, titre: G.corpsCourt, nom: 'corps', grand: zones.length ? G.nDouleurs(zones.length) : G.rienASignaler,
          sous: zones.length ? `${zones.slice(0, 2).map(z => nomZone(z.zone, z.cote).toLowerCase()).join(', ')}, ${G.cetteSemaineCourt}` : '', onclick: () => detailCorps(racine, ici) }),
        grandeTuile({ teinte: 'var(--t-histo)', ico: ICO_HISTO, titre: G.historique, nom: 'historique', grand: G.nSeances(m.seances),
          sous: `${G.en(date(debutMois.getTime(), { month: 'long' }))} · ${G.parRapport(ecart(m.seances, mp.seances), date(avant.getTime(), { month: 'long' }))}`, onclick: () => { etat.annee = new Date().getFullYear(); etat.moisChoisi = debutMois.getTime(); historique(racine, ici); } })))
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
    manquants.length > 0 && h('span.pour-avancer', h('b', G.pourAvancer), manquants.map(x => G.encore(x.a.requis - x.a.blocs, String(x.c.cote), String(x.c.discipline ?? 'bloc'))).join(' · ')));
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

/** @param {string} lib @param {string} val @param {string} [aide] */
const ligne = (lib, val, aide) => h('div.ligne', h('span.lib', lib, aide && h('span.petit', aide)), h('span.val', val));

/** Barres horizontales : plein = réussis, clair = essayés. @param {string} lib @param {number} ok @param {number} tot @param {number} max @param {string} coul @param {string} [droite] */
const barreH = (lib, ok, tot, max, coul, droite) => h('div.barre-h',
  h('b.lib-h', lib),
  h('span.piste', h('span.fond-h', { style: `width:${Math.max(4, tot / Math.max(1, max) * 100)}%;background:${coul}` }, h('span.plein-h', { style: `width:${tot ? ok / tot * 100 : 0}%;background:${coul}` }))),
  h('span.val-h', droite ?? `${ok}/${tot}`));

/** Petite courbe en SVG (texte en DOM, pas d'injection). @param {Array<number|null>} vals @param {string} coul @param {string[]} etiquettes @param {Array<number>} [fond] */
export function courbe(vals, coul, etiquettes, fond) {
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

/**
 * Carte repliable d'Évolution (remarques du 14/12) : titre et résumé d'une ligne ; dépliée, son contenu.
 * @param {string} cle @param {string} t @param {string} ico @param {string} titre @param {string} resume
 * @param {() => Array<HTMLElement|SVGElement|false|null|undefined|string>} corps @param {() => void} ici
 */
function cartePliable(cle, t, ico, titre, resume, corps, ici) {
  const ouvert = etat.ouverts.has(cle);
  const basculer = () => { if (ouvert) etat.ouverts.delete(cle); else etat.ouverts.add(cle); etat.defiler = ouvert ? '' : cle; ici(); };
  return h('section.carte-t.pliable', { style: `--t:${t}`, 'data-cle': cle },
    h('button.tete-t', { 'aria-expanded': String(ouvert), on: { click: basculer } }, h('span.rond', picto(ico, { taille: 17 })), h('b', titre), h('span.droite', ouvert ? '▾' : '▸')),
    !ouvert && resume && h('span.petit.resume-pli', resume),
    ouvert && h('div.corps-t', ...corps()));
}

/**
 * Détail du niveau (remarques du 14/12) : période en haut ; deux tuiles Niveau bloc · Niveau voie ;
 * Inclinaison et Causes d'échec repliées avec un résumé (bloc et voie ensemble) ;
 * puis Bloc · Voie pour la Pyramide et le Niveau par mois, repliés.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function detailNiveau(racine, retour) {
  const d = etat.disc;
  const { passages, profil } = donnees();
  /** @type {Record<string, string>} */
  const depart = profil ? lire(profil, 'niveauDepart', {}) : {};
  const de = Date.now() - etat.periode * 7 * JOUR, a = Infinity;
  const ici = () => detailNiveau(racine, retour);
  const o = objectifActif();
  const jalon = o ? etatJalons(jalonsDe(o), passages, coffre.trouver).find(x => x.enCours) : undefined;
  const bc = blocCourant();
  /** @type {import('../noyau/plan.js').Critere[]} */
  const feux = bc ? lire(bc, 'feux', []) : [];
  const seuil = feux.find(f => f.reussite)?.reussite ?? 50;
  const DISCS = /** @type {const} */ (['bloc', 'voie']);

  const tuileNiveau = (/** @type {'bloc'|'voie'} */ x) => {
    const v = versSuivant(x, passages, coffre.trouver);
    const chiffre = v.niveau ?? depart[x] ?? '';
    return h('section.tuile-niveau', { class: x },
      h('span.petit', G.niveauDe(T.seance.activites[x])),
      h('b.grand-chiffre', chiffre || '—'),
      h('span.petit', v.niveau && v.depuis ? G.depuis(date(v.depuis, { day: 'numeric', month: 'short' })) : (chiffre ? G.depart : G.aucun)),
      v.suivant && h('span.vers', G.versCourt(v.suivant, v.blocs, v.requis)),
      v.suivant && h('span.jauge', h('span', { class: x, style: `width:${Math.round(v.blocs / Math.max(1, v.requis) * 100)}%` })));
  };

  // inclinaison : bloc et voie ensemble
  const incl = DISCS.map(x => ({ x, i: parInclinaison(x, passages, coffre.trouver, de, a) }));
  /** @type {Record<string, {ok: number, total: number}>} */
  const inclTout = {};
  for (const { i } of incl) for (const [k, v] of Object.entries(i)) { inclTout[k] ??= { ok: 0, total: 0 }; inclTout[k].ok += v.ok; inclTout[k].total += v.total; }
  const tauxIncl = Object.entries(INCLINAISONS).filter(([k]) => inclTout[k]?.total).map(([k, i]) => ({ nom: i.nom, pc: Math.round(inclTout[k].ok / inclTout[k].total * 100) })).sort((x, y) => y.pc - x.pc);
  const resumeIncl = tauxIncl.length ? G.resumeIncl(tauxIncl[0] ? `${tauxIncl[0].nom.toLowerCase()} ${tauxIncl[0].pc} %` : '', tauxIncl.length > 1 ? `${tauxIncl[tauxIncl.length - 1].nom.toLowerCase()} ${tauxIncl[tauxIncl.length - 1].pc} %` : '') : G.rienPeriode;
  // causes d'échec : bloc et voie ensemble
  /** @type {Record<string, number>} */
  const csTout = {};
  for (const x of DISCS) for (const [k, n] of Object.entries(causes(x, passages, coffre.trouver, de, a))) if (k) csTout[k] = (csTout[k] ?? 0) + n;
  const cs = Object.entries(csTout).sort((x, y) => y[1] - x[1]).slice(0, 3);
  const resumeCauses = cs.length ? cs.map(([k, n]) => `${lib(T.bilan.causes, k).toLowerCase()} ${n}`).join(' · ') : G.rienPeriode;

  const cotes = parCote(d, passages, coffre.trouver, de, a);
  const maxC = Math.max(1, ...cotes.map(c => c.essayes));
  const an = annee(new Date().getFullYear(), d, donnees().seances, passages, coffre.trouver);
  const sommet = [...cotes].reverse().find(c => c.reussis);

  afficher(racine, ecran(G.niveau, retour,
    segPeriode(etat.periode, n => { etat.periode = n; ici(); }),
    o && h('span.petit', G.rappelObjectif(String(lire(o, 'titre', '')), jalon ? String(lire(jalon.jalon, 'titre', '')) : '')),
    h('div.grille-tuiles', tuileNiveau('bloc'), tuileNiveau('voie')),
    cartePliable('incl', 'var(--t-niveau)', 'M5 20L19 4M5 20h6', G.parInclCourt, resumeIncl, () => tauxIncl.length
      ? [...Object.entries(INCLINAISONS).filter(([k]) => inclTout[k]?.total).map(([k, i]) => { const pc = Math.round(inclTout[k].ok / inclTout[k].total * 100); return barreH(i.nom, pc, 100, 100, pc >= seuil ? 'var(--ok)' : 'var(--ocre)', `${pc} %`); }), h('span.petit', G.vertQuand(seuil))]
      : [h('span.petit', G.rienPeriode)], ici),
    cartePliable('causes', 'var(--t-corps)', ICO_CORPS, G.causesCourt, resumeCauses, () => cs.length
      ? cs.map(([k, n]) => barreH(lib(T.bilan.causes, k), n, n, cs[0][1], 'var(--t-corps)', String(n)))
      : [h('span.petit', G.rienPeriode)], ici),
    segDisc(ici),
    cartePliable('pyramide', 'var(--t-histo)', ICO_NIV, G.pyramide, cotes.length ? `${cotes.reduce((n, c) => n + c.reussis, 0)}/${cotes.reduce((n, c) => n + c.essayes, 0)} ${G.reussisEssayes}${sommet ? ' · ' + sommet.eq : ''}` : G.rienPeriode,
      () => cotes.length ? [...cotes].reverse().map(c => barreH(c.eq, c.reussis, c.essayes, maxC, `var(--${d})`)) : [h('span.petit', G.rienPeriode)], ici),
    cartePliable('parmois', 'var(--t-histo)', ICO_NIV, G.niveauParMois, an.filter(m => m.niveau).map(m => `${'JFMAMJJASOND'[m.mois]} ${m.niveau}`).slice(-4).join(' · ') || G.rien, () => {
      const echelle = [...new Set(an.map(m => m.niveau).filter(Boolean))];
      if (!echelle.length) return [h('span.petit', G.rien)];
      const rang = (/** @type {string|null} */ n) => n ? echelle.indexOf(n) + 1 : null;
      return [courbe(an.map(m => m.avenir ? null : rang(m.niveau)), `var(--${d})`, an.map(m => 'JFMAMJJASOND'[m.mois])),
        h('span.petit', an.filter(m => m.niveau).map(m => `${'JFMAMJJASOND'[m.mois]} ${m.niveau}`).join(' · '))];
    }, ici),
    // Q160 : réussite par inclinaison, trimestre par trimestre
    cartePliable('trimestres', 'var(--t-histo)', ICO_NIV, G.parTrimestre, G.quatreTrimestres, () => {
      const tr = inclinaisonTrimestres(d, passages, coffre.trouver);
      const incls = Object.keys(INCLINAISONS).filter(i => tr.some(t => t.par[i]?.total));
      if (!incls.length) return [h('span.petit', G.rienPeriode)];
      return [h('div.table-trim', h('span'), ...tr.map(t => h('b.petit', date(t.debut, { month: 'short' }))),
        ...incls.flatMap(i => [h('span', INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (i)].nom), ...tr.map(t => { const x = t.par[i]; return h('span.cellule-trim', x?.total ? `${Math.round(x.ok / x.total * 100)} %` : '—'); })])),
        h('span.petit', G.trimAide)];
    }, ici),
    h('span.petit', G.regle(versSuivant(d, passages, coffre.trouver).requis, d)), infoCalcul('niveau')));
  if (etat.defiler) { const el = racine.querySelector(`[data-cle="${etat.defiler}"]`); etat.defiler = ''; if (el instanceof HTMLElement) amenerEnHaut(el); }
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
    carteT('var(--rubrique)', ICO_NIV, G.charge, G.chargeDroite,
      courbe(charge, 'var(--ocre-f)', ss.map((s, i) => ss.length > 12 ? '' : i === ss.length - 1 ? 'cette' : date(s.lundi, { day: 'numeric', month: 'numeric' }))),
      h('span.petit', [moyAvant(charge.length - 1) !== null ? G.chargeMoyenne(charge[charge.length - 1], Math.round(/** @type {number} */ (moyAvant(charge.length - 1)))) : '', sansEffort ? G.sansEffort(sansEffort) : ''].filter(Boolean).join(' · ')), infoCalcul('charge'))));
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
      ...(zones.length ? zones.map(z => h('div.barre-h.fine', h('b.lib-h', nomZone(z.zone, z.cote)), h('span.piste', h('span.fond-h', { style: `width:${Math.max(4, z.fois / maxF * 100)}%;background:var(--t-corps)` }, h('span.plein-h', { style: 'width:100%;background:var(--t-corps)' }))), h('span.val-h', `${z.fois} · max ${z.max}`))) : [h('span.petit', G.aucuneDouleur)])),
    z0 && carteT('var(--t-corps)', ICO_NIV, G.auFil, nomZone(z0.zone, z0.cote).toLowerCase(),
      courbe(parSem, 'var(--t-corps)', ss.map((s, i) => ss.length > 12 ? '' : date(s.lundi, { day: 'numeric', month: 'numeric' })), charge.map(c => c / maxCharge * 10)),
      h('span.petit', G.fondCharge)),
    // Q160 : douleurs mois par mois, sur 12 mois
    carteT('var(--t-corps)', ICO_CORPS, G.douleursParMois, G.douzeMois, douleursMois(douleurs).some(x => x.v) ? barresMois(douleursMois(douleurs), 'var(--douleur)') : h('span.petit', G.aucuneDouze)),
    // N1 : les mesures (Q151, Q152)
    carteMesures(racine, ici),
    h('div.rappel', { style: 'flex-direction:row;align-items:center;gap:8px;padding:10px 14px;font-size:13px' }, picto(PICTOS.cadenas, { taille: 16, trait: 2.4 }), G.santeLongue)));
}

/**
 * Q160 : la prochaine séance dure (7 jours) : une séance prévue en semaine de construction ou de
 * réalisation, ou de bloc ; un conseil de récupération, jamais bloquant.
 */
function carteProchaineDure() {
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  const dans7 = auj.getTime() + 8 * JOUR;
  const p = coffre.liste('prevue').filter(x => x.carnet === monCarnet() && Number(lire(x, 'jour', 0)) >= auj.getTime() && Number(lire(x, 'jour', 0)) < dans7)
    .filter(x => { const s = blocDeLaSemaine(lundi(Number(lire(x, 'jour', 0)))); return ['construction', 'realisation'].includes(s?.phase ?? '') && ['bloc', 'voie'].includes(String(lire(x, 'activite', ''))); })
    .sort((a, b) => Number(lire(a, 'jour', 0)) - Number(lire(b, 'jour', 0)))[0];
  if (!p) return null;
  const quand = majuscule(date(Number(lire(p, 'jour', 0)), { weekday: 'long', day: 'numeric' }));
  return h('div.rappel', { style: 'padding:10px 14px;gap:4px' }, h('b', `${G.prochaineDure} · ${String(lire(p, 'titre', '')) || T.seance.activites[/** @type {'bloc'} */ (String(lire(p, 'activite', 'bloc')))]}`), h('span', { style: 'font-size:13px' }, G.prochaineDureAide(quand)));
}

/**
 * Q155 : ce qu'un mois a apporté — records (calculés), « Ce que j'ai appris » des bilans, fiches faites.
 * @param {number} d0 @param {number} d1 @param {Element[]} ss @param {Element[]} passages @param {(id: string) => void} ouvrir
 */
function detailMois(d0, d1, ss, passages, ouvrir) {
  const recs = recordsPeriode(passages, coffre.trouver, d0, d1);
  const appris = [...ss].filter(s => String(lire(s, 'appris', '')).trim()).sort((a, b) => Number(lire(a, 'debut', 0)) - Number(lire(b, 'debut', 0)));
  const fiches = coffre.liste('exercice').filter(e => e.carnet === monCarnet()).map(e => ({ nom: String(lire(e, 'fiche', '')), n: (/** @type {number[]} */ (lire(e, 'faits', []))).filter(t => t >= d0 && t < d1).length })).filter(x => x.n > 0).sort((a, b) => b.n - a.n);
  return [
    recs.length > 0 && carteT('var(--prog)', ICO_NIV, G.records, '', ...recs.map(r => h('div.ligne', h('span.lib', G.record[r.genre](T.seance.activites[r.discipline].toLowerCase())), h('span.val', h('b', r.valeur))))),
    appris.length > 0 && carteT('var(--t-histo)', ICO_HISTO, G.appris, G.apprisAide, ...appris.map(s => h('button.ligne', { style: 'align-items:flex-start;padding:8px 0', on: { click: () => ouvrir(s.id) } },
      h('span.lib', { style: 'white-space:normal' }, h('span.petit', majuscule(date(Number(lire(s, 'debut', 0)), { weekday: 'short', day: 'numeric' }))), String(lire(s, 'appris', ''))), h('span.val', '›')))),
    fiches.length > 0 && carteT('var(--t-histo)', ICO_HISTO, G.exercicesMois, '', ...fiches.map(f => ligne(f.nom, G.nFois(f.n))))
  ];
}

/** Les 12 derniers mois (le plus ancien d'abord). @returns {{debut: number, fin: number, lib: string}[]} */
function douzeMois() {
  const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0);
  return Array.from({ length: 12 }, (_, i) => {
    const a = new Date(d.getFullYear(), d.getMonth() - 11 + i, 1), b = new Date(d.getFullYear(), d.getMonth() - 10 + i, 1);
    return { debut: a.getTime(), fin: b.getTime(), lib: a.toLocaleDateString('fr-BE', { month: 'narrow' }) };
  });
}
/** Douleurs notées par mois (sans les réponses « encore mal ? »). @param {Element[]} douleurs */
function douleursMois(douleurs) {
  return douzeMois().map(m => ({ lib: m.lib, v: douleurs.filter(x => { const t = Number(lire(x, 'heure', 0)); return t >= m.debut && t < m.fin && !lire(x, 'suiviDe', ''); }).length }));
}
/** Petites barres verticales, une par mois. @param {{lib: string, v: number}[]} vs @param {string} coul */
function barresMois(vs, coul) {
  const max = Math.max(1, ...vs.map(x => x.v));
  return h('div.barres-mois', ...vs.map(x => h('div.col-mois', { 'aria-label': `${x.lib} : ${x.v}` },
    h('span.val-mois', x.v ? String(x.v) : ''), h('span.barre-mois', { style: `height:${Math.max(2, x.v / max * 70)}px;background:${x.v ? coul : 'var(--creux)'}` }), h('span.lib-mois', x.lib))));
}

/** Carte « Mesures » de Corps : une courbe par mesure, la dernière valeur et la tendance. @param {HTMLElement} racine @param {() => void} ici */
function carteMesures(racine, ici) {
  const ms = mesMesures();
  const { visibles } = definitions(mesProfil());
  const avec = visibles.map(d => ({ d, s: serie(ms, d.cle) })).filter(x => x.s.length);
  const recentes = [...ms].sort((a, b) => Number(lire(b, 'date', 0)) - Number(lire(a, 'date', 0))).slice(0, 3);
  return carteT('var(--t-corps)', ICO_NIV, T.mesures.carte, avec.length ? T.mesures.derniereFois(date(Math.max(...ms.map(m => Number(lire(m, 'date', 0)))), { day: 'numeric', month: 'short' })) : T.mesures.aucune,
    ...avec.map(({ d, s }) => {
      const t = tendance(s, d.sens);
      return h('div.mesure-ligne',
        h('div', { style: 'display:flex;align-items:baseline;gap:8px' }, h('b', { style: 'flex:1' }, d.nom), h('b', `${s.at(-1)?.v}${d.unite ? ' ' + d.unite : ''}`), t && h('span.petit', T.mesures.tendances[t])),
        s.length > 1 ? courbe(s.slice(-12).map(x => x.v), 'var(--prog)', s.slice(-12).map((x, i, a) => a.length > 6 && i % 2 ? '' : date(x.t, { day: 'numeric', month: 'numeric' }))) : null);
    }),
    ...recentes.map(m => h('button.ligne', { on: { click: () => ecranMesures(racine, ici, m.id) } }, h('span.lib', date(Number(lire(m, 'date', 0)), { weekday: 'short', day: 'numeric', month: 'short' })), h('span.val', '›'))),
    h('button.btn.tonal', { on: { click: () => ecranMesures(racine, ici) } }, T.mesures.plus));
}

/**
 * Historique sur une seule page (remarques du 14/12) : année ‹ ›, calendrier de l'année aux lignes
 * de mois touchables (mois en cours sur fond ocre, mois choisi encadré), barres Par mois
 * (Séances · Temps, légende dans la carte). Un mois choisi : comparaison au mois d'avant,
 * « Voir ce mois dans le calendrier › » et ses séances (la plus récente d'abord) ; un jour → sa séance.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function historique(racine, retour) {
  const ici = () => historique(racine, retour);
  const { seances, passages } = donnees();
  const d = etat.disc;
  const maintenant = new Date();
  const anneeEnCours = maintenant.getFullYear();
  const moisEnCours = new Date(anneeEnCours, maintenant.getMonth(), 1).getTime();
  const fleches = h('div', { style: 'display:flex;align-items:center;justify-content:space-between' },
    h('button.btn.petit-btn.fleche-nav', { 'aria-label': G.anneePrecedente, on: { click: () => { etat.annee--; etat.moisChoisi = 0; ici(); } } }, '‹'),
    h('b', { style: 'font:800 22px/1.1 var(--chiffres)' }, String(etat.annee)),
    h('button.btn.petit-btn.fleche-nav', { 'aria-label': G.anneeSuivante, disabled: etat.annee >= anneeEnCours, on: { click: () => { etat.annee++; etat.moisChoisi = 0; ici(); } } }, '›'));

  const an = annee(etat.annee, d, seances, passages, coffre.trouver);
  const fins = seances.filter(s => lire(s, 'fin', 0));
  const moisL = Array.from({ length: 12 }, (_, m) => {
    const d0 = new Date(etat.annee, m, 1).getTime(), d1 = new Date(etat.annee, m + 1, 1).getTime();
    const nb = new Date(etat.annee, m + 1, 0).getDate();
    const ss = fins.filter(s => { const t = Number(lire(s, 'debut', 0)); return t >= d0 && t < d1; });
    const temps = ss.reduce((n, s) => n + duree(s), 0);
    return { m, d0, d1, nb, ss, temps, par: Object.fromEntries(ACTIVITES.map(a => [a, ss.filter(s => lire(s, 'activite') === a).length])) };
  }).filter(x => x.d0 <= moisEnCours || etat.annee < anneeEnCours);
  const maxS = Math.max(1, ...moisL.map(x => etat.parTemps ? x.temps : x.ss.length));
  const choisi = moisL.find(x => x.d0 === etat.moisChoisi);
  const choisir = (/** @type {number} */ d0) => { etat.moisChoisi = etat.moisChoisi === d0 ? 0 : d0; ici(); };
  const ouvrir = (/** @type {string} */ id) => seancePassee(racine, id, ici);

  /** @type {Array<HTMLElement|false>} */
  let detail = [];
  if (choisi) {
    const avant = new Date(etat.annee, choisi.m - 1, 1);
    const enCours = choisi.d0 === moisEnCours;
    const b = bilanPeriode(seances, passages, coffre.trouver, choisi.d0, choisi.d1, null);
    const p = bilanPeriode(seances, passages, coffre.trouver, avant.getTime(), enCours ? memePeriode(avant, maintenant.getDate()) : choisi.d0, null);
    const nomMois = date(choisi.d0, { month: 'long' });
    detail = [
      carteT('var(--t-histo)', ICO_HISTO, `${majuscule(nomMois)} · ${G.compareA(date(avant.getTime(), { month: 'long' })).toLowerCase()}`, enCours ? G.memePeriode : '',
        ligne(G.temps, `${hm(b.temps)} · ${ecart(b.temps, p.temps, hm)}`),
        ligne(G.passages, `${b.passages} · ${ecart(b.passages, p.passages)}`),
        ligne(G.reussisCourt, `${b.ok} · ${ecart(b.ok, p.ok)}`),
        ligne(G.coteMax, b.meilleur ? b.meilleur.eq : G.aucunReussi)),
      // Q155 : records du mois, ce que j'ai appris, exercices faits
      ...detailMois(choisi.d0, choisi.d1, choisi.ss, passages, ouvrir),
      h('button.carte-lien', { on: { click: () => { const l = lundi(choisi.d0 + 3 * JOUR); montrerMois(Math.round((choisi.d0 - moisEnCours) / (30.44 * JOUR))); nav0.programmeMois?.(l); } } }, h('b', { style: 'flex:1' }, G.voirMoisCalendrier), h('span.fleche', '›')),
      h('span.etiquette', G.seancesDuMois(nomMois)),
      choisi.ss.length ? h('div.lignes', ...[...choisi.ss].sort((x, y) => Number(lire(y, 'debut', 0)) - Number(lire(x, 'debut', 0))).map(s => {
        const act = String(lire(s, 'activite', 'bloc'));
        const salle = coffre.trouver(String(lire(s, 'salle', '')));
        return h('button.ligne', { on: { click: () => ouvrir(s.id) } },
          h('span.rond-initiale.fait', { class: act, 'aria-hidden': 'true' }, T.prog.lettres[/** @type {'bloc'} */ (act)] ?? ''),
          h('span.lib', majuscule(date(Number(lire(s, 'debut', 0)), { weekday: 'short', day: 'numeric' })), h('span.petit', [T.seance.activites[/** @type {'bloc'} */ (act)], salle ? String(lire(salle, 'nom', '')) : ''].filter(Boolean).join(' · '))),
          h('span.val', `${hm(duree(s))} ›`));
      })) : h('span.petit', G.aucuneSeanceMois)];
  }

  const ag = anneeGlissante(seances, passages, coffre.trouver);
  afficher(racine, ecran(G.historique, retour,
    // Q160 : les 12 derniers mois comparés aux 12 d'avant
    carteT('var(--t-histo)', ICO_HISTO, G.anneeGlissante, G.comparesA,
      ligne(G.seances, `${ag.recente.seances} · ${ecart(ag.recente.seances, ag.avant.seances)}`),
      ligne(G.temps, `${hm(ag.recente.temps)} · ${ecart(ag.recente.temps, ag.avant.temps, hm)}`),
      ligne(G.passages, `${ag.recente.passages} · ${ecart(ag.recente.passages, ag.avant.passages)}`),
      ligne(G.reussisCourt, `${ag.recente.ok} · ${ecart(ag.recente.ok, ag.avant.ok)}`)),
    fleches,
    carteT('var(--t-histo)', ICO_HISTO, G.calendrierAnnee, G.nJours(new Set(moisL.flatMap(x => x.ss).map(s => new Date(Number(lire(s, 'debut', 0))).toDateString())).size),
      // E1 (0.6.5) : toute la ligne du mois est la cible ; les séances du mois s'ouvrent dans la liste en dessous.
      h('div.cal-annee.touchable', ...moisL.map(x => h('button.mois-annee', { class: [x.d0 === moisEnCours ? 'en-cours' : '', x.d0 === etat.moisChoisi ? 'choisi' : ''].join(' '),
        'aria-pressed': String(x.d0 === etat.moisChoisi), 'aria-label': `${majuscule(date(x.d0, { month: 'long', year: 'numeric' }))} : ${G.nSeances(x.ss.length)}`, on: { click: () => choisir(x.d0) } },
        h('span.nom-mois', majuscule(date(x.d0, { month: 'short' }))),
        h('span.cases', { 'aria-hidden': 'true' }, ...Array.from({ length: 31 }, (_, j) => {
          const s = j < x.nb ? x.ss.find(y => new Date(Number(lire(y, 'debut', 0))).getDate() === j + 1) : undefined;
          return h('span', { class: s ? String(lire(s, 'activite', '')) : (j >= x.nb ? 'hors' : '') });
        })),
        h('span.fleche-mois', { 'aria-hidden': 'true' }, '›')))),
      h('span.petit', G.toucheMois)),
    ...detail,
    carteT('var(--t-histo)', ICO_NIV, G.parMoisCourt, '',
      h('div.segments', h('button', { 'aria-pressed': String(!etat.parTemps), on: { click: () => { etat.parTemps = false; ici(); } } }, G.seances), h('button', { 'aria-pressed': String(etat.parTemps), on: { click: () => { etat.parTemps = true; ici(); } } }, G.temps)),
      h('div.barres-annee', ...moisL.map(x => h('button.col-annee', { class: x.d0 === etat.moisChoisi ? 'choisie' : '', 'aria-label': majuscule(date(x.d0, { month: 'long' })), on: { click: () => choisir(x.d0) } },
        h('span.pile', { style: 'height:90px' }, ...ACTIVITES.filter(a => x.par[a]).map(a => h('span', { class: a, style: `height:${Math.max(3, (etat.parTemps ? x.ss.filter(s => lire(s, 'activite') === a).reduce((n, s) => n + duree(s), 0) : x.par[a]) / maxS * 86)}px` }))),
        h('span.etiquette-sem', 'JFMAMJJASOND'[x.m]),
        h('span.niv-mois', an[x.m].niveau ?? '')))),
      legende(),
      h('span.petit', G.niveauSous(T.seance.activites[d])))));
}
