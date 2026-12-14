// Premier lancement (D2) : bienvenue → comment ouvrir → code (ou avertissement
// si sans code) → création du coffre. Rien n'est obligatoire sauf le choix d'ouverture.

import { h, afficher, message, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import * as passkey from '../adaptateurs/passkey.js';
import { pave } from './pave.js';
import { ouvrirSauvegarde, ecranResume } from './sauvegarde.js';

/**
 * @param {HTMLElement} racine
 * @param {(prenom: string, restaure?: {contenu: import('../noyau/sauvegarde.js').Contenu, entropie: Uint8Array<ArrayBuffer>}, profil?: {discipline: string, coach: boolean}) => Promise<void>} fini
 *   appelé quand le coffre est créé et ouvert (avec la sauvegarde ouverte, si on restaure)
 */
export async function demarrer(racine, fini) {
  const faceidPossible = await passkey.disponible();
  /** @type {{prenom: string, mode: import('../stockage/coffre.js').ModeOuverture, discipline: string, coach: boolean}} */
  const choix = { prenom: '', mode: faceidPossible ? 'faceid' : 'code', discipline: 'bloc', coach: false };
  /** Points d'avancement (5 étapes). @param {number} n */
  const points = (n) => h('div.etapes-points', { 'aria-label': T.bienvenue.etapeN(n, 5) }, ...Array.from({ length: 5 }, (_, i) => h('span', { class: i + 1 === n ? 'actif' : i + 1 < n ? 'fait' : '' })));
  /** Un écran d'étape sur fond nuit (Q124). @param {number} n @param {string} titre @param {Node[]} corps @param {() => void} suivant @param {() => void} [retour] */
  const etapeNuit = (n, titre, corps, suivant, retour) => afficher(racine, h('section.ecran.nuit',
    h('div.accueil-nuit',
      retour ? h('button.icone.retour-nuit', { 'aria-label': T.retour, on: { click: retour } }, '‹') : null,
      h('div.nom', T.app), points(n), h('span.petit-nuit', T.bienvenue.etapeN(n, 5)),
      h('h1', titre), ...corps,
      h('span', { style: 'flex:1' }),
      h('button.btn.principal.large', { on: { click: suivant } }, T.bienvenue.suivant),
      h('button.btn.contour-nuit.large', { on: { click: suivant } }, T.bienvenue.passer))));
  /** @type {{contenu: import('../noyau/sauvegarde.js').Contenu, entropie: Uint8Array<ArrayBuffer>}|undefined} */
  let restaure;

  const restaurer = () => ouvrirSauvegarde(racine, {
    titre: T.restaurer.titre, retour: bienvenue,
    ouvert: (contenu, entropie) => {
      restaure = { contenu, entropie };
      const profil = contenu.elements.find(e => e.type === 'profil' && e.carnet === contenu.carnet && e.champs.supprime?.v !== true);
      choix.prenom = String(profil?.champs.prenom?.v ?? '');
      ecranResume(racine, contenu, { titre: T.restaurer.ouverte, texte: T.restaurer.choisirOuverture, bouton: T.restaurer.continuer, suite: comment, retour: () => { restaure = undefined; bienvenue(); } });
    }
  });

  // Q124 : bienvenue sur fond nuit, puis petites étapes qu'on peut toutes passer
  const bienvenue = () => {
    afficher(racine, h('section.ecran.nuit',
      h('div.accueil-nuit',
        h('div.nom.grand', T.app),
        h('p', { style: 'margin:0;line-height:1.5;text-align:center' }, T.bienvenue.intro1, h('b', T.bienvenue.intro2), T.bienvenue.intro3),
        h('span', { style: 'flex:1' }),
        h('button.btn.principal.large', { on: { click: etapePrenom } }, T.bienvenue.commencer),
        h('button.btn.contour-nuit.large', { on: { click: restaurer } }, T.restaurer.jaiUne))));
  };
  const etapePrenom = () => {
    const champ = /** @type {HTMLInputElement} */ (h('input', { type: 'text', autocomplete: 'given-name', maxlength: 40, value: choix.prenom, 'aria-label': T.bienvenue.prenom }));
    etapeNuit(1, T.bienvenue.tonPrenom, [champ], () => { choix.prenom = champ.value.trim(); etapeDiscipline(); }, bienvenue);
  };
  const etapeDiscipline = () => {
    const zone = h('div.choix-nuit');
    const dessiner = () => zone.replaceChildren(...(/** @type {Array<[string, string]>} */ ([['bloc', T.bienvenue.enBloc], ['voie', T.bienvenue.enVoie], ['deux', T.bienvenue.lesDeux]])).map(([k, l]) =>
      h('button', { 'aria-pressed': String(choix.discipline === k), on: { click: () => { choix.discipline = k; dessiner(); } } }, l)));
    dessiner();
    etapeNuit(2, T.bienvenue.tuGrimpes, [zone], etapeRole, etapePrenom);
  };
  const etapeRole = () => {
    const zone = h('div.choix-nuit');
    const dessiner = () => zone.replaceChildren(...(/** @type {Array<[boolean, string]>} */ ([[false, T.bienvenue.grimpeur], [true, T.bienvenue.grimpeurCoach]])).map(([k, l]) =>
      h('button', { 'aria-pressed': String(choix.coach === k), on: { click: () => { choix.coach = k; dessiner(); } } }, l)));
    dessiner();
    etapeNuit(3, T.bienvenue.tuEs, [zone], comment, etapeDiscipline);
  };

  const comment = () => {
    /** @param {import('../stockage/coffre.js').ModeOuverture} m @param {string[]} txt @param {boolean} [off] */
    const carte = (m, txt, off = false) => h('button.choix', {
      role: 'radio', 'aria-checked': String(choix.mode === m), disabled: off,
      on: { click: () => { choix.mode = m; comment(); } }
    }, h('span.rond'), h('span.txt', h('b', txt[0]), h('span', txt[1])));
    afficher(racine, h('section.ecran',
      h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: () => { if (restaure) { restaure = undefined; bienvenue(); } else etapeRole(); } } }, '‹'), h('h1', T.choix.titre)),
      h('div.contenu', { role: 'radiogroup', 'aria-label': T.choix.titre },
        h('p.aide', T.choix.aide),
        carte('faceid', T.choix.faceid, !faceidPossible),
        !faceidPossible && h('p.petit', T.choix.faceidAbsent),
        carte('code', T.choix.code),
        carte('sans', T.choix.sans)),
      h('div.bas', h('button.btn.principal', { on: { click: () => choix.mode === 'sans' ? avertir() : saisirCode() } }, T.choix.continuer))));
  };

  const avertir = () => {
    afficher(racine, h('section.ecran',
      h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: comment } }, '‹'), h('h1', T.sans.titre)),
      h('div.contenu',
        h('div.rappel',
          h('b', { style: 'font-size:17px;display:flex;align-items:center;gap:8px' }, picto(PICTOS.alerte, { taille: 20 }), T.sans.quoi),
          h('p', { style: 'margin:0' }, T.sans.texte1, h('b', T.sans.texte2), T.sans.texte3),
          // Rappel pour le coach (D2) : affiché aussi au premier lancement, car on ne sait pas encore s'il le deviendra.
          h('p', { style: 'margin:0;padding-top:8px;border-top:1px solid var(--sep)' }, T.sans.coach1, h('b', T.sans.coach2), T.sans.coach3))),
      h('div.bas',
        h('button.btn.principal', { on: { click: () => { choix.mode = 'code'; saisirCode(); } } }, T.sans.mettreCode),
        h('button.btn.moyen', { on: { click: () => creer() } }, T.sans.continuer))));
  };

  const saisirCode = () => {
    /** @param {string} [premier] @param {string} [erreur] */
    const etape = (premier, erreur) => {
      const p = pave({
        titre: premier ? T.code.confirmer : T.code.choisir,
        aide: premier ? undefined : T.code.aide,
        erreur,
        fini: (c) => {
          if (!premier) etape(c);
          else if (c !== premier) etape(undefined, T.code.differents);
          else creer(c);
        }
      });
      afficher(racine, h('section.ecran.nuit',
        h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: comment } }, '‹'), h('h1', T.code.titre)),
        h('div.contenu', { style: 'align-items:center;padding-top:24px' }, p.el)));
      p.el.focus();
    };
    etape();
  };

  /** @param {string} [code] */
  const creer = async (code) => {
    afficher(racine, h('section.ecran.nuit', h('div.verrou', h('div.nom', T.app), h('p.aide', { role: 'status' }, T.attente))));
    let mode = choix.mode;
    let prf = null;
    if (mode === 'faceid') {
      try { prf = await passkey.creer(choix.prenom); } catch { prf = null; }
      if (!prf) mode = 'code';   // Face ID refusé ou impossible : le code suffit.
    }
    await coffre.creer({ mode, code, prf: prf ?? undefined });
    await fini(choix.prenom, restaure, { discipline: choix.discipline, coach: choix.coach });
    if (choix.mode === 'faceid' && !prf) message(T.choix.faceidRate);
  };

  bienvenue();
}
