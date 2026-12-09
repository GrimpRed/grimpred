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
 * @param {(prenom: string, restaure?: {contenu: import('../noyau/sauvegarde.js').Contenu, entropie: Uint8Array<ArrayBuffer>}) => Promise<void>} fini
 *   appelé quand le coffre est créé et ouvert (avec la sauvegarde ouverte, si on restaure)
 */
export async function demarrer(racine, fini) {
  const faceidPossible = await passkey.disponible();
  /** @type {{prenom: string, mode: import('../stockage/coffre.js').ModeOuverture}} */
  const choix = { prenom: '', mode: faceidPossible ? 'faceid' : 'code' };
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

  const bienvenue = () => {
    const champ = /** @type {HTMLInputElement} */ (h('input', { type: 'text', autocomplete: 'given-name', maxlength: 40, value: choix.prenom }));
    const suite = () => { choix.prenom = champ.value.trim(); comment(); };
    afficher(racine, h('section.ecran',
      h('div.accueil',
        h('h1', T.bienvenue.titre),
        h('p.aide', T.bienvenue.intro1, h('b', { style: 'color:var(--encre)' }, T.bienvenue.intro2), T.bienvenue.intro3),
        h('label.champ', T.bienvenue.prenom, champ)),
      h('div.bas',
        h('button.btn.principal', { on: { click: suite } }, T.bienvenue.continuer),
        h('button.btn.moyen', { on: { click: () => { choix.prenom = ''; comment(); } } }, T.bienvenue.passer),
        h('button.btn.moyen', { style: 'border-color:transparent;color:var(--action-texte)', on: { click: restaurer } }, T.restaurer.jaiUne))));
  };

  const comment = () => {
    /** @param {import('../stockage/coffre.js').ModeOuverture} m @param {string[]} txt @param {boolean} [off] */
    const carte = (m, txt, off = false) => h('button.choix', {
      role: 'radio', 'aria-checked': String(choix.mode === m), disabled: off,
      on: { click: () => { choix.mode = m; comment(); } }
    }, h('span.rond'), h('span.txt', h('b', txt[0]), h('span', txt[1])));
    afficher(racine, h('section.ecran',
      h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: () => { restaure = undefined; bienvenue(); } } }, '‹'), h('h1', T.choix.titre)),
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
      afficher(racine, h('section.ecran',
        h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: comment } }, '‹'), h('h1', T.code.titre)),
        h('div.contenu', { style: 'align-items:center;padding-top:24px' }, p.el)));
      p.el.focus();
    };
    etape();
  };

  /** @param {string} [code] */
  const creer = async (code) => {
    afficher(racine, h('section.ecran', h('div.verrou', h('div.nom', T.app), h('p.aide', { role: 'status' }, T.attente))));
    let mode = choix.mode;
    let prf = null;
    if (mode === 'faceid') {
      try { prf = await passkey.creer(choix.prenom); } catch { prf = null; }
      if (!prf) mode = 'code';   // Face ID refusé ou impossible : le code suffit.
    }
    await coffre.creer({ mode, code, prf: prf ?? undefined });
    await fini(choix.prenom, restaure);
    if (choix.mode === 'faceid' && !prf) message(T.choix.faceidRate);
  };

  bienvenue();
}
