// Clé de secours (D5 modifiée, Q13 à Q15) : 12 mots montrés, 3 retapés pour
// vérifier ; « Revoir » et « Nouvelle clé » dans Réglages. L'entropie n'est
// gardée qu'après la vérification (une clé jamais vérifiée n'est pas une clé).

import { h, afficher, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { versMots, completer, reconnaitre, simplifier } from '../noyau/mots.js';

const K = T.secours;

/**
 * Les 12 mots en deux colonnes, dans l'ordre de lecture (1 à 6, puis 7 à 12).
 * @param {string[]} mots
 */
export function grilleMots(mots) {
  return h('section.carte.mots', { 'aria-label': K.titre },
    h('ol', ...mots.map(m => h('li', h('b', m)))));
}

/**
 * Crée une clé : montrer, vérifier, garder.
 * @param {HTMLElement} racine
 * @param {{retour: () => void, fini: () => void, plusTard?: () => void}} o
 */
export async function creerCle(racine, o) {
  const entropie = crypto.getRandomValues(new Uint8Array(16));
  const mots = await versMots(entropie);
  const montrer = () => ecranMots(racine, mots, {
    retour: o.retour,
    suite: () => verifier(racine, mots, { retour: montrer, ok: async () => { await coffre.garderSecours(entropie, { verifiee: Date.now() }); message(K.prete); o.fini(); } }),
    plusTard: o.plusTard
  });
  montrer();
}

/**
 * @param {HTMLElement} racine
 * @param {string[]} mots
 * @param {{retour: () => void, suite: () => void, plusTard?: () => void, titre?: string, aide?: string, autres?: HTMLElement[]}} o
 */
function ecranMots(racine, mots, o) {
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: o.retour } }, '‹'), h('h1', o.titre ?? K.titre)),
    h('div.contenu',
      h('p', { style: 'margin:0;line-height:1.45' }, ...(o.aide ? [o.aide] : [K.intro1, h('b', K.intro2), K.intro3])),
      grilleMots(mots),
      h('div.rappel', { style: 'font-size:13.5px;line-height:1.45;display:block' }, K.garde1, h('b', K.garde2), K.garde3)),
    h('div.bas',
      h('button.btn.principal', { on: { click: o.suite } }, o.titre ? K.verifierFeuille : K.ecrits),
      h('button.btn.moyen', { on: { click: () => window.print() } }, K.imprimer),
      ...(o.autres ?? []),
      o.plusTard && h('button.btn.moyen', { style: 'border-color:transparent', on: { click: o.plusTard } }, K.plusTard))));
}

/**
 * Trois mots tirés au hasard, à retaper.
 * @param {HTMLElement} racine
 * @param {string[]} mots
 * @param {{retour: () => void, ok: () => void}} o
 */
function verifier(racine, mots, o) {
  const pos = new Set();
  while (pos.size < 3) pos.add(crypto.getRandomValues(new Uint32Array(1))[0] % 12);
  const positions = [...pos].sort((a, b) => a - b);
  const err = h('p.erreur', { role: 'alert' });
  const suggestions = h('div.suggestions', { 'aria-live': 'polite' });
  /** @type {HTMLInputElement[]} */
  const champs = positions.map(p => /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', 'aria-label': K.motN(p + 1) })));
  const btn = /** @type {HTMLButtonElement} */ (h('button.btn.principal', { disabled: true }, K.encoreMots(3)));
  // B7 : désactivé, le bouton dit ce qui manque
  const maj = () => {
    const manque = champs.filter(c => !reconnaitre(c.value)).length;
    btn.disabled = manque > 0;
    btn.textContent = manque > 0 ? K.encoreMots(manque) : K.verifierBtn;
  };
  champs.forEach((c, i) => {
    c.addEventListener('input', () => {
      err.textContent = '';
      const prop = c.value.trim() ? completer(c.value).slice(0, 4) : [];
      suggestions.replaceChildren(...prop.map(m => h('button.puce', { type: 'button', on: { click: () => { c.value = m; suggestions.replaceChildren(); (champs[i + 1] ?? c).focus(); maj(); } } }, m)));
      maj();
    });
    c.addEventListener('focus', () => suggestions.replaceChildren());
    c.addEventListener('keydown', (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Enter') { e.preventDefault(); const m = reconnaitre(c.value); if (m) c.value = m; (champs[i + 1] ?? btn).focus(); maj(); } });
  });
  btn.addEventListener('click', () => {
    for (let i = 0; i < 3; i++) {
      const m = reconnaitre(champs[i].value);
      if (!m || simplifier(m) !== simplifier(mots[positions[i]])) { err.textContent = K.faux(positions[i] + 1); champs[i].focus(); return; }
    }
    o.ok();
  });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: o.retour } }, '‹'), h('h1', K.verifier)),
    h('div.contenu',
      h('p', { style: 'margin:0' }, K.verifierAide),
      ...positions.map((p, i) => h('label.champ', K.motN(p + 1), champs[i])),
      suggestions,
      h('p.petit', K.quatre),
      err),
    h('div.bas', btn, h('button.btn.moyen', { style: 'border-color:transparent', on: { click: o.retour } }, K.revoirMots))));
  champs[0].focus();
}

/**
 * Réglages · Revoir la clé (Q15) : les mots, vérifier la feuille, nouvelle clé.
 * @param {HTMLElement} racine
 * @param {() => void} retour
 */
export async function revoirCle(racine, retour) {
  const e = await coffre.lireSecours();
  if (!e) { creerCle(racine, { retour, fini: retour }); return; }
  const mots = await versMots(e);
  const ici = () => ecranMots(racine, mots, {
    titre: K.revoirTitre, aide: K.revoirAide, retour,
    suite: () => verifier(racine, mots, { retour: ici, ok: async () => { await coffre.secoursVerifiee(); message(K.prete); retour(); } }),
    autres: [h('button.btn.moyen', { style: 'border-color:transparent;color:var(--action-texte)', on: { click: nouvelle } }, K.nouvelle)]
  });
  const nouvelle = () => panneau(K.nouvelleTitre, fermer => [
    h('p', { style: 'margin:0;line-height:1.45' }, K.nouvelleAide),
    h('button.btn.principal', { on: { click: () => { fermer(); creerCle(racine, { retour: ici, fini: retour }); } } }, K.nouvelleOui)]);
  ici();
}
