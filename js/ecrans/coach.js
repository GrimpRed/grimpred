// Coach et suivi (v0.6, D4, Q35 à Q37) : carnets des grimpeurs, bandeau,
// lien par 4 mots, envois chiffrés, interrupteurs santé, fin de suivi, mineurs.

import { h, afficher, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import * as fichiers from '../adaptateurs/fichiers.js';
import { ajouterChezMoi, changer, monCarnet, proprietaire, choisirCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { nouvelId } from '../noyau/ids.js';
import { carteT, crayon as crayonNuit } from './tuiles.js';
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
const ICO_GROUPE = 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a2.5 2.5 0 1 0 0-5M18 15c2 .5 3 2 3 5';
const ICO_CADENAS = 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4';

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

/**
 * En-tête de Programme et d'Évolution (remarque du 14/12, remplace le bandeau) : chez un coach,
 * son initiale en haut à gauche ouvre « Quel carnet ? » ; dans le carnet d'un grimpeur, la barre
 * prend sa couleur et affiche « Carnet de Léa » sous le titre.
 * @param {HTMLElement} racine @param {() => void} revenir @param {string} titre @param {(() => void)|null} [menu]
 */
export function enteteCarnet(racine, revenir, titre, menu) {
  const coach = estCoach();
  const c = monCarnet();
  const g = coach && c !== proprietaire() ? grimpeurDe(c) : undefined;
  return h('header.entete', { class: g ? `groupe g${Number(lire(g, 'couleur', 0)) % 8}` : '' },
    coach ? h('button.icone.choix-carnet', { 'aria-label': K.choisirCarnet, on: { click: () => changerCarnet(racine, revenir) } }, initiale(g ? String(lire(g, 'prenom', '')) : monPrenom()), h('span', { 'aria-hidden': 'true', style: 'font-size:10px;margin-left:1px' }, '▾')) : null,
    h('div.titre-entete', h('h1.grand', titre), g && h('span.sous-titre', K.carnetDe(String(lire(g, 'prenom', ''))))),
    menu ? h('button.icone', { 'aria-label': T.options, on: { click: menu } }, '⋯') : (coach ? h('span.icone-vide') : null));
}
/** Ce que le grimpeur partage en santé (D11), montré dans « Quel carnet ? ». @param {string} c */
function partageDe(c) {
  const l = lienVers(c);
  /** @type {Sante|undefined} */
  const s = l ? lire(l, 'santeRecue', undefined) : undefined;
  return !l ? K.sansApp : s ? K.partage(s) : K.rienRecu;
}
/** Prénom du propriétaire du téléphone. */
function monPrenom() { const p = coffre.liste('profil').find(x => x.carnet === proprietaire()); return p ? String(lire(p, 'prenom', '')) : ''; }

/** @param {HTMLElement} racine @param {() => void} revenir */
function changerCarnet(racine, revenir) {
  panneau(K.choisirCarnet, fermer => [
    h('div.liste-carnets',
      h('button.ligne', { 'aria-pressed': String(monCarnet() === proprietaire()), on: { click: () => { choisirCarnet(proprietaire()); fermer(); revenir(); } } }, pastille(undefined), h('span.lib', K.monCarnet)),
      ...grimpeurs().map(g => h('button.ligne', { 'aria-pressed': String(monCarnet() === lire(g, 'carnetId', '')), on: { click: () => { choisirCarnet(String(lire(g, 'carnetId', ''))); fermer(); revenir(); } } },
        pastille(g), h('span.lib', String(lire(g, 'prenom', '')), h('span.petit', partageDe(String(lire(g, 'carnetId', ''))))), h('span.val', monCarnet() === lire(g, 'carnetId', '') ? '✓' : '')))),
    h('button.btn.tonal', { on: { click: () => { fermer(); ecranGrimpeurs(racine, revenir); } } }, K.mesGrimpeurs + ' ›')
  ]);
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
      // Q115 : une carte pleine à la couleur du grimpeur (H4) ; toucher = son carnet, ✎ = sa fiche
      ...gs.map(g => {
        const c = String(lire(g, 'carnetId', ''));
        const l = lienVers(c);
        const etatLien = l ? K.relieRecu(lire(l, 'dernierRecu', 0) ? K.ilYaJours(Math.floor((Date.now() - Number(lire(l, 'dernierRecu', 0))) / 86_400_000)) : K.rienRecuCourt) : lire(g, 'lienPrevu', false) ? K.aRelier : K.sansAppCourt;
        const ds = derniereSeance(c);
        // H4 : carte pleine ; toucher la carte = son carnet, le crayon = sa fiche (deux boutons côte à côte, jamais l'un dans l'autre)
        return h('div.carte-personne', { class: `p${Number(lire(g, 'couleur', 0)) % 8}` },
          h('button.zone-carnet', { 'aria-label': `${String(lire(g, 'prenom', ''))} : ${K.ouvrirCarnet}`, on: { click: () => { choisirCarnet(c); (ouvrirCarnet ?? retour)(); } } },
            h('span.initiale-blanche', initiale(String(lire(g, 'prenom', '')))),
            h('span.corps', h('b', String(lire(g, 'prenom', ''))), h('span', [etatLien, lire(g, 'mineur', false) ? K.mineurAccord : ''].filter(Boolean).join(' · ')), h('span', ds ? K.derniereSeance(date(ds)) : '—'))),
          crayonNuit(K.ficheDe(String(lire(g, 'prenom', ''))), () => ficheGrimpeur(racine, g.id, ici)));
      }))));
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
 * Fiche d'un grimpeur (côté coach).
 * @param {HTMLElement} racine @param {string} id @param {() => void} retour
 */
function ficheGrimpeur(racine, id, retour) {
  const g = coffre.trouver(id);
  if (!g) { retour(); return; }
  const ici = () => ficheGrimpeur(racine, id, retour);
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
      h('button.btn.danger', { on: { click: async () => { await retirerCarnet(c); f2(); message(K.retire(prenom)); retour(); } } }, K.retirerOui)]); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, K.retirer)))]);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', prenom), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('button.carte-personne', { class: `p${Number(lire(g, 'couleur', 0)) % 8}`, on: { click: () => { choisirCarnet(c); (ouvrirCarnet ?? retour)(); } } },
        h('span.initiale-blanche', initiale(prenom)), h('span.corps', h('b', prenom), h('span', [K.ouvrirCarnet, lire(g, 'mineur', false) && accord ? K.accordDe(accord.nom, accord.date) : ''].filter(Boolean).join(' · '))), h('span', '›')),
      carteT('var(--rubrique)', ICO_GROUPE, K.lien, l ? K.relie : K.sansAppCourt,
        l && ligne(K.dernierEnvoi, lire(l, 'dernierEnvoi', 0) ? date(Number(lire(l, 'dernierEnvoi', 0))) : '—'),
        l && ligne(K.dernierRecu, lire(l, 'dernierRecu', 0) ? date(Number(lire(l, 'dernierRecu', 0))) : '—'),
        l ? h('button.btn.principal', { on: { click: () => preparerEnvoi(l, false, ici) } }, K.envoyerA(prenom))
          : h('button.btn.tonal', { on: { click: () => ecranRelier(racine, ici, { existant: g }) } }, K.relierExistant),
        h('span.petit', l ? K.envoyerAide : K.sansAppAide)),
      l && carteT('var(--douleur)', ICO_CADENAS, K.cequIlPartage, K.cestLuiQuiChoisit,
        ligne(T.seance.douleur, (/** @type {any} */ (s))?.douleurs ? K.oui : K.non), ligne(K.notes, (/** @type {any} */ (s))?.notes ? K.oui : K.non)))));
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

/** Ouvre Séances après « Ouvrir son carnet » (fixé par l'écran principal). @type {(() => void)|undefined} */
let ouvrirCarnet;
/** @param {() => void} f */
export function quandOuvrirCarnet(f) { ouvrirCarnet = f; }

/** Retire le carnet d'un grimpeur du téléphone du coach (fin de suivi). @param {string} c */
async function retirerCarnet(c) {
  await coffre.retirer(coffre.tous().filter(e => e.carnet === c).map(e => e.id));
  for (const l of coffre.liste('lien').filter(x => x.carnet === proprietaire() && lire(x, 'carnetAutre', '') === c)) await changer(l, { fin: true });
  const g = grimpeurDe(c);
  if (g) await changer(g, { supprime: true });
  if (monCarnet() === c) choisirCarnet(proprietaire());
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
  /** @param {Element} l @param {'douleurs'|'notes'} cle @param {string} lib @param {string} aide */
  const inter = (l, cle, lib, aide) => {
    /** @type {Sante} */
    const s = lire(l, 'sante', { douleurs: false, notes: false });
    return h('button.carte-lien', { role: 'switch', 'aria-checked': String(s[cle]), on: { click: async () => { await changer(l, { sante: { ...s, [cle]: !s[cle] } }); ici(); } } },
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
            h('p.aide', K.santeHonnete)));
      }),
      h('button.carte-lien.pointilles', { on: { click: () => ecranRelier(racine, ici, {}) } }, h('b', { style: 'flex:1' }, K.plusRelierCoach), h('span.fleche', '›')))));
}
