// Coach et suivi (v0.6, D4, Q35 à Q37) : carnets des grimpeurs, bandeau,
// lien par 4 mots, envois chiffrés, interrupteurs santé, fin de suivi, mineurs.

import { h, afficher, panneau, message, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import * as fichiers from '../adaptateurs/fichiers.js';
import { ajouterChezMoi, changer, monCarnet, proprietaire, choisirCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { nouvelId } from '../noyau/ids.js';
import { grandeTuile, section, ICO } from './tuiles.js';
import { sectionsInfos, resumePersonne, ligne as ligneInfo, ligneLue, saisir } from './infos.js';
import { nomCourt } from '../noyau/personne.js';
import { etatJalons } from '../noyau/plan.js';
import { creerIdentite, fiche, lireFiche, quatreMots, chiffrerEnvoi, lireEnvoi, dechiffrerEnvoi, aEnvoyer, aAccepter } from '../noyau/echange.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {import('../noyau/echange.js').Fiche} Fiche */
/** @typedef {import('../noyau/echange.js').Identite} Identite */
/** @typedef {import('../noyau/echange.js').Sante} Sante */

const K = T.coach;
const date = (/** @type {number} */ t) => new Date(t).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' });

/** @param {string} c */
const profilDe = (c) => coffre.liste('profil').find(p => p.carnet === c);
export const estCoach = () => { const p = profilDe(proprietaire()); return p ? lire(p, 'coach', /** @type {boolean} */ (false)) === true : false; };
export const grimpeurs = () => coffre.liste('grimpeur').filter(g => g.carnet === proprietaire())
  .sort((a, b) => String(lire(a, 'prenom', '')).localeCompare(String(lire(b, 'prenom', '')), 'fr'));
export const liens = () => coffre.liste('lien').filter(l => l.carnet === proprietaire() && !lire(l, 'fin', false));
/** @param {string} c */
const lienVers = (c) => liens().find(l => lire(l, 'carnetAutre', '') === c);
/** @param {string} c */
export const grimpeurDe = (c) => grimpeurs().find(g => lire(g, 'carnetId', '') === c);
/** Prénom affiché d'un carnet. @param {string} c */
export const nomDuCarnet = (c) => c === proprietaire() ? K.monCarnet : String(lire(grimpeurDe(c) ?? /** @type {any} */ ({ champs: {} }), 'prenom', '?'));
const initiale = (/** @type {string} */ p) => (p.trim()[0] ?? '?').toUpperCase();

/** L'identité de ce téléphone (créée au premier besoin, gardée dans le coffre : Q36). */
async function identite() {
  // la plus ancienne : après une restauration, celle de la sauvegarde (Q36) garde les liens
  const i = coffre.liste('identite').filter(x => x.carnet === proprietaire()).sort((a, b) => a.id.localeCompare(b.id))[0];
  if (i) return /** @type {Identite} */ (lire(i, 'cles'));
  const cles = await creerIdentite();
  await ajouterChezMoi('identite', { cles });
  return cles;
}

/** Pastille d'un grimpeur : initiale cerclée de sa couleur (D11). @param {Element|undefined} g @param {boolean} [plein] */
export function pastille(g, plein = false) {
  const n = g ? Number(lire(g, 'couleur', 0)) % 8 : -1;
  // retour de Red (14/12) : « Mon carnet » montrait « • » au lieu de son initiale
  return h('span.initiale', { class: `${n < 0 ? 'moi' : 'g' + n}${plein ? ' pleine' : ''}`, 'aria-hidden': 'true' }, g ? initiale(String(lire(g, 'prenom', ''))) : (monPrenom() ? initiale(monPrenom()) : '•'));
}

/** Prénom du propriétaire du téléphone. */
function monPrenom() { const p = coffre.liste('profil').find(x => x.carnet === proprietaire()); return p ? String(lire(p, 'prenom', '')) : ''; }

/**
 * Carnet d'un grimpeur ouvert par le coach (0.6.6, Q142 à Q147) : on y entre seulement
 * par la page du grimpeur ; la barre du bas et ▶ ramènent au carnet du coach (Q143).
 * @type {{carnet: string, page: () => void}|null}
 */
let vue = null;
/** Le carnet du grimpeur que le coach regarde, s'il y en a un. */
export function carnetVu() { return vue && vue.carnet === monCarnet() && monCarnet() !== proprietaire() ? vue : null; }
/** Revenir à son propre carnet. */
export function quitterCarnet() { vue = null; choisirCarnet(proprietaire()); }
/** Le carnet regardé appartient-il à un grimpeur sans l'app (Q145) ? */
export function carnetSansApp() { const v = carnetVu(); return !!v && !lienVers(v.carnet); }

/**
 * En-tête de Programme et d'Évolution. Dans le carnet d'un grimpeur : barre à sa couleur,
 * « ‹ » vers sa page, « Programme de Léa ». Sinon, le titre seul (le choix de carnet en haut
 * à gauche est retiré, Q142).
 * @param {HTMLElement} racine @param {() => void} revenir @param {string} titre @param {(() => void)|null} [menu]
 */
export function enteteCarnet(racine, revenir, titre, menu) {
  void racine; void revenir;
  const v = carnetVu();
  const g = v ? grimpeurDe(v.carnet) : undefined;
  if (v && g) return h('header.entete', { class: `groupe g${Number(lire(g, 'couleur', 0)) % 8}` },
    h('button.icone', { 'aria-label': K.retourPage(String(lire(g, 'prenom', ''))), on: { click: v.page } }, '‹'),
    h('div.titre-entete', h('h1.grand', K.titreDe(titre, String(lire(g, 'prenom', ''))))),
    menu ? h('button.icone', { 'aria-label': T.options, on: { click: menu } }, '⋯') : h('span.icone-vide'));
  return h('header.entete', h('div.titre-entete', h('h1.grand', titre)), menu ? h('button.icone', { 'aria-label': T.options, on: { click: menu } }, '⋯') : null);
}

/**
 * Mes grimpeurs.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function ecranGrimpeurs(racine, retour) {
  const ici = () => ecranGrimpeurs(racine, retour);
  const gs = grimpeurs();
  const derniereSeance = (/** @type {string} */ c) => coffre.liste('seance').filter(x => x.carnet === c && lire(x, 'fin', 0)).reduce((m, x) => Math.max(m, Number(lire(x, 'debut', 0))), 0);
  const options = () => panneau(K.mesGrimpeurs, fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); nouveauGrimpeur(racine, ici); } } }, h('span.lib', K.plusGrimpeur, h('span.petit', K.plusGrimpeurAide)), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); ecranRelier(racine, ici, {}); } } }, h('span.lib', K.relierGrimpeur), h('span.val', '›')))]);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', K.mesGrimpeurs), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      gs.length === 0 && h('div.vide', h('strong', K.aucunGrimpeur), h('span', K.aucunGrimpeurAide)),
      // Q166 : « Aujourd'hui de mes grimpeurs »
      gs.length > 0 && aujourdhuiGrimpeurs(racine, gs, ici),
      // Q115 : une carte pleine à la couleur du grimpeur (H4)
      ...gs.map(g => {
        const c = String(lire(g, 'carnetId', ''));
        const l = lienVers(c);
        const etatLien = l ? K.relieRecu(lire(l, 'dernierRecu', 0) ? K.ilYaJours(Math.floor((Date.now() - Number(lire(l, 'dernierRecu', 0))) / 86_400_000)) : K.rienRecuCourt) : lire(g, 'lienPrevu', false) ? K.aRelier : K.sansAppCourt;
        const ds = derniereSeance(c);
        // 0.6.6 (Q142) : toute la carte ouvre la page du grimpeur
        // Q165 : douleur récente (si partagée) et jalon en cours sur la carte
        const dl = douleurRecente(c);
        const jl = jalonEnCours(c);
        // R11 (0.7.1) : plus d'initiale ; « Léa B. », puis âge, années d'escalade, niveau ; puis l'état du lien
        const vg = (/** @type {string} */ k, /** @type {any} */ d = '') => lire(g, k, d);
        const rp = resumePersonne(vg);
        return h('button.carte-personne', { class: `p${Number(lire(g, 'couleur', 0)) % 8}`, 'aria-label': `${String(lire(g, 'prenom', ''))} : ${K.ouvrirPage}`, on: { click: () => pageGrimpeur(racine, g.id, ici) } },
          h('span.corps', h('b.nom-personne', nomCourt(String(lire(g, 'prenom', '')), String(lire(g, 'nom', '')))),
            [rp.age !== null ? T.infos.ans(rp.age) : '', rp.ans !== null ? T.infos.ansEscalade(rp.ans) : '', rp.niveau].filter(Boolean).length > 0 && h('span', [rp.age !== null ? T.infos.ans(rp.age) : '', rp.ans !== null ? T.infos.ansEscalade(rp.ans) : '', rp.niveau].filter(Boolean).join(' · ')),
            h('b.etat-personne', [etatLien, ds ? K.derniereSeance(date(ds)) : K.aucuneSeance].join(' · ')),
            jl && h('span', K.jalonCarte(jl)), dl && h('b.douleur-carte', K.douleurCarte(dl.zone, dl.i))),
          h('span.fleche', '›'));
      }))));
}

/** Q165 : la douleur la plus récente d'un carnet (7 jours ; seulement ce qui a été partagé). @param {string} c */
function douleurRecente(c) {
  const d = coffre.liste('douleur').filter(x => x.carnet === c && !lire(x, 'suiviDe', '') && Date.now() - Number(lire(x, 'heure', 0)) < 7 * 86_400_000)
    .sort((a, b) => Number(lire(b, 'heure', 0)) - Number(lire(a, 'heure', 0)))[0];
  return d ? { zone: T.seance.zones[/** @type {keyof typeof T.seance.zones} */ (lire(d, 'zone', 'autre'))] ?? '', i: Number(lire(d, 'intensite', 0)) } : null;
}
/** Q165 : le titre du jalon en cours d'un carnet. @param {string} c */
function jalonEnCours(c) {
  const o = coffre.liste('objectif').filter(x => x.carnet === c && lire(x, 'actif', true)).sort((a, b) => Number(lire(b, 'echeance', 0)) - Number(lire(a, 'echeance', 0)))[0];
  if (!o) return '';
  const js = coffre.liste('jalon').filter(j => lire(j, 'objectif') === o.id);
  const e = etatJalons(js, coffre.liste('passage').filter(p => p.carnet === c), coffre.trouver).find(x => x.enCours);
  return e ? String(lire(e.jalon, 'titre', '')) : '';
}

/**
 * Q166 : « Aujourd'hui de mes grimpeurs » en tête de Mes grimpeurs : qui grimpe aujourd'hui,
 * douleurs partagées récentes, bilans de groupe à compléter, envois en attente. Une ligne mène à la page.
 * @param {HTMLElement} racine @param {Element[]} gs @param {() => void} ici
 */
function aujourdhuiGrimpeurs(racine, gs, ici) {
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  /** @type {HTMLElement[]} */
  const lignes = [];
  for (const g of gs) {
    const c = String(lire(g, 'carnetId', ''));
    const prenom = String(lire(g, 'prenom', ''));
    const page = () => pageGrimpeur(racine, g.id, ici);
    const ligne = (/** @type {string} */ t) => lignes.push(h('button.ligne', { on: { click: page } }, pastille(g), h('span.lib', t), h('span.val', '›')));
    const prevues = coffre.liste('prevue').filter(p => p.carnet === c && Number(lire(p, 'jour', 0)) === auj.getTime() && !lire(p, 'sautee', false));
    if (prevues.length) ligne(K.grimpeAujourdhui(prenom, String(lire(prevues[0], 'titre', '')) || T.seance.activites[/** @type {'bloc'} */ (String(lire(prevues[0], 'activite', 'bloc')))]));
    const dl = douleurRecente(c);
    if (dl && dl.i >= 4) ligne(K.douleurCarte(dl.zone, dl.i) + ' · ' + prenom);
    if (coffre.liste('seance').some(s => s.carnet === c && lire(s, 'groupe', '') && lire(s, 'fin', 0) && !lire(s, 'bilanFait', false))) ligne(K.bilanAFaire(prenom));
    const l = lienVers(c);
    const dernierEnvoi = l ? Number(lire(l, 'dernierEnvoi', 0)) : 0;
    if (l && coffre.tous().some(e => e.carnet === c && e.type !== 'seance' && e.type !== 'passage' && Object.values(e.champs).some(x => /** @type {any} */ (x).t > dernierEnvoi))) ligne(K.envoiAttente(prenom));
  }
  return h('section.carte', { style: 'gap:0' }, h('b', { style: 'margin-bottom:4px' }, K.aujourdhuiGrimpeurs),
    ...(lignes.length ? lignes : [h('span.petit', K.rienAujourdhui)]));
}

/**
 * Champs « mineur » et accord d'un parent (D4).
 * @param {{mineur: boolean, parent: string, accord: string}} etat
 */
function champsMineur(etat) {
  const zone = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
  const dessiner = () => zone.replaceChildren(
    h('button.carte-lien', { role: 'switch', 'aria-checked': String(etat.mineur), on: { click: () => { etat.mineur = !etat.mineur; dessiner(); } } },
      h('span.corps', { style: 'gap:2px' }, h('b', K.estMineur), h('span.petit', K.estMineurAide)),
      h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(etat.mineur) })),
    ...(etat.mineur ? [
      h('label.champ', K.parent, h('input', { type: 'text', maxlength: 60, value: etat.parent, on: { input: (/** @type {Event} */ e) => { etat.parent = /** @type {HTMLInputElement} */ (e.target).value; } } })),
      h('label.champ', K.accordLe, h('input.texte', { type: 'date', value: etat.accord, on: { change: (/** @type {Event} */ e) => { etat.accord = /** @type {HTMLInputElement} */ (e.target).value; } } }))
    ] : []));
  dessiner();
  return zone;
}
const aujourdhuiIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * Nouveau carnet de grimpeur (avec ou sans l'app : Q37).
 * @param {HTMLElement} racine @param {() => void} retour
 */
function nouveauGrimpeur(racine, retour) {
  const etat = { prenom: '', mineur: false, parent: '', accord: aujourdhuiIso() };
  const err = h('p.erreur', { role: 'alert' });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', K.nouveauGrimpeur)),
    h('div.contenu',
      h('label.champ', K.prenom, h('input', { type: 'text', maxlength: 40, on: { input: (/** @type {Event} */ e) => { etat.prenom = /** @type {HTMLInputElement} */ (e.target).value; } } })),
      champsMineur(etat),
      h('p.aide', K.nouveauAide), err),
    h('div.bas', h('button.btn.principal', { on: { click: async () => {
      if (!etat.prenom.trim()) { err.textContent = K.prenomManque; return; }
      if (etat.mineur && (!etat.parent.trim() || !etat.accord)) { err.textContent = K.accordManque; return; }
      await ajouterChezMoi('grimpeur', { carnetId: nouvelId(), prenom: etat.prenom.trim(), couleur: grimpeurs().length % 8, mineur: etat.mineur,
        accordParent: etat.mineur ? { nom: etat.parent.trim(), date: etat.accord } : null });
      message(K.cree(etat.prenom.trim())); retour();
    } } }, K.creer))));
}

/**
 * Page d'un grimpeur (0.6.6, Q142 = A) : en-tête à sa couleur, deux gros boutons Programme et
 * Évolution (seul accès à son carnet), lien et envoi, ce qu'il partage ; ⋯ Modifier, Retirer.
 * @param {HTMLElement} racine @param {string} id @param {() => void} retour
 */
export function pageGrimpeur(racine, id, retour) {
  const g = coffre.trouver(id);
  if (!g) { quitterCarnet(); retour(); return; }
  const revenir = () => { quitterCarnet(); retour(); };
  const ici = () => pageGrimpeur(racine, id, retour);
  quitterCarnet();
  const c = String(lire(g, 'carnetId', ''));
  const l = lienVers(c);
  const prenom = String(lire(g, 'prenom', ''));
  const accord = /** @type {{nom: string, date: string}|null} */ (lire(g, 'accordParent', null));
  /** @type {Sante|undefined} */
  const s = l ? lire(l, 'santeRecue', undefined) : undefined;
  const ligne = (/** @type {string} */ lib, /** @type {string} */ val) => h('div.ligne', h('span.lib', lib), h('span.val', val));
  const options = () => panneau(prenom, fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); modifierGrimpeur(g, ici); } } }, h('span.lib', K.modifier, h('span.petit', K.prenomCouleur)), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); panneau(K.retirer, f2 => [h('p', { style: 'margin:0;line-height:1.45' }, K.retirerAide(prenom)),
      h('button.btn.danger', { on: { click: async () => { await retirerCarnet(c); f2(); message(K.retire(prenom)); revenir(); } } }, K.retirerOui)]); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, K.retirer)))]);
  // résumés des deux boutons
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  const lun = new Date(auj); lun.setDate(lun.getDate() - ((lun.getDay() + 6) % 7));
  const aVenir = coffre.liste('prevue').filter(p => p.carnet === c && Number(lire(p, 'jour', 0)) >= auj.getTime()).length;
  const cetteSemaine = coffre.liste('seance').filter(x => x.carnet === c && Number(lire(x, 'debut', 0)) >= lun.getTime()).length;
  const entrer = (/** @type {'programme'|'evolution'} */ o) => { vue = { carnet: c, page: ici }; choisirCarnet(c); (ouvrirCarnet ?? (() => {}))(o); };
  const gros = (/** @type {'programme'|'evolution'} */ o, /** @type {string} */ titre, /** @type {string} */ resume, /** @type {string} */ ico) =>
    h('button.gros-acces', { 'data-acces': o, on: { click: () => entrer(o) } },
      h('span.rond-acces', picto(ico, { taille: 20 })), h('b', titre), h('span.petit', resume), h('span.ouvrir', `${K.ouvrir} ›`));
  const sous = [l ? (lire(l, 'depuis', 0) ? K.relieDepuisLe(date(Number(lire(l, 'depuis', 0)))) : K.relie) : K.sansAppCourt,
    lire(g, 'mineur', false) && accord ? K.accordDe(accord.nom, accord.date) : ''].filter(Boolean).join(' · ');
  const vg = (/** @type {string} */ k, /** @type {any} */ d = '') => lire(g, k, d);
  const rp = resumePersonne(vg);
  void s; void ligne; void gros;
  // R12 (0.7.1) : même style que la salle — bandeau de l'app, carte à sa couleur, quatre tuiles
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: revenir } }, '‹'), h('h1', K.grimpeur), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('section.carte-personne.fiche-personne', { class: `p${Number(lire(g, 'couleur', 0)) % 8}` },
        h('span.corps', h('b.nom-personne', nomCourt(prenom, String(vg('nom', '')))),
          h('span', [rp.age !== null ? T.infos.ans(rp.age) : '', rp.ans !== null ? T.infos.ansEscalade(rp.ans) : '', rp.niveau].filter(Boolean).join(' · ') || K.infosAComplete),
          h('b.etat-personne', sous))),
      h('div.grille-tuiles',
        grandeTuile({ teinte: 'var(--rubrique)', ico: PICTOS.seances, titre: T.onglets.programme, grand: aVenir ? K.prevuesAVenir(aVenir) : K.rienDePrevu, sous: K.ouvrirSonProgramme, onclick: () => entrer('programme'), nom: 'programme' }),
        grandeTuile({ teinte: 'var(--rubrique)', ico: PICTOS.progres, titre: T.onglets.evolution, grand: K.seancesSemaine(cetteSemaine), sous: K.ouvrirSonEvolution, onclick: () => entrer('evolution'), nom: 'evolution' }),
        grandeTuile({ teinte: 'var(--rubrique)', ico: ICO.profil, titre: K.infos, grand: [rp.age !== null ? T.infos.ans(rp.age) : '', rp.ans !== null ? T.infos.ansCourt(rp.ans) : ''].filter(Boolean).join(' · ') || '—',
          sous: [rp.niveau, lire(g, 'mineur', false) ? K.mineurAccordCourt : ''].filter(Boolean).join(' · '), onclick: () => ecranInfosGrimpeur(racine, g.id, ici), nom: 'infos' }),
        grandeTuile({ teinte: 'var(--rubrique)', ico: ICO.reglages, titre: K.reglages, grand: l ? K.lienEtPartage : K.sansAppCourt,
          sous: l ? [`${T.seance.douleur.toLowerCase()} ${(/** @type {any} */ (s))?.douleurs ? K.oui : K.non}`, `${K.mesures.toLowerCase()} ${(/** @type {any} */ (s))?.mesures ? K.oui : K.non}`, `${K.notes.toLowerCase()} ${(/** @type {any} */ (s))?.notes ? K.oui : K.non}`].join(' · ') : K.relierExistant,
          onclick: () => ecranReglagesGrimpeur(racine, g.id, ici), nom: 'reglages' })))));
}

/**
 * Infos d'un grimpeur (R12) : tenues par le coach, sur sa fiche (registre du coach).
 * @param {HTMLElement} racine @param {string} id @param {() => void} retour
 */
function ecranInfosGrimpeur(racine, id, retour) {
  const g = coffre.trouver(id);
  if (!g) { retour(); return; }
  const ici = () => ecranInfosGrimpeur(racine, id, retour);
  const sauver = async (/** @type {Record<string, unknown>} */ x) => { await changer(g, x); ici(); };
  const accord = /** @type {{nom: string, date: string}|null} */ (lire(g, 'accordParent', null));
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', K.infosDe(String(lire(g, 'prenom', ''))))),
    h('div.contenu',
      ...sectionsInfos({ cle: `grimpeur:${id}`, v: (k, d = '') => lire(g, k, d), sauver, niveauModifiable: true, pourCoach: true }),
      section(`grimpeur:${id}:mineur`, K.mineur, lire(g, 'mineur', false) ? K.mineurAccordCourt : K.non, () => [
        h('button.ligne', { role: 'switch', 'aria-checked': String(!!lire(g, 'mineur', false)), on: { click: () => sauver({ mineur: !lire(g, 'mineur', false) }) } },
          h('span.lib', K.mineur), h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(!!lire(g, 'mineur', false)) })),
        lire(g, 'mineur', false) && ligneInfo(K.accordParent, accord ? K.accordDe(accord.nom, accord.date) : '—', () => saisir(K.accordParent, accord?.nom ?? '', x => sauver({ accordParent: { nom: x, date: accord?.date ?? aujourdhuiIso() } })))]))));
}

/**
 * Réglages du carnet d'un grimpeur (R12) : lien et envoi, ce qu'il partage, modifier, retirer.
 * @param {HTMLElement} racine @param {string} id @param {() => void} retour
 */
function ecranReglagesGrimpeur(racine, id, retour) {
  const g = coffre.trouver(id);
  if (!g) { retour(); return; }
  const ici = () => ecranReglagesGrimpeur(racine, id, retour);
  const c = String(lire(g, 'carnetId', ''));
  const l = lienVers(c);
  const prenom = String(lire(g, 'prenom', ''));
  /** @type {Sante|undefined} */
  const s = l ? lire(l, 'santeRecue', undefined) : undefined;
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', K.reglagesDe(prenom))),
    h('div.contenu',
      section(`reglages:${id}:lien`, K.lien, l ? K.relie : K.sansAppCourt, () => [
        l && ligneLue(K.dernierEnvoi, lire(l, 'dernierEnvoi', 0) ? date(Number(lire(l, 'dernierEnvoi', 0))) : '—'),
        l && ligneLue(K.dernierRecu, lire(l, 'dernierRecu', 0) ? date(Number(lire(l, 'dernierRecu', 0))) : '—'),
        l ? ligneInfo(K.envoyerA(prenom), '', () => preparerEnvoi(l, false, ici), K.envoyerAide)
          : ligneInfo(K.relierExistant, '', () => ecranRelier(racine, ici, { existant: g }), K.sansAppAide)]),
      l && section(`reglages:${id}:partage`, K.cequIlPartage, K.cestLuiQuiChoisit, () => [
        ligneLue(T.seance.douleur, (/** @type {any} */ (s))?.douleurs ? K.oui : K.non), ligneLue(K.mesures, (/** @type {any} */ (s))?.mesures ? K.oui : K.non), ligneLue(K.notes, (/** @type {any} */ (s))?.notes ? K.oui : K.non)]),
      section(`reglages:${id}:carnet`, K.carnet, '', () => [
        ligneInfo(K.modifier, K.prenomCouleur, () => modifierGrimpeur(g, ici)),
        h('button.ligne', { on: { click: () => panneau(K.retirer, f2 => [h('p', { style: 'margin:0;line-height:1.45' }, K.retirerAide(prenom)),
          h('button.btn.danger', { on: { click: async () => { await retirerCarnet(c); f2(); message(K.retire(prenom)); quitterCarnet(); retour(); } } }, K.retirerOui)]) } },
          h('span.lib', { style: 'color:var(--echec-texte)' }, K.retirer))]))));
}

/**
 * 0.7.2 : ouvre directement Évolution ou Programme d'un grimpeur (depuis le tableau du coach) ;
 * ‹ ramène à « page ».
 * @param {string} c @param {'programme'|'evolution'} o @param {() => void} page
 */
export function entrerCarnet(c, o, page) { vue = { carnet: c, page }; choisirCarnet(c); (ouvrirCarnet ?? (() => {}))(o); }

/** Ouvre la page du grimpeur d'un carnet (rappels du coach, Q116). @param {HTMLElement} racine @param {string} c @param {() => void} retour */
export function pageDuCarnet(racine, c, retour) {
  const g = grimpeurDe(c);
  if (g) pageGrimpeur(racine, g.id, retour);
}

/** Modifier le prénom et la couleur d'un grimpeur. @param {Element} g @param {() => void} apres */
function modifierGrimpeur(g, apres) {
  panneau(K.modifier, fermer => {
    const c = /** @type {HTMLInputElement} */ (h('input', { type: 'text', maxlength: 40, value: String(lire(g, 'prenom', '')) }));
    let coul = Number(lire(g, 'couleur', 0)) % 8;
    const zone = h('div.filtres');
    const dessiner = () => zone.replaceChildren(...Array.from({ length: 8 }, (_, i) => h('button.carte-personne.pastille-couleur', { class: `p${i}`, 'aria-pressed': String(i === coul), 'aria-label': `${K.couleur} ${i + 1}`, on: { click: () => { coul = i; dessiner(); } } }, i === coul ? '✓' : '')));
    dessiner();
    return [h('label.champ', K.prenom, c), h('span.etiquette', K.couleur), zone,
      h('button.btn.principal', { on: { click: async () => { await changer(g, { prenom: c.value.trim() || String(lire(g, 'prenom', '')), couleur: coul }); fermer(); apres(); } } }, T.enregistrer)];
  });
}

/** Ouvre Programme ou Évolution du carnet choisi (fixé par l'écran principal). @type {((o: 'programme'|'evolution') => void)|undefined} */
let ouvrirCarnet;
/** @param {(o: 'programme'|'evolution') => void} f */
export function quandOuvrirCarnet(f) { ouvrirCarnet = f; }

/** Retire le carnet d'un grimpeur du téléphone du coach (fin de suivi). @param {string} c */
async function retirerCarnet(c) {
  await coffre.retirer(coffre.tous().filter(e => e.carnet === c).map(e => e.id));
  for (const l of coffre.liste('lien').filter(x => x.carnet === proprietaire() && lire(x, 'carnetAutre', '') === c)) await changer(l, { fin: true });
  const g = grimpeurDe(c);
  if (g) await changer(g, { supprime: true });
  if (monCarnet() === c) quitterCarnet();
}

/**
 * Relier deux téléphones : envoyer sa fiche, ouvrir celle reçue, comparer 4 mots.
 * @param {HTMLElement} racine @param {() => void} retour
 * @param {{existant?: Element, recue?: Fiche}} o  existant : carnet sans app à relier (Q37)
 */
export function ecranRelier(racine, retour, o) {
  if (o.recue) { verifierMots(racine, retour, o.recue, o.existant); return; }
  const moi = estCoach() ? 'coach' : 'grimpeur';
  const ficheEnvoyee = lire(profilDe(proprietaire()) ?? /** @type {any} */ ({ champs: {} }), 'ficheEnvoyee', 0) > Date.now() - 7 * 86_400_000;
  const envoyerFiche = async () => {
    const p = profilDe(proprietaire());
    const prenom = p ? String(lire(p, 'prenom', '')) : '';
    const texte = fiche(await identite(), { role: moi, prenom, carnet: proprietaire() });
    panneau(K.fichePrete, fermer => [h('p', { style: 'margin:0;line-height:1.45' }, K.fichePreteAide),
      h('button.btn.principal', { on: { click: async () => { const r = await fichiers.partager(`GrimpRed-fiche-${prenom || 'lien'}.grimpred-lien`, texte); if (r !== 'annule') { const pp = profilDe(proprietaire()); if (pp) await changer(pp, { ficheEnvoyee: Date.now() }); fermer(); ecranRelier(racine, retour, o); message(K.ficheEnvoyee); } } } }, K.envoyer)]);
  };
  const ouvrirFiche = async () => {
    const f = await fichiers.choisirFichier();
    if (!f) return;
    const fi = lireFiche(f.texte);
    if (!fi) { message(K.pasUneFiche); return; }
    if (fi.role === moi) { message(moi === 'coach' ? K.ficheDeCoach : K.ficheDeGrimpeur); return; }
    if (fi.carnet === proprietaire()) { message(K.maPropreFiche); return; }
    verifierMots(racine, retour, fi, o.existant);
  };
  const etape = (/** @type {number} */ n, /** @type {string} */ titre, /** @type {string} */ aide, /** @type {boolean} */ fait, /** @type {HTMLElement} */ bouton) => h('section.etape-lien', { class: fait ? 'fait' : '' },
    h('span.num', fait ? '✓' : String(n)), h('div', { style: 'flex:1;display:flex;flex-direction:column;gap:6px' }, h('b', titre), h('span.petit', aide), bouton));
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', moi === 'coach' ? K.relierGrimpeur : K.relierCoach)),
    h('div.contenu',
      h('p', { style: 'margin:0;line-height:1.45' }, K.relierAide),
      etape(1, K.etape1, K.etape1Aide, ficheEnvoyee, h('button.btn.tonal', { on: { click: envoyerFiche } }, K.envoyerMaFiche)),
      etape(2, K.etape2, K.etape2Aide, false, h('button.btn.tonal', { on: { click: ouvrirFiche } }, K.ouvrirFiche)),
      etape(3, K.etape3, K.etape3Aide, false, h('span')),
      h('p.aide', K.relierSecurite))));
}

/**
 * Les 4 mots, puis le lien enregistré si l'utilisateur confirme.
 * @param {HTMLElement} racine @param {() => void} retour @param {Fiche} fi @param {Element} [existant]
 */
async function verifierMots(racine, retour, fi, existant) {
  const id = await identite();
  const mots = await quatreMots({ chiffrement: id.chiffrement.pub, signature: id.signature.pub }, fi.cles);
  const confirmer = async () => {
    const deja = coffre.liste('lien').find(l => l.carnet === proprietaire() && lire(l, 'carnetAutre', '') === fi.carnet);
    const valeurs = { role: fi.role, prenom: fi.prenom, carnetAutre: fi.carnet, cles: fi.cles, fin: false };
    if (deja) await changer(deja, valeurs);
    else await ajouterChezMoi('lien', { ...valeurs, envoyes: 0, recu: 0, depuis: Date.now(), sante: { douleurs: false, notes: false } });
    if (fi.role === 'grimpeur') {
      // Q37 : un carnet tenu sans l'app rejoint le vrai carnet du grimpeur.
      if (existant) {
        const ancien = String(lire(existant, 'carnetId', ''));
        if (ancien && ancien !== fi.carnet) for (const e of coffre.tous().filter(x => x.carnet === ancien)) await coffre.enregistrer({ ...e, carnet: fi.carnet });
        await changer(existant, { carnetId: fi.carnet });
        if (monCarnet() === ancien) choisirCarnet(fi.carnet);
      } else if (!grimpeurDe(fi.carnet)) {
        await ajouterChezMoi('grimpeur', { carnetId: fi.carnet, prenom: fi.prenom || K.sansPrenom, couleur: grimpeurs().length % 8, mineur: false, accordParent: null });
      }
    }
    message(K.relieAvec(fi.prenom || K.sansPrenom));
    retour();
  };
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', K.comparer)),
    h('div.contenu',
      h('p', { style: 'margin:0;line-height:1.45' }, K.comparerAide(fi.prenom || K.sansPrenom, fi.role === 'coach' ? K.sonCoach : K.sonGrimpeur)),
      h('div.quatre-mots', ...mots.map((m, i) => h('span', h('small', String(i + 1)), m))),
      h('p.aide', K.comparerSecurite)),
    h('div.bas',
      h('button.btn.principal', { on: { click: confirmer } }, K.lesMemes),
      h('button.btn.danger.moyen', { on: { click: () => { message(K.pasLesMemes); retour(); } } }, K.pasLesMemesBtn))));
}

/**
 * Prépare un envoi chiffré, puis le bouton « Envoyer… » (la feuille de partage
 * demande un toucher juste avant).
 * @param {Element} l lien @param {boolean} fin fichier « fin de suivi »
 * @param {() => void} [apres]
 */
export async function preparerEnvoi(l, fin, apres) {
  const coach = String(lire(l, 'role', '')) === 'grimpeur';   // l'autre est un grimpeur : je suis son coach
  const carnet = coach ? String(lire(l, 'carnetAutre', '')) : proprietaire();
  /** @type {Sante} */
  const sante = lire(l, 'sante', { douleurs: false, notes: false });
  const n = Number(lire(l, 'envoyes', 0)) + 1;
  const elements = fin ? [] : aEnvoyer(coffre.tous(), { carnet, role: coach ? 'coach' : 'grimpeur', sante });
  const texte = await chiffrerEnvoi({ identite: await identite(), de: proprietaire(), pour: String(lire(l, 'carnetAutre', '')), clePour: lire(l, 'cles', /** @type {any} */ ({})).chiffrement,
    n, elements, fin, sante: coach ? undefined : sante });
  const prenom = String(lire(l, 'prenom', '')) || K.sansPrenom;
  const nom = `GrimpRed-${fin ? 'fin' : 'pour'}-${prenom}-${new Date().toISOString().slice(0, 10)}.grimpred`;
  panneau(fin ? K.finPrete : K.envoiPret(prenom), fermer => [
    h('p', { style: 'margin:0;line-height:1.45' }, fin ? K.finPreteAide : K.envoiPretAide(elements.filter(e => e.carnet === carnet).length)),
    h('button.btn.principal', { on: { click: async () => {
      const r = await fichiers.partager(nom, texte);
      if (r === 'annule') return;
      const actuel = coffre.trouver(l.id) ?? l;
      await changer(actuel, { envoyes: n, dernierEnvoi: Date.now(), ...(fin ? { fin: true } : {}) });
      fermer(); message(fin ? K.finEnvoyee : K.envoye(prenom)); apres?.();
    } } }, K.envoyer)]);
}

/**
 * Recevoir un fichier : une fiche de lien ou un envoi chiffré.
 * @param {HTMLElement} racine @param {() => void} revenir
 * @param {{nom: string, texte: string}} [deja] fichier déjà choisi (« Ouvrir un fichier »)
 */
export async function recevoir(racine, revenir, deja) {
  const f = deja ?? await fichiers.choisirFichier();
  if (!f) return;
  const fi = lireFiche(f.texte);
  if (fi) {
    const moi = estCoach() ? 'coach' : 'grimpeur';
    if (fi.role === moi) { message(moi === 'coach' ? K.ficheDeCoach : K.ficheDeGrimpeur); return; }
    ecranRelier(racine, revenir, { recue: fi });
    return;
  }
  const e = lireEnvoi(f.texte);
  if (!e) { message(K.pasUnFichier); return; }
  if (e.pour !== proprietaire()) { message(K.pasPourToi); return; }
  const l = lienVers(e.de);
  if (!l) { message(K.inconnu); return; }
  if (e.n <= Number(lire(l, 'recu', 0))) { message(K.dejaRecu); return; }
  /** @type {Element[]} */
  let recus;
  try { recus = await dechiffrerEnvoi(f.texte, await identite(), lire(l, 'cles', /** @type {any} */ ({})).signature); }
  catch (x) { message(/** @type {Error} */ (x).message === 'signature' ? K.falsifie : K.illisible); return; }
  const deGrimpeur = String(lire(l, 'role', '')) === 'grimpeur';
  const n = await coffre.importer(aAccepter(recus, deGrimpeur ? e.de : proprietaire()));
  await changer(l, { recu: e.n, dernierRecu: Date.now(), ...(deGrimpeur && e.sante ? { santeRecue: e.sante } : {}) });
  const prenom = String(lire(l, 'prenom', '')) || K.sansPrenom;
  if (e.fin && deGrimpeur) {
    panneau(K.finRecue(prenom), fermer => [h('p', { style: 'margin:0;line-height:1.45' }, K.finRecueAide(prenom)),
      h('button.btn.danger', { on: { click: async () => { await retirerCarnet(e.de); fermer(); message(K.retire(prenom)); revenir(); } } }, K.retirerOui),
      h('button.btn.moyen', { on: { click: () => { fermer(); revenir(); } } }, K.garderPourLInstant)]);
    return;
  }
  if (e.fin) { await changer(coffre.trouver(l.id) ?? l, { fin: true }); message(K.coachAFini(prenom)); revenir(); return; }
  message(K.recu(n, prenom));
  revenir();
}

/**
 * Mon coach (côté grimpeur) : liens, interrupteurs santé, envoyer, arrêter le suivi.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function ecranMonCoach(racine, retour) {
  const ici = () => ecranMonCoach(racine, retour);
  const coachs = liens().filter(l => String(lire(l, 'role', '')) === 'coach');
  /** @param {Element} l @param {'douleurs'|'notes'|'mesures'} cle @param {string} lib @param {string} aide */
  const inter = (l, cle, lib, aide) => {
    /** @type {Sante} */
    const s = lire(l, 'sante', { douleurs: false, notes: false });
    return h('button.carte-lien', { role: 'switch', 'aria-checked': String(Boolean(s[cle])), on: { click: async () => { await changer(l, { sante: { ...s, [cle]: !s[cle] } }); ici(); } } },
      h('span.corps', { style: 'gap:2px' }, h('b', lib), h('span.petit', aide)), h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(s[cle]) }));
  };
  const seancesDepuis = (/** @type {Element} */ l) => coffre.liste('seance').filter(x => x.carnet === proprietaire() && Number(lire(x, 'fin', 0)) > Number(lire(l, 'dernierEnvoi', 0))).length;
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', coachs.length > 1 ? K.mesCoachs : K.monCoach)),
    h('div.contenu',
      ...coachs.map(l => {
        const prenom = String(lire(l, 'prenom', '')) || K.sansPrenom;
        const j = lire(l, 'dernierEnvoi', 0) ? Math.floor((Date.now() - Number(lire(l, 'dernierEnvoi', 0))) / 86_400_000) : -1;
        const options = () => panneau(prenom, fermer => [h('div.lignes', h('button.ligne', { on: { click: () => { fermer(); panneau(K.arreter, f2 => [h('p', { style: 'margin:0;line-height:1.45' }, K.arreterAide(prenom)),
          h('button.btn.danger', { on: { click: () => { f2(); preparerEnvoi(l, true, ici); } } }, K.arreterAvecFichier),
          h('button.btn.moyen', { on: { click: async () => { await changer(l, { fin: true }); f2(); message(K.suiviArrete); ici(); } } }, K.arreterSansFichier)]); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, K.arreter)))]);
        return h('section.carte.carte-coach', { style: 'padding:0;overflow:hidden;gap:0' },
          h('div.carte-personne', { class: `p${Number(lire(l, 'couleur', 0)) % 8}`, style: 'border-radius:0;box-shadow:none' },
            h('span.initiale-blanche', initiale(prenom)), h('span.corps', h('b', prenom), h('span', lire(l, 'depuis', 0) ? K.relieDepuisLe(date(Number(lire(l, 'depuis', 0)))) : K.relie)),
            h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
          h('div', { style: 'padding:12px 14px;display:flex;flex-direction:column;gap:8px' },
            h('span.etiquette', K.envoyerTitre),
            h('span', { style: 'font-size:14px' }, j < 0 ? K.jamaisEnvoye : K.dernierEnvoiIlYa(j), ' · ', h('b', K.seancesDepuis(seancesDepuis(l)))),
            h('button.btn.principal', { on: { click: () => preparerEnvoi(l, false, ici) } }, K.envoyerA(prenom)),
            h('span.etiquette', K.ceQueJePartage),
            inter(l, 'douleurs', K.partagerDouleurs, K.partagerDouleursAide),
            inter(l, 'notes', K.partagerNotes, K.partagerNotesAide),
            inter(l, 'mesures', K.partagerMesures, K.partagerMesuresAide),
            h('p.aide', K.santeHonnete)));
      }),
      h('button.carte-lien.pointilles', { on: { click: () => ecranRelier(racine, ici, {}) } }, h('b', { style: 'flex:1' }, K.plusRelierCoach), h('span.fleche', '›')))));
}
