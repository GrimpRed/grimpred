// Coach et suivi (v0.6, D4, Q35 à Q37) : carnets des grimpeurs, bandeau,
// lien par 4 mots, envois chiffrés, interrupteurs santé, fin de suivi, mineurs.

import { h, afficher, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import * as fichiers from '../adaptateurs/fichiers.js';
import { ajouterChezMoi, changer, monCarnet, proprietaire, choisirCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { nouvelId } from '../noyau/ids.js';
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
const liens = () => coffre.liste('lien').filter(l => l.carnet === proprietaire() && !lire(l, 'fin', false));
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
  return h('span.initiale', { class: `${n < 0 ? 'moi' : 'g' + n}${plein ? ' pleine' : ''}`, 'aria-hidden': 'true' }, g ? initiale(String(lire(g, 'prenom', ''))) : '•');
}

/**
 * Bandeau du coach (D11) : quel carnet est ouvert, ce que le grimpeur partage en
 * santé, « Changer ▾ ». Rien pour un grimpeur sans coach.
 * @param {HTMLElement} racine @param {() => void} revenir
 */
export function bandeau(racine, revenir) {
  if (!estCoach()) return null;
  const c = monCarnet();
  const g = c === proprietaire() ? undefined : grimpeurDe(c);
  const l = g ? lienVers(c) : undefined;
  /** @type {Sante|undefined} */
  const s = l ? lire(l, 'santeRecue', undefined) : undefined;
  const ligne = !g ? K.bandeauMoi : !l ? K.sansApp : s ? K.partage(s) : K.rienRecu;
  return h('div.bandeau', { class: g ? `g${Number(lire(g, 'couleur', 0)) % 8}` : 'moi' },
    pastille(g, true),
    h('span.corps', h('b', g ? K.carnetDe(String(lire(g, 'prenom', ''))) : K.monCarnet), h('span.petit', ligne)),
    h('button.btn.tonal.petit-btn', { on: { click: () => changerCarnet(racine, revenir) } }, K.changer));
}

/** @param {HTMLElement} racine @param {() => void} revenir */
function changerCarnet(racine, revenir) {
  panneau(K.choisirCarnet, fermer => [
    h('div.liste-carnets',
      h('button.ligne', { 'aria-pressed': String(monCarnet() === proprietaire()), on: { click: () => { choisirCarnet(proprietaire()); fermer(); revenir(); } } }, pastille(undefined), h('span.lib', K.monCarnet)),
      ...grimpeurs().map(g => h('button.ligne', { 'aria-pressed': String(monCarnet() === lire(g, 'carnetId', '')), on: { click: () => { choisirCarnet(String(lire(g, 'carnetId', ''))); fermer(); revenir(); } } },
        pastille(g), h('span.lib', String(lire(g, 'prenom', ''))), h('span.petit', lienVers(String(lire(g, 'carnetId', ''))) ? K.relie : K.sansAppCourt)))),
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
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', K.mesGrimpeurs)),
    h('div.contenu',
      gs.length === 0 && h('div.vide', h('strong', K.aucunGrimpeur), h('span', K.aucunGrimpeurAide)),
      ...gs.map(g => {
        const c = String(lire(g, 'carnetId', ''));
        const l = lienVers(c);
        const infos = [l ? K.relieDepuis(lire(l, 'dernierRecu', 0) ? K.recuLe(date(Number(lire(l, 'dernierRecu', 0)))) : K.rienRecuCourt) : K.sansAppCourt, lire(g, 'mineur', false) ? K.mineur : ''].filter(Boolean);
        return h('button.carte-lien', { on: { click: () => ficheGrimpeur(racine, g.id, ici) } }, pastille(g, true),
          h('span.corps', { style: 'gap:2px' }, h('b', String(lire(g, 'prenom', ''))), h('span.petit', infos.join(' · '))), h('span.fleche', '›'));
      }),
      h('div.rangee',
        h('button.btn.tonal', { on: { click: () => nouveauGrimpeur(racine, ici) } }, K.plusGrimpeur),
        h('button.btn.tonal', { on: { click: () => ecranRelier(racine, ici, {}) } }, K.relierGrimpeur)),
      h('button.btn.tonal', { on: { click: () => recevoir(racine, ici) } }, K.recevoir),
      h('p.aide', K.grimpeursAide))));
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
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', prenom)),
    h('div.contenu',
      h('button.carte-lien', { on: { click: () => { choisirCarnet(c); (ouvrirCarnet ?? retour)(); } } }, pastille(g, true), h('span.corps', h('b', K.ouvrirCarnet)), h('span.fleche', '›')),
      h('div.lignes',
        ligne(K.etat, l ? K.relie : K.sansAppCourt),
        l && ligne(K.dernierRecu, lire(l, 'dernierRecu', 0) ? date(Number(lire(l, 'dernierRecu', 0))) : '—'),
        l && ligne(K.santeTitre, s ? K.partage(s) : K.rienRecuCourt),
        lire(g, 'mineur', false) && ligne(K.mineur, accord ? K.accordDe(accord.nom, accord.date) : '—')),
      l ? h('button.btn.tonal', { on: { click: () => preparerEnvoi(l, false) } }, K.envoyerA(prenom))
        : h('button.btn.tonal', { on: { click: () => ecranRelier(racine, ici, { existant: g }) } }, K.relierExistant),
      l && h('button.btn.tonal', { on: { click: () => recevoir(racine, ici) } }, K.recevoir),
      h('p.aide', l ? K.envoyerAide : K.sansAppAide),
      h('button.btn.danger.moyen', { on: { click: () => panneau(K.retirer, fermer => [h('p', { style: 'margin:0;line-height:1.45' }, K.retirerAide(prenom)),
        h('button.btn.danger', { on: { click: async () => { await retirerCarnet(c); fermer(); message(K.retire(prenom)); retour(); } } }, K.retirerOui)]) } }, K.retirer))));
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
  const envoyerFiche = async () => {
    const p = profilDe(proprietaire());
    const prenom = p ? String(lire(p, 'prenom', '')) : '';
    const texte = fiche(await identite(), { role: moi, prenom, carnet: proprietaire() });
    panneau(K.fichePrete, fermer => [h('p', { style: 'margin:0;line-height:1.45' }, K.fichePreteAide),
      h('button.btn.principal', { on: { click: async () => { const r = await fichiers.partager(`GrimpRed-fiche-${prenom || 'lien'}.grimpred-lien`, texte); if (r !== 'annule') { fermer(); message(K.ficheEnvoyee); } } } }, K.envoyer)]);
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
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', moi === 'coach' ? K.relierGrimpeur : K.relierCoach)),
    h('div.contenu',
      h('p', { style: 'margin:0;line-height:1.45' }, K.relierAide),
      h('section.carte', h('h2', K.etape1), h('span.petit', K.etape1Aide), h('button.btn.tonal', { on: { click: envoyerFiche } }, K.envoyerMaFiche)),
      h('section.carte', h('h2', K.etape2), h('span.petit', K.etape2Aide), h('button.btn.tonal', { on: { click: ouvrirFiche } }, K.ouvrirFiche)),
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
    else await ajouterChezMoi('lien', { ...valeurs, envoyes: 0, recu: 0, sante: { douleurs: false, notes: false } });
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
async function preparerEnvoi(l, fin, apres) {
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
 */
export async function recevoir(racine, revenir) {
  const f = await fichiers.choisirFichier();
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
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', K.monCoach)),
    h('div.contenu',
      coachs.length === 0 && h('div.vide', h('strong', K.aucunCoach), h('span', K.aucunCoachAide)),
      ...coachs.map(l => {
        const prenom = String(lire(l, 'prenom', '')) || K.sansPrenom;
        return h('div.groupe', h('span.titre', prenom),
          h('div.lignes',
            h('div.ligne', h('span.lib', K.dernierEnvoi), h('span.val', lire(l, 'dernierEnvoi', 0) ? date(Number(lire(l, 'dernierEnvoi', 0))) : '—')),
            h('div.ligne', h('span.lib', K.dernierRecu), h('span.val', lire(l, 'dernierRecu', 0) ? date(Number(lire(l, 'dernierRecu', 0))) : '—'))),
          h('span.titre', K.santeTitre),
          inter(l, 'douleurs', K.partagerDouleurs, K.partagerDouleursAide),
          inter(l, 'notes', K.partagerNotes, K.partagerNotesAide),
          h('p.aide', K.santeHonnete),
          h('button.btn.tonal', { on: { click: () => preparerEnvoi(l, false, ici) } }, K.envoyerA(prenom)),
          h('button.btn.danger.moyen', { on: { click: () => panneau(K.arreter, fermer => [h('p', { style: 'margin:0;line-height:1.45' }, K.arreterAide(prenom)),
            h('button.btn.danger', { on: { click: () => { fermer(); preparerEnvoi(l, true, ici); } } }, K.arreterAvecFichier),
            h('button.btn.moyen', { on: { click: async () => { await changer(l, { fin: true }); fermer(); message(K.suiviArrete); ici(); } } }, K.arreterSansFichier)]) } }, K.arreter));
      }),
      h('div.rangee',
        h('button.btn.tonal', { on: { click: () => ecranRelier(racine, ici, {}) } }, K.relierCoach),
        h('button.btn.tonal', { on: { click: () => recevoir(racine, ici) } }, K.recevoir)))));
}
