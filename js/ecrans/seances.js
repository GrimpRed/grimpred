// Programme (D12 modifiée et détaillée, Q42, Q50 à Q66, Q125) : une ligne du temps
// qui s'ouvre sur la semaine en cours. En tête : filtre Semaines · Mois, carte
// « Aujourd'hui » (toujours repliée en arrivant), carte du bloc en cours.
// Passé au-dessus, prévu en dessous ; semaine en cours dépliée, les autres repliées.
// Les semaines se nomment « Bloc 1 · S5/8 » (ou « Hors bloc ») ; le numéro de
// semaine ne sert que dans les calendriers.

import { h, afficher, panneau, picto, PICTOS, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, seanceEnCours, proprietaire, supprimer } from '../session.js';
import { lire } from '../noyau/modele.js';
import { duree, hm, lundi, JOUR } from '../noyau/calculs.js';
import { statut, etapesDe, duJour, avancementCritere, etatJalons, dureeHabituelle } from '../noyau/plan.js';
import { etatCycle, NOMS_PHASE, fichesCitees } from '../noyau/assistant.js';
import { seancePassee, nouvelleSeancePassee } from './journal.js';
import { nouveauPassage } from './passage.js';
import { ecranMesures, rappelMesuresDu } from './mesures.js';
import { carteMot, motDe, ecrireMot, peutEcrire } from './motcoach.js';
import { infoCalcul } from './aide.js';
import { prevues, editeurPrevue } from './programme.js';
import { cycles, prevuesDuCycle, assistant, enregistrerModele } from './assistant.js';
import { ecranFiche } from './bibliotheque.js';
import { lignesRappel } from './sauvegarde.js';
import { enteteCarnet, estCoach, grimpeurs, liens, preparerEnvoi, carnetVu, carnetSansApp, pageDuCarnet } from './coach.js';
import { objectifActif, jalonsDe, editeurObjectif } from './objectif.js';
import { passagesDe, bilansDuGroupe } from './seance.js';
import { carteT } from './tuiles.js';
import { nouvelleSalle } from './salles.js';
import { joursDe } from './profil.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {'bloc'|'voie'|'maison'|'course'} Activite */

const G = T.prog;
const S = T.seances;
/** État de l'écran (gardé entre deux affichages). */
const etat = {
  avant: 8, vue: /** @type {'semaines'|'mois'} */ ('semaines'), cible: 0, mois: 0, jour: 0,
  /** @type {Set<number>} */ ouvertes: new Set(), aujOuvert: false, rappelsOuverts: false, moisDemande: false,
  /** groupes et blocs dépliés @type {Set<string>} */ groupes: new Set(),
  /** élément à remettre en haut de l'écran après un dépliage @type {string} */ defiler: '',
  /** séance prévue en cours de déplacement (appui long, vue Mois) @type {string} */ deplacer: ''
};
/** Règle du 14/12 : ce qu'on déplie vient en haut de l'écran. */
export function aDefiler() { const d = etat.defiler; etat.defiler = ''; return d; }

/** Ouvre Programme sur une semaine (depuis Évolution). @param {number} l lundi */
export function montrerSemaine(l) { if (etat.moisDemande) { etat.moisDemande = false; return; } etat.cible = l; etat.vue = 'semaines'; etat.ouvertes.add(l); const n = Math.ceil((lundi(Date.now()) - l) / (7 * JOUR)); if (n > etat.avant) etat.avant = n; }
/** Ouvre Programme sur la vue Mois (depuis Évolution › Historique, Q93). @param {number} decalage mois par rapport au mois en cours */
export function montrerMois(decalage) { etat.vue = 'mois'; etat.mois = decalage; etat.jour = 0; etat.moisDemande = true; }
/** La semaine à montrer en ouvrant l'écran (puis on revient à aujourd'hui). */
export function semaineCible() { const c = etat.cible; etat.cible = 0; return c; }
/** Q54 : la carte « Aujourd'hui » se replie quand on quitte la page. */
export function replierAujourdhui() { etat.aujOuvert = false; etat.rappelsOuverts = false; }

/** @param {number} t @param {Intl.DateTimeFormatOptions} o */
const date = (t, o) => new Date(t).toLocaleDateString('fr-BE', o);
const nomAct = (/** @type {string} */ a) => T.seance.activites[/** @type {Activite} */ (a)] ?? a;
const pilule = (/** @type {string} */ a) => h('span.pilule', { class: a }, picto(PICTOS[/** @type {Activite} */ (a)] ?? PICTOS.bloc, { taille: 12, trait: 2.2 }), nomAct(a));

/** Numéro de semaine ISO (calendriers seulement). @param {number} t */
export function numeroSemaine(t) {
  const d = new Date(t); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
  const j4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d.getTime() - j4.getTime()) / JOUR - 3 + (j4.getDay() + 6) % 7) / 7);
}

/** Les blocs du carnet, du plus ancien au plus récent. */
export const blocsTries = () => cycles().sort((a, b) => Number(lire(a, 'debut', 0)) - Number(lire(b, 'debut', 0)));
const finDe = (/** @type {Element} */ c) => lundi(Number(lire(c, 'debut', 0))) + Number(lire(c, 'semaines', 0)) * 7 * JOUR;

/**
 * Le bloc d'une semaine, sa semaine et sa phase.
 * @param {number} l lundi
 * @returns {{cycle: Element, n: number, k: number, s: number, phase: string}|null}
 */
export function blocDeLaSemaine(l) {
  const bs = blocsTries();
  for (let i = bs.length - 1; i >= 0; i--) {
    const c = bs[i];
    const d = lundi(Number(lire(c, 'debut', 0)));
    if (l >= d && l < finDe(c)) {
      const k = Math.round((l - d) / (7 * JOUR));
      /** @type {string[]} */
      const ph = lire(c, 'phases', []);
      return { cycle: c, n: i + 1, k: k + 1, s: Number(lire(c, 'semaines', 0)), phase: ph[k] ?? '' };
    }
  }
  return null;
}

/** Le bloc en cours, sinon le prochain, sinon le dernier. */
export function blocCourant() {
  const bs = blocsTries();
  const l = lundi(Date.now());
  return bs.find(c => lundi(Number(lire(c, 'debut', 0))) <= l && finDe(c) > l) ?? bs.find(c => lundi(Number(lire(c, 'debut', 0))) > l) ?? bs.at(-1);
}

const phaseNom = (/** @type {string} */ p) => NOMS_PHASE[/** @type {keyof typeof NOMS_PHASE} */ (p)] ?? p;
const bandePhase = (/** @type {string} */ p) => p ? h('span.phase', { class: p }, phaseNom(p)) : null;

/**
 * Une séance sur la ligne : rond plein (faite), vide (prévue) ou gris (sautée).
 * @param {{act: string, titre: string, sous: string, etat: 'fait'|'prevu'|'saute', ouvrir: () => void}} o
 */
function ligneSeance(o) {
  return h('button.ligne-seance', { class: o.etat, on: { click: o.ouvrir } },
    h('span.rond-act', { class: `${o.act} ${o.etat}` }),
    h('span.corps', h('span.titre-ligne', pilule(o.act), o.titre !== nomAct(o.act) && h('b', o.titre)), h('span.petit', o.sous)),
    h('span.fleche', '›'));
}

/** Titre d'une séance faite : celui de la séance prévue suivie, sinon l'activité. @param {Element} s */
export function titreSeance(s) {
  const p = lire(s, 'prevue', '') ? coffre.trouver(String(lire(s, 'prevue', ''))) : undefined;
  return p ? String(lire(p, 'titre', '')) || nomAct(String(lire(s, 'activite', 'bloc'))) : nomAct(String(lire(s, 'activite', 'bloc')));
}

/**
 * Contenu de l'onglet Programme.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, ouvrirSeance: (id: string) => void, bilan: (id: string) => void}} nav
 * @returns {HTMLElement[]}
 */
export function ongletProgramme(racine, nav) {
  const moi = monCarnet();
  const toutes = coffre.liste('seance').filter(s => s.carnet === moi);
  const faites = toutes.filter(s => lire(s, 'fin', 0));
  const ps = prevues();
  const actuelle = lundi(Date.now());
  const ici = nav.revenir;
  const ouvrirFaite = (/** @type {Element} */ s) => () => seancePassee(racine, s.id, ici);
  const ouvrirPrevue = (/** @type {Element} */ p) => () => fichePrevue(racine, p.id, ici);

  /** @param {Element} s */
  const ligneFaite = (s) => {
    const act = String(lire(s, 'activite', 'bloc'));
    const n = passagesDe(s.id).length;
    const sous = [date(Number(lire(s, 'debut', 0)), { weekday: 'short', day: 'numeric' }), hm(duree(s)), (act === 'bloc' || act === 'voie') && n ? T.journal.nbPassages(n, passagesDe(s.id).filter(p => lire(p, 'resultat') === 'ok').length) : '', !lire(s, 'bilanFait', false) ? T.journal.aCompleter : ''].filter(Boolean).join(' · ');
    return ligneSeance({ act, titre: titreSeance(s), sous, etat: 'fait', ouvrir: ouvrirFaite(s) });
  };
  /** @param {Element} p */
  const lignePrevue = (p) => {
    const st = statut(p, toutes);
    const salle = coffre.trouver(String(lire(p, 'salle', '')));
    const sous = [st === 'aujourdhui' ? S.aujourdhui.toLowerCase() : date(Number(lire(p, 'jour', 0)), { weekday: 'short', day: 'numeric' }), salle ? String(lire(salle, 'nom', '')) : '', st === 'sautee' ? G.sautee : ''].filter(Boolean).join(' · ');
    return ligneSeance({ act: String(lire(p, 'activite', 'bloc')), titre: String(lire(p, 'titre', '')) || nomAct(String(lire(p, 'activite', 'bloc'))), sous, etat: st === 'sautee' ? 'saute' : 'prevu', ouvrir: ouvrirPrevue(p) });
  };
  /** Les séances d'une période, dans l'ordre des jours. @param {number} de @param {number} a */
  const lignesEntre = (de, a) => {
    const f = faites.filter(s => { const t = Number(lire(s, 'debut', 0)); return t >= de && t < a; });
    const aFaire = ps.filter(p => { const t = Number(lire(p, 'jour', 0)); const st = statut(p, toutes); return t >= de && t < a && st !== 'faite' && st !== 'en-cours'; });
    return [...f.map(s => ({ t: Number(lire(s, 'debut', 0)), el: ligneFaite(s) })), ...aFaire.map(p => ({ t: Number(lire(p, 'jour', 0)) + 1, el: lignePrevue(p) }))]
      .sort((x, y) => x.t - y.t).map(x => x.el);
  };

  // ---------- les semaines (remarques du 14/12) ----------
  // Tout ce qui est passé ou à venir est replié : le bloc en cours (carte mauve) montre
  // « Semaines passées · n », la semaine en cours dépliée, « Semaines à venir · n » ;
  // les blocs suivants et précédents se déplient chacun sur leurs semaines.
  const bs = blocsTries();
  const bc = bs.find(c => lundi(Number(lire(c, 'debut', 0))) <= actuelle && finDe(c) > actuelle);
  const passesB = bs.filter(c => finDe(c) <= actuelle).reverse();
  const futursB = bs.filter(c => lundi(Number(lire(c, 'debut', 0))) > actuelle);
  /** Les lundis d'un bloc. @param {Element} c */
  const lundisDe = (c) => { const out = []; for (let l = lundi(Number(lire(c, 'debut', 0))); l < finDe(c); l += 7 * JOUR) out.push(lundi(l + JOUR)); return out; };
  // semaines hors bloc qui ont une séance faite ou prévue
  const horsBloc = new Set();
  for (const s of faites) horsBloc.add(lundi(Number(lire(s, 'debut', 0))));
  for (const p of ps) horsBloc.add(lundi(Number(lire(p, 'jour', 0))));
  for (const l of [...horsBloc]) if (blocDeLaSemaine(l)) horsBloc.delete(l);

  /** @param {number} l */
  const titreSemaine = (l) => {
    const b = blocDeLaSemaine(l);
    return { titre: b ? G.semaineDuBloc(b.n, b.k, b.s) : G.semaineDu(date(l, { day: 'numeric', month: 'short' })), phase: b?.phase ?? '' };
  };
  /** Les 7 jours d'une semaine repliée : un point par jour. @param {number} l */
  const points = (l) => h('span.points-semaine', ...Array.from({ length: 7 }, (_, i) => {
    const de = l + i * JOUR, a = de + JOUR;
    const f = faites.find(s => { const t = Number(lire(s, 'debut', 0)); return t >= de && t < a; });
    const p = ps.find(x => { const t = Number(lire(x, 'jour', 0)); return t >= de && t < a; });
    const act = f ? String(lire(f, 'activite', '')) : p ? String(lire(p, 'activite', '')) : '';
    return h('span', { class: `${act} ${f ? 'fait' : p ? 'prevu' : ''}` });
  }));
  /** @param {number} l */
  const compte = (l) => {
    const duLundi = ps.filter(p => lundi(Number(lire(p, 'jour', 0))) === l);
    if (duLundi.length) return `${duLundi.filter(p => statut(p, toutes) === 'faite').length}/${duLundi.length}`;
    return G.nSeances(faites.filter(s => lundi(Number(lire(s, 'debut', 0))) === l).length);
  };
  /** Le calendrier de 7 jours : un rond par jour avec l'initiale de l'activité (B · V · P · C). @param {number} l */
  const calendrier = (l) => h('div.cal-semaine', ...T.aujourdhui.jours.map((lettre, i) => {
    const de = l + i * JOUR, a = de + JOUR;
    const f = faites.filter(s => { const t = Number(lire(s, 'debut', 0)); return t >= de && t < a; });
    const p = ps.filter(x => { const t = Number(lire(x, 'jour', 0)); const st = statut(x, toutes); return t >= de && t < a && st !== 'faite'; });
    const auj = Date.now() >= de && Date.now() < a;
    const acts = [...f.map(s => ({ a: String(lire(s, 'activite', '')), e: 'fait' })), ...p.map(x => ({ a: String(lire(x, 'activite', '')), e: statut(x, toutes) === 'sautee' ? 'saute' : 'prevu' }))];
    return h('span.jour', { class: auj ? 'aujourdhui' : '' },
      h('span.lettre', lettre), h('b.num', String(new Date(de + 2 * 3600 * 1000).getDate())),
      h('span.ronds-jour', ...acts.slice(0, 2).map(x => h('span.rond-initiale', { class: `${x.a} ${x.e}`, 'aria-label': nomAct(x.a) }, G.lettres[/** @type {Activite} */ (x.a)] ?? ''))));
  }));

  /** Une semaine : repliée en une ligne, ou dépliée (la semaine en cours par défaut). @param {number} l */
  const semaine = (l) => {
    const { titre, phase } = titreSemaine(l);
    const classe = l === actuelle ? 'actuelle' : l > actuelle ? 'future' : 'passee';
    const ouverte = l === actuelle ? !etat.ouvertes.has(-l) : etat.ouvertes.has(l);
    const id = l === actuelle ? 'cette-semaine' : `semaine-${l}`;
    const basculer = () => { if (l === actuelle) { if (etat.ouvertes.has(-l)) etat.ouvertes.delete(-l); else etat.ouvertes.add(-l); } else if (etat.ouvertes.has(l)) etat.ouvertes.delete(l); else etat.ouvertes.add(l); etat.defiler = id; ici(); };
    const dates = `${date(l, { day: 'numeric', month: 'short' })} → ${date(l + 6 * JOUR, { day: 'numeric', month: 'short' })}`;
    if (!ouverte) return h('section.semaine-fil', { id, class: classe },
      h('span.rond-fil', { 'aria-hidden': 'true' }, l < actuelle ? '✓' : ''),
      h('button.semaine-repliee', { 'aria-expanded': 'false', on: { click: basculer } },
        h('span.corps', h('b', titre), points(l)), bandePhase(phase), h('b.compte', compte(l)), h('span.fleche', '▸')));
    const duLundi = ps.filter(p => lundi(Number(lire(p, 'jour', 0))) === l);
    const resume = duLundi.length ? G.faitesPrevues(duLundi.filter(p => statut(p, toutes) === 'faite').length, duLundi.length) : G.nSeances(faites.filter(s => lundi(Number(lire(s, 'debut', 0))) === l).length);
    return h('section.semaine-fil', { id, class: classe },
      h('span.rond-fil', { 'aria-hidden': 'true' }, l < actuelle ? '✓' : ''),
      h('div.carte.tete-semaine', { class: l === actuelle ? 'en-cours' : '' },
        h('button.ligne-titre', { 'aria-expanded': 'true', on: { click: basculer } }, h('b.titre-semaine', titre), bandePhase(phase), h('span.fleche', '▾')),
        h('span.petit', `${dates} · ${resume}`),
        calendrier(l),
        h('div.lignes-semaine', ...lignesEntre(l, l + 7 * JOUR))));
  };
  /**
   * Un groupe de semaines replié sur une ligne (« Semaines passées · 4 ») ; déplié, ses semaines repliées.
   * @param {string} cle @param {number[]} ls @param {string} titre @param {'passee'|'future'} sens
   */
  const groupe = (cle, ls, titre, sens) => {
    if (!ls.length) return null;
    const ouvert = etat.groupes.has(cle);
    const de = titreSemaine(ls[0]).titre.replace(/^Semaine /, 'S').replace(/\/\d+$/, ''), a = titreSemaine(ls.at(-1) ?? ls[0]).titre.replace(/^Semaine /, 'S').replace(/\/\d+$/, '');
    const phases = [...new Set(ls.map(l => titreSemaine(l).phase).filter(Boolean))];
    const prevuesG = ps.filter(p => ls.includes(lundi(Number(lire(p, 'jour', 0)))));
    const ligne = h('section.semaine-fil.groupe', { id: `groupe-${cle}`, class: sens },
      h('span.rond-fil', { 'aria-hidden': 'true' }, sens === 'passee' ? '✓' : ''),
      h('button.semaine-repliee', { 'aria-expanded': String(ouvert), on: { click: () => { if (ouvert) etat.groupes.delete(cle); else etat.groupes.add(cle); etat.defiler = `groupe-${cle}`; ici(); } } },
        h('span.corps', h('b', titre), h('span.petit', ls.length > 1 && /^S\d/.test(de) ? `${de} → ${a}` : `${date(ls[0], { day: 'numeric', month: 'short' })} → ${date((ls.at(-1) ?? ls[0]) + 6 * JOUR, { day: 'numeric', month: 'short' })}`)),
        sens === 'future' && phases.length > 0 && h('span.mini-phases', ...phases.map(ph => h('span.phase', { class: ph, 'aria-label': phaseNom(ph) }))),
        prevuesG.length > 0 && h('b.compte', `${prevuesG.filter(p => statut(p, toutes) === 'faite').length}/${prevuesG.length}`),
        h('span.fleche', ouvert ? '▾' : '▸')));
    return ouvert ? h('div.groupe-ouvert', ligne, ...ls.map(semaine)) : ligne;
  };

  // ---------- en tête ----------
  // Q147 : dans le carnet d'un grimpeur, ni sa carte Aujourd'hui (ses rappels à lui) ni « Pour commencer »
  const chezUnGrimpeur = !!carnetVu();
  const carteAuj = chezUnGrimpeur ? null : carteAujourdhui(racine, nav, { toutes, faites, ps });
  const pourCommencer = chezUnGrimpeur ? null : cartePourCommencer(racine, ici);
  const tete = [enteteCarnet(racine, ici, G.titre, () => menuProgramme(racine, ici))];
  const segment = h('div.segments', { role: 'group', 'aria-label': G.titre },
    h('button', { 'aria-pressed': String(etat.vue === 'semaines'), on: { click: () => { etat.vue = 'semaines'; ici(); } } }, G.semaines),
    h('button', { 'aria-pressed': String(etat.vue === 'mois'), on: { click: () => { etat.vue = 'mois'; etat.mois = 0; etat.jour = 0; ici(); } } }, G.mois));

  // la vue Mois n'a pas la carte Aujourd'hui (remarque du 14/12)
  if (etat.vue === 'mois') return [...tete, h('div.contenu', segment, ...vueMois(racine, ici, { toutes, faites, ps, lignesEntre }))];

  /** Un bloc passé ou à venir : sa carte repliée ; dépliée, ses semaines repliées. @param {Element} c @param {'passe'|'suivant'|'avenir'} genre */
  const blocReplie = (c, genre) => {
    const cle = `bloc-${c.id}`;
    const ouvert = etat.groupes.has(cle);
    return h('div.bloc-replie', { id: cle },
      carteDuBloc(racine, c, ici, toutes, { genre, ouvert, basculer: () => { if (ouvert) etat.groupes.delete(cle); else etat.groupes.add(cle); etat.defiler = cle; ici(); } }),
      ouvert && h('div.semaines-du-bloc', ...lundisDe(c).map(semaine)));
  };
  const hbPasses = [...horsBloc].filter(l => l < actuelle).sort((x, y) => x - y);
  const hbFuturs = [...horsBloc].filter(l => l > actuelle).sort((x, y) => x - y);
  /** @type {(HTMLElement|null|false)[]} */
  const corps = [];
  // blocs précédents (le plus récent en haut)
  if (passesB.length) {
    const ouvert = etat.groupes.has('precedents');
    corps.push(h('button.ligne-groupe', { id: 'precedents', 'aria-expanded': String(ouvert), on: { click: () => { if (ouvert) etat.groupes.delete('precedents'); else etat.groupes.add('precedents'); etat.defiler = 'precedents'; ici(); } } },
      h('b', { style: 'flex:1' }, G.blocsPrecedents(passesB.length)), h('span.fleche', ouvert ? '▾' : '▸')));
    if (ouvert) corps.push(...passesB.map(c => blocReplie(c, 'passe')));
  }
  if (bc) {
    const cle = `bloc-${bc.id}`;
    const ouvert = !etat.groupes.has(`ferme-${cle}`);
    const ls = lundisDe(bc);
    corps.push(carteDuBloc(racine, bc, ici, toutes, { genre: 'encours', ouvert, basculer: () => { if (ouvert) etat.groupes.add(`ferme-${cle}`); else etat.groupes.delete(`ferme-${cle}`); ici(); } }));
    // Retour de Red (14/12) : replier le bloc ne cache jamais la semaine en cours (Q55)
    corps.push(h('div.fil-du-bloc',
      ouvert && groupe('passees', [...hbPasses, ...ls.filter(l => l < actuelle)].sort((x, y) => x - y), G.semainesPassees(hbPasses.length + ls.filter(l => l < actuelle).length), 'passee'),
      semaine(actuelle),
      ouvert && groupe('avenir', ls.filter(l => l > actuelle), G.semainesAVenir(ls.filter(l => l > actuelle).length), 'future')));
  } else {
    corps.push(h('div.fil-du-bloc',
      groupe('passees', hbPasses, G.semainesPassees(hbPasses.length), 'passee'),
      semaine(actuelle),
      groupe('avenir', hbFuturs.filter(l => !futursB.length || l < lundi(Number(lire(futursB[0], 'debut', 0)))), G.semainesAVenir(hbFuturs.length), 'future')));
  }
  futursB.forEach((c, i) => corps.push(blocReplie(c, i === 0 ? 'suivant' : 'avenir')));
  // fin du prévu : « Après le bloc · Construire le suivant » (Q57)
  corps.push(h('button.carte-lien.pointilles.apres', { on: { click: () => assistant(racine, ici, ici) } }, h('b', { style: 'flex:1' }, bc || futursB.length ? G.apresBloc : G.rienDePrevu), h('span.fleche', '›')));

  return [...tete,
    h('div.contenu',
      segment,
      pourCommencer,
      carteAuj,
      ...corps)];
}

/**
 * Carte « Aujourd'hui » (Q52 à Q54, Q116, Q120) : toujours repliée en arrivant.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, ouvrirSeance: (id: string) => void, bilan: (id: string) => void}} nav
 * @param {{toutes: Element[], faites: Element[], ps: Element[]}} d
 */
function carteAujourdhui(racine, nav, d) {
  const ici = nav.revenir;
  const enCours = seanceEnCours();
  const { aujourdhui, ensuite } = duJour(d.ps, d.toutes);
  const p = aujourdhui[0];
  const jourCourt = (/** @type {number} */ t) => date(t, { weekday: 'long' });
  // la séance du jour, en une ligne
  /** @type {{act: string, titre: string}|null} */
  let seanceDuJour = null;
  // séances déjà faites aujourd'hui (retour de Red : « Repos » s'affichait après 3 séances)
  const minuit = new Date().setHours(0, 0, 0, 0);
  const faitesAuj = d.faites.filter(x => Number(lire(x, 'debut', 0)) >= minuit).sort((a, b) => Number(lire(a, 'debut', 0)) - Number(lire(b, 'debut', 0)));
  /** @type {HTMLElement} */
  let ligneDuJour;
  if (enCours) {
    seanceDuJour = { act: String(lire(enCours, 'activite', 'bloc')), titre: G.enCours(hm(duree(enCours))) };
    ligneDuJour = h('button.ligne-du-jour', { on: { click: () => nav.ouvrirSeance(enCours.id) } }, h('span.rond-act', { class: `${seanceDuJour.act} fait` }), pilule(seanceDuJour.act), h('b', { style: 'flex:1' }, seanceDuJour.titre !== nomAct(seanceDuJour.act) ? seanceDuJour.titre : ''), h('span.fleche', '›'));
  } else if (p) {
    const act = String(lire(p, 'activite', 'bloc'));
    seanceDuJour = { act, titre: String(lire(p, 'titre', '')) || nomAct(act) };
    const salle = coffre.trouver(String(lire(p, 'salle', '')));
    ligneDuJour = h('div', { style: 'display:flex;flex-direction:column;gap:4px' },
      h('button.ligne-du-jour', { on: { click: () => fichePrevue(racine, p.id, ici) } }, h('span.rond-act', { class: `${act} prevu` }), pilule(act), h('b', { style: 'flex:1' }, seanceDuJour.titre !== nomAct(act) ? seanceDuJour.titre : ''), h('span.fleche', '›')),
      h('span.petit', [salle ? String(lire(salle, 'nom', '')) : '', G.pourCommencer, ensuite ? G.ensuite(jourCourt(Number(lire(ensuite, 'jour', 0))), nomAct(String(lire(ensuite, 'activite', ''))).toLowerCase()) : ''].filter(Boolean).join(' · ')));
  } else if (faitesAuj.length) {
    const act = String(lire(faitesAuj[faitesAuj.length - 1], 'activite', 'bloc'));
    seanceDuJour = { act, titre: G.faitesAujourdhui(faitesAuj.length) };
    ligneDuJour = h('span', { style: 'font-size:15px' }, h('b', G.faitesAujourdhui(faitesAuj.length)), ensuite ? ` · ${G.prochaine(jourCourt(Number(lire(ensuite, 'jour', 0))), nomAct(String(lire(ensuite, 'activite', ''))).toLowerCase())}` : '');
  } else {
    ligneDuJour = h('span', { style: 'font-size:15px' }, h('b', G.repos), ensuite ? ` · ${G.prochaine(jourCourt(Number(lire(ensuite, 'jour', 0))), nomAct(String(lire(ensuite, 'activite', ''))).toLowerCase())}` : '');
  }

  // les rappels
  const aCompleter = d.faites.filter(s => !lire(s, 'bilanFait', false) && !lire(s, 'groupe', '')).sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)));
  const bc = blocCourant();
  const finBloc = bc ? Math.ceil((finDe(bc) - Date.now()) / JOUR) : 99;
  const rappels = /** @type {HTMLElement[]} */ ([
    ligneDouleurHier(ici),
    ...lignesRappel(racine, ici),
    aCompleter.length > 0 && h('button.ligne', { on: { click: () => nav.bilan(aCompleter[0].id) } }, h('span.lib', G.bilanA(jourCourt(Number(lire(aCompleter[0], 'debut', 0))))), h('span.val', '›')),
    bc && finBloc >= 0 && finBloc <= 7 && h('button.ligne', { on: { click: () => assistant(racine, ici, ici) } }, h('span.lib', G.finBloc(finBloc)), h('span.val', `${G.construireSuivant} ›`)),
    ...rappelsSuivi(racine, ici),
    // Q152 : « Mesures de la semaine », seulement si le rappel est allumé
    rappelMesuresDu() && h('button.ligne', { on: { click: () => ecranMesures(racine, ici) } }, h('span.lib', T.mesures.rappelLigne), h('span.val', '›')),
    ...[...new Set(coffre.liste('seance').filter(s => lire(s, 'groupe', '') && lire(s, 'fin', 0) && !lire(s, 'bilanFait', false)).map(s => String(lire(s, 'groupe', ''))))].slice(0, 1).map(g =>
      h('button.ligne', { on: { click: () => bilansDuGroupe(racine, g, { retour: ici, bilan: nav.bilan }) } }, h('span.lib', T.coach.bilanGroupeACompleter), h('span.val', '›')))
  ].filter(x => x instanceof Node));

  const titre = G.aujourdhuiDu(date(Date.now(), { weekday: 'short', day: 'numeric', month: 'short' }));
  if (!etat.aujOuvert) return h('button.carte-aujourdhui.repliee', { 'aria-expanded': 'false', on: { click: () => { etat.aujOuvert = true; ici(); } } },
    h('b', G.aujourdhui), // V4 (0.6.5) : le titre seulement s'il dit autre chose que l'activité
    h('span.corps', seanceDuJour ? [' · ', pilule(seanceDuJour.act), seanceDuJour.titre !== nomAct(seanceDuJour.act) ? ` ${seanceDuJour.titre}` : ''] : ` · ${G.repos}`),
    rappels.length > 0 && h('span.badge-rappels', G.rappels(rappels.length)), h('span.fleche', '▸'));
  return h('section.carte-aujourdhui',
    h('button.ligne-titre', { 'aria-expanded': 'true', on: { click: () => { etat.aujOuvert = false; ici(); } } }, h('b', { style: 'flex:1' }, titre), h('span.fleche', '▾')),
    ligneDuJour,
    rappels.length > 0 && h('button.ligne-rappels', { 'aria-expanded': String(etat.rappelsOuverts), on: { click: () => { etat.rappelsOuverts = !etat.rappelsOuverts; ici(); } } },
      h('b', { style: 'flex:1' }, G.rappels(rappels.length)), h('span.fleche', etat.rappelsOuverts ? '▾' : '▸')),
    etat.rappelsOuverts && h('div.rappels-liste', ...rappels));
}

/** Rappels du suivi : le coach (Q116), le grimpeur (Q120). @param {HTMLElement} racine @param {() => void} ici */
function rappelsSuivi(racine, ici) {
  const out = [];
  for (const l of liens()) {
    const prenom = String(lire(l, 'prenom', '')) || T.coach.sansPrenom;
    const dernierEnvoi = Number(lire(l, 'dernierEnvoi', 0));
    if (String(lire(l, 'role', '')) === 'grimpeur') {
      // je suis son coach
      const recu = Number(lire(l, 'dernierRecu', 0));
      const carnet = String(lire(l, 'carnetAutre', ''));
      // 0.6.6 : les rappels du coach mènent à la page du grimpeur
      const page = () => pageDuCarnet(racine, carnet, ici);
      if (recu && Date.now() - recu > 14 * JOUR) out.push(h('button.ligne', { on: { click: page } }, h('span.lib', T.coach.rienRecuDepuis(prenom, Math.floor((Date.now() - recu) / JOUR))), h('span.val', '›')));
      const modifie = coffre.tous().some(e => e.carnet === carnet && e.type !== 'seance' && e.type !== 'passage' && Object.values(e.champs).some(c => /** @type {any} */ (c).t > dernierEnvoi));
      if (modifie) out.push(h('button.ligne', { on: { click: page } }, h('span.lib', T.coach.programmeModifie(prenom)), h('span.val', `${T.coach.envoyerCourt} ›`)));
      const douleurs = coffre.liste('douleur').filter(x => x.carnet === carnet && Number(lire(x, 'intensite', 0)) >= 7 && Date.now() - Number(lire(x, 'heure', 0)) < 2 * JOUR);
      if (douleurs.length) out.push(h('button.ligne', { on: { click: page } }, h('span.lib', T.coach.douleurForte(prenom, Number(lire(douleurs[0], 'intensite', 0)))), h('span.val', '›')));
    } else if (String(lire(l, 'role', '')) === 'coach') {
      const n = coffre.liste('seance').filter(s => s.carnet === proprietaire() && Number(lire(s, 'fin', 0)) > dernierEnvoi).length;
      if (n > 0) out.push(h('button.ligne', { on: { click: () => preparerEnvoi(l, false, ici) } }, h('span.lib', T.coach.seancesAEnvoyer(n, prenom)), h('span.val', `${T.coach.envoyerCourt} ›`)));
    }
  }
  void estCoach; void grimpeurs;
  return out;
}

/** Nom d'un bloc (14/12) : « En cours · nom », « Suivant · nom », sinon son nom ou « Bloc du 7 déc. ». @param {Element} c @param {'encours'|'suivant'|'avenir'|'passe'} [genre] */
export function nomBloc(c, genre) {
  const t = String(lire(c, 'titre', '')).trim();
  const propre = /^Bloc \d+$/.test(t) ? '' : t;
  if (genre === 'encours') return G.enCoursNom(propre);
  if (genre === 'suivant') return G.suivantNom(propre);
  if (genre === 'avenir') return G.aVenirNom(propre);
  return propre || G.blocDu(date(Number(lire(c, 'debut', 0)), { day: 'numeric', month: 'short', year: 'numeric' }));
}
/** Le genre d'un bloc par rapport à aujourd'hui. @param {Element} c */
export function genreBloc(c) {
  const l = lundi(Date.now());
  if (finDe(c) <= l) return 'passe';
  if (lundi(Number(lire(c, 'debut', 0))) <= l) return 'encours';
  const futurs = blocsTries().filter(x => lundi(Number(lire(x, 'debut', 0))) > l);
  return futurs[0]?.id === c.id ? 'suivant' : 'avenir';
}

/**
 * La carte d'un bloc (Q50, remarques du 14/12) : mauve pleine pour le bloc en cours,
 * mauve pâle pour les autres ; toucher le texte ouvre la fiche, ▾ / ▸ plie ses semaines.
 * @param {HTMLElement} racine @param {Element} c @param {() => void} ici @param {Element[]} toutes
 * @param {{genre: 'encours'|'suivant'|'avenir'|'passe', ouvert: boolean, basculer: () => void}} o
 */
function carteDuBloc(racine, c, ici, toutes, o) {
  const e = etatCycle(c, prevuesDuCycle(c), p => statut(p, toutes));
  /** @type {import('../noyau/plan.js').Critere[]} */
  const feux = lire(c, 'feux', []);
  const mesPassages = coffre.liste('passage').filter(p => p.carnet === monCarnet());
  const verts = feux.filter(f => avancementCritere(f, mesPassages, coffre.trouver).atteint).length;
  const debut = Number(lire(c, 'debut', 0));
  const pleine = o.genre === 'encours';
  const badge = o.genre === 'encours' ? `S${e.semaine + 1}/${e.semaines}` : o.genre === 'passe' ? G.fini : G.aVenirBloc;
  return h('section.carte-ocre.carte-bloc', { class: pleine ? '' : 'pale' },
    h('div.ligne-titre',
      h('button.zone-bloc', { on: { click: () => ficheDuBloc(racine, c.id, ici) } },
        h('span.ligne-titre', h('b.titre-ocre', nomBloc(c, o.genre)), h('span.badge', badge)),
        h('span.petit', [`${date(debut, { day: 'numeric', month: 'short' })} → ${date(finDe(c) - JOUR, { day: 'numeric', month: 'short' })}`, G.seancesSur(e.faites, e.total), feux.length ? G.feuxVerts(verts, feux.length) : ''].filter(Boolean).join(' · ') + ' ›')),
      h('button.plier', { 'aria-expanded': String(o.ouvert), 'aria-label': o.ouvert ? G.plier : G.deplier, on: { click: o.basculer } }, o.ouvert ? '▾' : '▸')),
    h('span.jauge-blanche', h('span', { style: `width:${e.total ? Math.round(e.faites / e.total * 100) : 0}%` })));
}

/** Q125 : « Pour commencer », tant que la salle, l'objectif et le bloc manquent. @param {HTMLElement} racine @param {() => void} ici */
function cartePourCommencer(racine, ici) {
  const p = coffre.liste('profil').find(x => x.carnet === monCarnet());
  if (!p || lire(p, 'pourCommencerMasque', false)) return null;
  const faits = [coffre.liste('salle').length > 0, !!objectifActif(), cycles().length > 0];
  if (faits.every(Boolean)) return null;
  const actions = [() => nouvelleSalle(racine, ici), () => editeurObjectif(racine, ici), () => assistant(racine, ici, ici)];
  const libs = [G.ajouterSalle, G.fixerObjectif, G.construireBloc];
  return h('section.carte.pour-commencer',
    h('div.ligne-titre', h('b', { style: 'flex:1;font:800 19px/1.1 var(--chiffres)' }, G.pourCommencerTitre), h('button.btn.petit-btn', { on: { click: async () => { await changer(p, { pourCommencerMasque: true }); ici(); } } }, G.masquer)),
    ...libs.map((l, i) => h('button.ligne', { class: faits[i] ? 'fait' : '', on: { click: actions[i] } }, h('span.coche', faits[i] ? '✓' : ''), h('span.lib', l), h('span.val', '›'))),
    h('span.petit', G.puisPremiere));
}

/** ⋯ de Programme (Q64) : Ajouter · Blocs. @param {HTMLElement} racine @param {() => void} ici */
function menuProgramme(racine, ici) {
  const aUnBloc = cycles().length > 0;
  panneau(G.titre, fermer => [
    h('span.etiquette', G.ajouter),
    h('div.lignes',
      // Q144, Q145 : pas de séance notée à la place d'un grimpeur, sauf s'il n'a pas l'app
      (!carnetVu() || carnetSansApp()) && h('button.ligne', { on: { click: () => { fermer(); nouvelleSeancePassee(racine, ici); } } }, h('span.lib', T.journal.plusSeancePassee), h('span.val', '›')),
      (!carnetVu() || carnetSansApp()) && h('button.ligne', { on: { click: () => { fermer(); nouveauPassage(ici); } } }, h('span.lib', T.passage.plus, h('span.petit', T.passage.plusAide)), h('span.val', '›')),
      h('button.ligne', { on: { click: () => { fermer(); editeurPrevue(racine, ici, null, id => seancePassee(racine, id, ici)); } } }, h('span.lib', T.plan.plusPrevue), h('span.val', '›'))),
    h('span.etiquette', G.blocs),
    h('div.lignes',
      h('button.ligne', { on: { click: () => { fermer(); assistant(racine, ici, ici); } } }, h('span.lib', aUnBloc ? G.construireLeSuivant : G.construireBloc), h('span.val', '›')),
      h('button.ligne', { on: { click: () => { fermer(); ecranModeles(racine, ici); } } }, h('span.lib', G.modeles), h('span.val', `${coffre.liste('modele').filter(m => m.carnet === monCarnet()).length} ›`)))
  ]);
}

/**
 * Vue Mois (Q58 à Q60) : calendrier, numéro de semaine à gauche, bande de phase,
 * un point par séance ; toucher un jour montre ses séances dessous.
 * @param {HTMLElement} racine @param {() => void} ici
 * @param {{toutes: Element[], faites: Element[], ps: Element[], lignesEntre: (de: number, a: number) => HTMLElement[]}} d
 */
function vueMois(racine, ici, d) {
  const base = new Date(); base.setDate(1); base.setHours(0, 0, 0, 0); base.setMonth(base.getMonth() + etat.mois);
  const debut = base.getTime();
  const fin = new Date(base.getFullYear(), base.getMonth() + 1, 1).getTime();
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  if (!etat.jour) etat.jour = etat.mois === 0 ? auj.getTime() : debut;
  const premierLundi = lundi(debut);
  const habituels = joursDe(proprietaire()).jours.map(x => x.length > 0);
  const o = objectifActif();
  const jalons = o ? jalonsDe(o).map(j => ({ t: Number(lire(j, 'date', 0)), titre: String(lire(j, 'titre', '')) })).filter(j => j.t) : [];
  /** @type {Element|undefined} */
  const aDeplacer = etat.deplacer ? coffre.trouver(etat.deplacer) : undefined;
  /** @param {number} jt */
  const deposer = (jt) => {
    const p = aDeplacer;
    if (!p) return;
    const ancien = Number(lire(p, 'jour', 0));
    const nouveau = jt + (ancien - new Date(ancien).setHours(0, 0, 0, 0));
    etat.deplacer = '';
    if (lundi(ancien) === lundi(nouveau) && new Date(ancien).toDateString() === new Date(nouveau).toDateString()) { ici(); return; }
    panneau(G.deplacerQ, fermer => [
      h('p', G.deplacerVers(String(lire(p, 'titre', '')) || nomAct(String(lire(p, 'activite', 'bloc'))), date(nouveau, { weekday: 'long', day: 'numeric', month: 'long' }))),
      h('div.rangee',
        h('button.btn', { on: { click: () => { fermer(); ici(); } } }, T.cycle.annuler),
        h('button.btn.principal', { on: { click: async () => { fermer(); await changer(p, { jour: nouveau }); etat.jour = jt; ici(); } } }, G.deplacerBtn))]);
  };
  const lignes = [];
  let phaseAvant = '';
  for (let l = premierLundi; l < fin; l += 7 * JOUR) {
    const lu = lundi(l + JOUR);
    const b = blocDeLaSemaine(lu);
    const ph = b?.phase ?? '';
    if (ph && ph !== phaseAvant) lignes.push(h('div.ligne-phase', { class: ph }, G.phaseLigne(phaseNom(ph))));
    phaseAvant = ph;
    const finSem = lu + 7 * JOUR;
    const nbFaites = d.faites.filter(s => { const x = Number(lire(s, 'debut', 0)); return x >= lu && x < finSem; }).length;
    const nbPrevues = d.ps.filter(x => { const y = Number(lire(x, 'jour', 0)); return y >= lu && y < finSem; }).length;
    lignes.push(h('div.ligne-cal',
      h('span.num-semaine', h('span.bande', { class: ph }), h('span.num', `S${numeroSemaine(lu)}`)),
      ...Array.from({ length: 7 }, (_, i) => {
        const t = new Date(lu + i * JOUR + 2 * 3600 * 1000); t.setHours(0, 0, 0, 0);
        const jt = t.getTime();
        if (jt < debut || jt >= fin) return h('span.jour-mois.hors');
        const f = d.faites.filter(s => { const x = Number(lire(s, 'debut', 0)); return x >= jt && x < jt + JOUR; });
        const p = d.ps.filter(x => { const y = Number(lire(x, 'jour', 0)); const st = statut(x, d.toutes); return y >= jt && y < jt + JOUR && st !== 'faite'; });
        const jal = jalons.find(j => j.t >= jt && j.t < jt + JOUR);
        const deplacable = p.find(x => statut(x, d.toutes) !== 'sautee');
        let appui = 0;
        return h('button.jour-mois', {
          class: [jt === auj.getTime() ? 'aujourdhui' : '', jt === etat.jour ? 'choisi' : '', habituels[i] ? 'habituel' : '', aDeplacer && jt !== etat.jour ? 'cible' : '', etat.deplacer && deplacable?.id === etat.deplacer ? 'en-deplacement' : ''].filter(Boolean).join(' '),
          'aria-label': date(jt, { weekday: 'long', day: 'numeric', month: 'long' }),
          on: {
            pointerdown: () => { if (deplacable) appui = window.setTimeout(() => { appui = -1; etat.deplacer = deplacable.id; etat.jour = jt; message(G.toucheArrivee); ici(); }, 600); },
            pointerup: () => { if (appui > 0) clearTimeout(appui); },
            pointerleave: () => { if (appui > 0) clearTimeout(appui); },
            contextmenu: (/** @type {Event} */ e) => e.preventDefault(),
            click: () => { if (appui === -1) { appui = 0; return; } if (aDeplacer) { deposer(jt); return; } etat.jour = jt; ici(); }
          } },
          h('b', String(t.getDate())),
          jal && h('span.drapeau-jalon', { 'aria-label': jal.titre }, picto('M5 21V4h11l-2 4 2 4H5', { taille: 11, plein: true, trait: 1.5 })),
          (() => {
            const pts = [...f.map(s => `${String(lire(s, 'activite', ''))} fait`), ...p.map(x => `${String(lire(x, 'activite', ''))} ${statut(x, d.toutes) === 'sautee' ? 'saute' : 'prevu'}`)];
            // retour de Red (14/12) : au-delà de 3, les points débordaient sur les jours voisins
            return h('span.points-jour', ...pts.slice(0, pts.length > 3 ? 2 : 3).map(c => h('span', { class: c })), pts.length > 3 && h('b.points-plus', `+${pts.length - 2}`));
          })());
      }),
      h('span.faites-prevues', nbPrevues ? `${nbFaites}/${nbPrevues}` : nbFaites ? String(nbFaites) : '')));
  }
  const L = G.legende;
  const legende = h('div.legende-mois',
    ...['bloc', 'voie', 'maison', 'course'].map(a => h('span', h('span.point', { class: `${a} fait` }), nomAct(a))),
    h('span', h('span.point.prevu'), L.prevue), h('span', h('span.point.saute'), L.sautee),
    h('span', h('span.carre-habituel'), L.habituel), h('span', picto('M5 21V4h11l-2 4 2 4H5', { taille: 11, plein: true, trait: 1.5 }), L.jalon),
    h('span', h('b', '2/3'), L.faitesPrevues));
  const choisies = d.lignesEntre(etat.jour, etat.jour + JOUR);
  const passe = etat.jour < auj.getTime() + JOUR;
  return [
    h('div.tete-mois',
      h('button.btn.petit-btn.fleche-nav', { 'aria-label': G.moisPrec, on: { click: () => { etat.mois--; etat.jour = 0; ici(); } } }, '‹'),
      h('b', date(debut, { month: 'long', year: 'numeric' })),
      h('button.btn.tonal.petit-btn', { on: { click: () => { etat.mois = 0; etat.jour = 0; ici(); } } }, G.aujourdhui),
      h('button.btn.petit-btn.fleche-nav', { 'aria-label': G.moisSuiv, on: { click: () => { etat.mois++; etat.jour = 0; ici(); } } }, '›')),
    h('section.carte.cal-mois',
      legende,
      h('div.ligne-cal.entete-cal', h('span'), ...T.aujourdhui.jours.map((x, i) => h('span', { class: habituels[i] ? 'habituel' : '' }, x)), h('span')),
      ...lignes,
      h('span.petit', aDeplacer ? G.toucheArrivee : G.appuiLong)),
    h('span.etiquette', date(etat.jour, { weekday: 'long', day: 'numeric', month: 'long' })),
    ...(choisies.length ? choisies : [h('div.carte', h('span.petit', G.jourVide),
      h('button.btn.tonal', { on: { click: () => passe ? nouvelleSeancePassee(racine, ici) : editeurPrevue(racine, ici, null, id => seancePassee(racine, id, ici)) } }, passe ? T.journal.plusSeancePassee : T.plan.plusPrevue))])
  ];
}

/**
 * Fiche d'une séance prévue (Q61, Q63) : en-tête à la couleur de l'activité,
 * Consigne · Étapes · Fil rouge ; ⋯ Modifier · Déplacer · Supprimer.
 * @param {HTMLElement} racine @param {string} id @param {() => void} retour
 */
export function fichePrevue(racine, id, retour) {
  const p = coffre.trouver(id);
  if (!p) { retour(); return; }
  const ici = () => fichePrevue(racine, id, retour);
  const act = String(lire(p, 'activite', 'bloc'));
  const jour = Number(lire(p, 'jour', 0));
  const salle = coffre.trouver(String(lire(p, 'salle', '')));
  const b = blocDeLaSemaine(lundi(jour));
  const st = statut(p, coffre.liste('seance').filter(s => s.carnet === monCarnet()));
  const etapes = etapesDe(p);
  const cycle = lire(p, 'cycle', '') ? coffre.trouver(String(lire(p, 'cycle', ''))) : undefined;
  const fil = cycle ? String(lire(cycle, 'filRouge', '')) : '';
  const dureeH = dureeHabituelle(coffre.liste('seance').filter(s => s.carnet === monCarnet()), act);
  const options = () => panneau(G.prevue, fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); editeurPrevue(racine, ici, p, sid => seancePassee(racine, sid, ici)); } } }, h('span.lib', G.modifier), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); deplacer(p, ici); } } }, h('span.lib', G.deplacer, h('span.petit', G.deplacerAide)), h('span.val', '›')),
    // Q156 : le coach écrit un mot sur la séance prévue de son grimpeur
    peutEcrire() && h('button.ligne', { on: { click: () => { fermer(); ecrireMot(p, ici); } } }, h('span.lib', motDe(p) ? T.motCoach.modifier : T.motCoach.plus), h('span.val', '›')),
    // Q158 : copier vers une autre date ; marquer sautée (raison facultative)
    h('button.ligne', { on: { click: () => { fermer(); copier(p, ici); } } }, h('span.lib', G.copier, h('span.petit', G.copierAide)), h('span.val', '›')),
    st !== 'faite' && st !== 'en-cours' && h('button.ligne', { on: { click: () => { fermer(); if (lire(p, 'sautee', false)) { changer(p, { sautee: false, raisonSaut: '' }).then(ici); } else marquerSautee(p, ici); } } },
      h('span.lib', lire(p, 'sautee', false) ? G.plusSautee : G.marquerSautee), h('span.val', '›')),
    h('button.ligne', { on: { click: async () => { fermer(); const r = await supprimer([p]); retour(); message(T.plan.supprimee, { annuler: async () => { await r(); retour(); } }); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, G.supprimer)))]);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', G.prevue), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('section.entete-act', { class: act },
        h('span.ligne-titre', h('span.pilule-claire', nomAct(act)), h('span.petit', [date(jour, { weekday: 'short', day: 'numeric', month: 'short' }), salle ? String(lire(salle, 'nom', '')) : ''].filter(Boolean).join(' · '))),
        h('b.titre-act', String(lire(p, 'titre', '')) || nomAct(act)),
        b && h('span.petit', `${G.semaineDuBloc(b.n, b.k, b.s)}${b.phase ? ' · ' + phaseNom(b.phase) : ''}`),
        dureeH && h('span.petit', G.dureeHabituelle(hm(dureeH))),
        lire(p, 'sautee', false) && h('span.petit', G.sauteeCar(String(lire(p, 'raisonSaut', '')))),
        (st === 'aujourdhui') && h('b', { style: 'font-size:13px' }, G.pourCommencer)),
      carteMot(p),
      lire(p, 'consigne', '') && h('section.carte', h('b', G.consigne), h('span', { style: 'font-size:14px;line-height:1.45' }, String(lire(p, 'consigne', '')))),
      h('section.carte', { style: 'gap:0' }, h('b', { style: 'margin-bottom:4px' }, G.etapes),
        ...(etapes.length ? etapes.map((e, i) => {
          const f = fichesCitees(e)[0];
          return f ? h('button.ligne', { style: 'padding:8px 0', on: { click: () => ecranFiche(racine, f, ici) } }, h('span.lib', e), h('span.val', '›'))
            : h('div.ligne', { style: `padding:8px 0;${i ? '' : 'border:none'}` }, h('span.lib', e));
        }) : [h('span.petit', G.sansEtape)])),
      fil && h('section.carte', h('b', G.filRouge), h('span', { style: 'font-size:14px' }, fil)),
      // Q159 : plan B sans partenaire (séance de voie)
      lire(p, 'planB', '') && h('section.carte', h('b', T.cycle.planB), h('span', { style: 'font-size:14px;line-height:1.45' }, String(lire(p, 'planB', '')))))));
}

/** Q158 : copier une séance prévue vers une autre date (une nouvelle séance prévue, la même). @param {Element} p @param {() => void} apres */
function copier(p, apres) {
  const jour = Number(lire(p, 'jour', 0));
  panneau(G.copier, fermer => {
    const c = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: new Date(jour - new Date(jour).getTimezoneOffset() * 60000).toISOString().slice(0, 10) }));
    return [h('span.petit', G.copierAide), h('label.champ', T.plan.jour, c),
      h('button.btn.principal', { on: { click: async () => {
        if (!c.value) return;
        const [a, m, j] = c.value.split('-').map(Number);
        const d = new Date(jour); const n = new Date(a, m - 1, j, d.getHours(), d.getMinutes());
        const valeurs = Object.fromEntries(Object.entries(p.champs).filter(([k]) => !['supprime', 'sautee', 'raisonSaut', 'jour'].includes(k)).map(([k, x]) => [k, /** @type {any} */ (x).v]));
        await ajouter('prevue', { ...valeurs, jour: n.getTime() }); fermer(); message(G.copiee); apres();
      } } }, G.copierBtn)];
  });
}
/** Q158 : marquer une séance prévue sautée, avec une raison facultative. @param {Element} p @param {() => void} apres */
function marquerSautee(p, apres) {
  panneau(G.marquerSautee, fermer => [h('span.petit', G.raisonAide), h('div.lignes',
    ...[...G.raisons, ''].map(r => h('button.ligne', { on: { click: async () => { await changer(p, { sautee: true, raisonSaut: r }); fermer(); message(G.sauteeOk); apres(); } } }, h('span.lib', r || G.sansRaison), h('span.val', '›'))))]);
}

/** Q63 : déplacer une séance prévue à un autre jour (seule cette séance bouge). @param {Element} p @param {() => void} apres */
function deplacer(p, apres) {
  const jour = Number(lire(p, 'jour', 0));
  panneau(G.deplacer, fermer => {
    const c = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: new Date(jour - new Date(jour).getTimezoneOffset() * 60000).toISOString().slice(0, 10) }));
    return [h('span.petit', G.deplacerAide), h('label.champ', T.plan.jour, c),
      h('button.btn.principal', { on: { click: async () => {
        if (!c.value) return;
        const [a, m, j] = c.value.split('-').map(Number);
        const d = new Date(jour); const n = new Date(a, m - 1, j, d.getHours(), d.getMinutes());
        await changer(p, { jour: n.getTime() }); fermer(); message(G.deplacee); apres();
      } } }, T.enregistrer)];
  });
}

/**
 * Fiche du bloc (Q50, Q51, Q66) : en-tête ocre, puis Objectif du bloc · Phases ·
 * Jours · Fil rouge · Séances ; ⋯ Modifier · Enregistrer comme modèle · Terminer · Supprimer.
 * @param {HTMLElement} racine @param {string} id @param {() => void} retour
 */
export function ficheDuBloc(racine, id, retour) {
  const c = coffre.trouver(id);
  if (!c) { retour(); return; }
  const ici = () => ficheDuBloc(racine, id, retour);
  const toutes = coffre.liste('seance').filter(s => s.carnet === monCarnet());
  const pr = prevuesDuCycle(c).filter(p => !lire(p, 'supprime', false));
  const e = etatCycle(c, pr, p => statut(p, toutes));
  const debut = Number(lire(c, 'debut', 0));
  /** @type {import('../noyau/plan.js').Critere[]} */
  const feux = lire(c, 'feux', []);
  const mesPassages = coffre.liste('passage').filter(p => p.carnet === monCarnet());
  const av = feux.map(f => avancementCritere(f, mesPassages, coffre.trouver));
  const o = objectifActif();
  const jalon = o ? etatJalons(jalonsDe(o), mesPassages, coffre.trouver).find(x => x.enCours) : undefined;
  /** @type {Record<string, string>} */
  const jours = lire(c, 'jours', {});
  const C = T.cycle;
  const options = () => panneau(nomBloc(c, genreBloc(c)), fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); assistant(racine, ici, ici, c); } } }, h('span.lib', G.modifierBloc, h('span.petit', G.modifierBlocAide)), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); enregistrerModele(c, ici); } } }, h('span.lib', C.enregistrerModele), h('span.val', '›')),
    !e.fini && h('button.ligne', { on: { click: async () => {
      fermer();
      const auj = Date.now();
      for (const p of pr) if (Number(lire(p, 'jour', 0)) >= new Date().setHours(0, 0, 0, 0) && statut(p, toutes) !== 'faite' && statut(p, toutes) !== 'en-cours') await changer(p, { supprime: true });
      await changer(c, { semaines: Math.max(1, e.semaine + 1), termineLe: auj });
      message(G.termine); ici();
    } } }, h('span.lib', G.terminerMaintenant, h('span.petit', G.terminerAide)), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); panneau(C.supprimer, f2 => [h('p', { style: 'margin:0;line-height:1.45' }, C.supprimerAide),
      h('button.btn.danger', { on: { click: async () => {
        const r = await supprimer([...pr.filter(p => statut(p, toutes) !== 'faite'), c]); f2(); retour(); message(C.supprime, { annuler: async () => { await r(); retour(); } });
      } } }, C.supprimer)]); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, C.supprimer)))]);
  const parSem = Array.from({ length: e.semaines }, (_, k) => {
    const l = lundi(debut) + k * 7 * JOUR;
    const duL = pr.filter(p => lundi(Number(lire(p, 'jour', 0))) === lundi(l + JOUR));
    return G.parSemaine(k + 1, duL.filter(p => statut(p, toutes) === 'faite').length, duL.length);
  });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', G.blocs.replace(/s$/, '')), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('section.carte-ocre.carte-bloc',
        h('b.titre-ocre', { style: 'font-size:22px' }, nomBloc(c, genreBloc(c))),
        h('span.petit', `${date(debut, { day: 'numeric', month: 'short' })} → ${date(finDe(c) - JOUR, { day: 'numeric', month: 'short' })} · S${e.semaine + 1}/${e.semaines} · ${e.avant ? G.aVenirBloc : e.fini ? G.fini : G.enCoursBloc}`),
        h('span', { style: 'display:flex;align-items:center;gap:8px' }, h('span.jauge-blanche', { style: 'flex:1' }, h('span', { style: `width:${e.total ? Math.round(e.faites / e.total * 100) : 0}%` })), h('b', { style: 'font-size:13px' }, G.seancesSur(e.faites, e.total)))),
      carteT('var(--prog)', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', G.objectifBloc, feux.length ? G.feuxVerts(av.filter(a => a.atteint).length, feux.length) : '',
        o && h('span.petit', G.rappelObjectif(String(lire(o, 'titre', '')), jalon ? String(lire(jalon.jalon, 'titre', '')) : '')),
        ...(feux.length ? feux.map((f, i) => h('div.feu', h('span.rond', { class: av[i].atteint ? 'ok' : '' }), h('span', { style: 'flex:1;font-size:14px' }, T.objectif.critere(f.cote, f.blocs, f.discipline, '')), h('b', { style: 'font-size:13px' }, av[i].atteint ? '✓' : T.objectif.avance(av[i].blocs, av[i].requis))))
          : [h('span.petit', G.aucunFeu)]), infoCalcul('feux')),
      carteT('var(--rubrique)', PICTOS.seances, G.phases, `${e.semaines} sem.`,
        h('div.bande-phases', ...e.phases.map((p, w) => h('span.phase', { class: `${p}${!e.avant && !e.fini && w === e.semaine ? ' en-cours' : ''}`, 'aria-label': `S${w + 1} : ${phaseNom(p)}` }, `S${w + 1}`)))),
      carteT('var(--rubrique)', 'M4 5h16v15H4zM4 10h16M8 14h2M12 14h2M16 14h2', G.jours, G.semaineType,
        h('div.jours-bloc', ...C.joursNoms.map((nom, j) => jours[String(j)] ? h('span.jour-bloc', h('span.petit', nom.slice(0, 3)), pilule(jours[String(j)])) : null))),
      carteT('var(--prog)', 'M4 4h5v16H4zM10 4h5v16h-5zM16 5l4 1-3 14-4-1z', G.filRouge, String(lire(c, 'filRouge', '')),
        h('span', { style: 'font-size:14px' }, String(lire(c, 'filRouge', '')) || G.aucunFil)),
      carteT('var(--rubrique)', 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M10 2h4', G.seancesTitre, G.seancesSur(e.faites, e.total),
        h('span', { style: 'font-size:14px;line-height:1.5' }, parSem.join(' · '))))));
}

/** Modèles (Q64) : une carte par modèle → « Construire un bloc » rempli ; ⋯ renommer, supprimer. @param {HTMLElement} racine @param {() => void} retour */
export function ecranModeles(racine, retour) {
  const ici = () => ecranModeles(racine, retour);
  const ms = coffre.liste('modele').filter(m => m.carnet === monCarnet());
  /** @param {Element} m */
  const options = (m) => panneau(String(lire(m, 'nom', '')), fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); panneau(G.renommer, f2 => {
      const c = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', value: String(lire(m, 'nom', '')), maxlength: 60 }));
      return [h('label.champ', T.cycle.nomModele, c), h('button.btn.principal', { on: { click: async () => { await changer(m, { nom: c.value.trim() || String(lire(m, 'nom', '')) }); f2(); ici(); } } }, T.enregistrer)];
    }); } } }, h('span.lib', G.renommer), h('span.val', '›')),
    h('button.ligne', { on: { click: async () => { fermer(); const r = await supprimer([m]); ici(); message(G.modeleSupprime, { annuler: async () => { await r(); ici(); } }); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, G.supprimerModele)))]);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', G.modeles)),
    h('div.contenu',
      ms.length === 0 && h('div.vide', h('span', G.aucunModele)),
      ...ms.map(m => {
        /** @type {string[]} */
        const ph = lire(m, 'phases', []);
        /** @type {Record<string, string>} */
        const js = lire(m, 'jours', {});
        return h('section.carte.carte-modele',
          h('div.ligne-titre', h('button.lien-carte', { on: { click: () => assistant(racine, ici, retour, undefined, m) } }, h('b', String(lire(m, 'nom', '')))), h('button.icone', { 'aria-label': T.options, on: { click: () => options(m) } }, '⋯')),
          h('span.petit', [G.semainesModele(Number(lire(m, 'semaines', 8))), ...T.cycle.joursNoms.map((n, j) => js[String(j)] ? `${n.slice(0, 3)} ${nomAct(js[String(j)]).toLowerCase()}` : '').filter(Boolean)].join(' · ')),
          h('div.bande-phases.mini', ...ph.map(p => h('span.phase', { class: p }))));
      }))));
}

/** La douleur d'hier, redemandée sur une ligne (8/12/2026). @param {() => void} revenir */
function ligneDouleurHier(revenir) {
  const A = T.aujourdhui;
  const moi = monCarnet();
  const minuit = new Date(); minuit.setHours(0, 0, 0, 0);
  const douleurs = coffre.liste('douleur').filter(d => d.carnet === moi);
  const suivies = new Set(douleurs.map(d => String(lire(d, 'suiviDe', ''))));
  const hier = douleurs.find(d => { const t = Number(lire(d, 'heure', 0)); return t >= minuit.getTime() - JOUR && t < minuit.getTime() && !suivies.has(d.id) && !lire(d, 'suiviDe', ''); });
  if (!hier) return null;
  const zone = T.seance.zones[/** @type {keyof typeof T.seance.zones} */ (lire(hier, 'zone', 'autre'))];
  const cote = String(lire(hier, 'cote', '')) === 'deux' ? '' : ` ${T.seance.cotes[/** @type {keyof typeof T.seance.cotes} */ (lire(hier, 'cote', 'gauche'))].toLowerCase()}`;
  /** @param {number} i @param {boolean} passee */
  const repondre = async (i, passee) => { await ajouter('douleur', { suiviDe: hier.id, zone: lire(hier, 'zone', ''), cote: lire(hier, 'cote', ''), intensite: i, passee, heure: Date.now(), seance: '' }); revenir(); };
  return h('div.rappel.rappel-douleur', { style: 'padding:12px;gap:10px' },
    h('div', { style: 'display:flex;align-items:center;gap:8px' }, picto(PICTOS.douleur, { taille: 18, trait: 2.6 }), h('b', { style: 'flex:1' }, A.encoreMal(zone + cote)), h('span.petit', A.hier(Number(lire(hier, 'intensite', 0))))),
    h('div.boites', { role: 'group', 'aria-label': A.encoreMal(zone + cote), style: 'grid-template-columns:repeat(11,1fr);gap:3px' }, ...Array.from({ length: 11 }, (_, i) => h('button.boite', { style: 'padding:0;min-height:44px;font-size:13px', on: { click: () => repondre(i, false) } }, String(i)))),
    h('button.btn.moyen', { on: { click: () => repondre(0, true) } }, A.passee));
}
