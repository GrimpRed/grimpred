// Grand objectif et jalons (v0.4) : une carte en tête de Progrès, un écran de
// détail, un éditeur. Un critère = n blocs (ou voies) différents réussis à une
// cote ou plus dure sur 4 semaines, avec inclinaison et réussite facultatives.
// Un jalon atteint le reste (l'app le coche une fois pour toutes).

import { h, afficher, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { COMMUNE, INCLINAISONS } from '../noyau/echelles.js';
import { etatJalons, avancementCritere, joursRestants } from '../noyau/plan.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {import('../noyau/plan.js').Critere} Critere */

const O = T.objectif;
/** @param {number} t @param {Intl.DateTimeFormatOptions} o */
const date = (t, o) => new Date(t).toLocaleDateString('fr-BE', o);
const iso = (/** @type {number} */ t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const deIso = (/** @type {string} */ v) => { const [a, m, j] = v.split('-').map(Number); return new Date(a, m - 1, j).getTime(); };

export const objectifActif = () => coffre.liste('objectif').filter(o => o.carnet === monCarnet() && lire(o, 'actif', true))
  .sort((a, b) => Number(lire(b, 'echeance', 0)) - Number(lire(a, 'echeance', 0)))[0];
/** @param {Element} o */
export const jalonsDe = (o) => coffre.liste('jalon').filter(j => lire(j, 'objectif') === o.id);
const mesPassages = () => coffre.liste('passage').filter(p => p.carnet === monCarnet());

/** @param {Critere} c */
const texteCritere = (c) => O.critere(c.cote, c.blocs, c.discipline, c.inclinaison ? (INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (c.inclinaison)]?.nom ?? '').toLowerCase() : '');

/**
 * Coche les jalons atteints pour la première fois, et le dit.
 * @param {ReturnType<typeof etatJalons>} etats
 */
async function cocher(etats) {
  for (const e of etats.filter(x => x.nouveau)) {
    await changer(e.jalon, { atteint: Date.now() });
    message(O.jalonAtteint(String(lire(e.jalon, 'titre', ''))));
  }
}

/** Frise des jalons. @param {ReturnType<typeof etatJalons>} etats */
const frise = (etats) => h('div.frise-jalons', { role: 'list', 'aria-label': O.jalons },
  ...etats.map((e, i) => h('span.pas-jalon', { role: 'listitem', class: e.atteint ? 'atteint' : e.enCours ? 'en-cours' : '', 'aria-label': `${O.jalonN(i + 1, etats.length)} : ${String(lire(e.jalon, 'titre', ''))}, ${e.atteint ? O.atteint : e.enCours ? O.enCours : O.avenir}` },
    e.atteint ? '✓' : String(i + 1))));

/** Avancement d'un jalon : une jauge par critère. @param {ReturnType<typeof etatJalons>[number]} e */
const jauges = (e) => e.criteres.map((c, k) => {
  const a = e.avancement[k];
  return h('div', { style: 'display:flex;flex-direction:column;gap:4px' },
    h('div', { style: 'display:flex;justify-content:space-between;gap:8px;font-size:14px' }, h('span', texteCritere(c)), h('b', O.avance(a.blocs, a.requis))),
    h('span.jauge', h('span', { class: 'objectif', style: `width:${Math.min(100, Math.round(a.blocs / Math.max(1, a.requis) * 100))}%` })),
    c.reussite ? h('span.petit', O.taux(a.taux, c.reussite)) : null);
});

/**
 * Carte « Grand objectif » en tête de Progrès.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function carteObjectif(racine, retour) {
  const o = objectifActif();
  if (!o) return h('button.carte-lien.vide-lien', { on: { click: () => editeur(racine, retour) } },
    h('span.corps', h('b', O.fixer), h('span.petit', O.fixerAide)), h('span.fleche', '+'));
  const etats = etatJalons(jalonsDe(o), mesPassages(), coffre.trouver);
  void cocher(etats);
  const enCours = etats.find(e => e.enCours);
  const ech = Number(lire(o, 'echeance', 0));
  return h('button.carte.carte-bouton.carte-objectif', { on: { click: () => detail(racine, retour) } },
    h('h2', O.titre, h('span.petit', ech ? `${O.dIci(date(ech, { day: 'numeric', month: 'short', year: 'numeric' }))} · ${O.jours(joursRestants(ech))}` : '')),
    h('b', { style: 'font-size:18px' }, String(lire(o, 'titre', ''))),
    etats.length > 0 && frise(etats),
    enCours ? h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
      h('span.petit', { style: 'font-weight:700' }, `${O.jalonN(etats.indexOf(enCours) + 1, etats.length)} · ${String(lire(enCours.jalon, 'titre', ''))}${lire(enCours.jalon, 'date', 0) ? ' · ' + date(Number(lire(enCours.jalon, 'date', 0)), { day: 'numeric', month: 'short' }) : ''}`),
      ...jauges(enCours))
      : etats.length > 0 ? h('span.petit', O.tousAtteints) : null,
    h('span.voir', T.progres.voirDetail));
}

/**
 * Détail : l'objectif, ses critères, tous les jalons.
 * @param {HTMLElement} racine @param {() => void} retour
 */
function detail(racine, retour) {
  const o = objectifActif();
  if (!o) { retour(); return; }
  const ici = () => detail(racine, retour);
  const etats = etatJalons(jalonsDe(o), mesPassages(), coffre.trouver);
  /** @type {Critere[]} */
  const buts = lire(o, 'criteres', []);
  const ech = Number(lire(o, 'echeance', 0));
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', O.titre),
      h('button.btn.petit-btn', { on: { click: () => editeur(racine, ici) } }, O.modifier)),
    h('div.contenu',
      h('section.carte', h('b', { style: 'font-size:20px' }, String(lire(o, 'titre', ''))),
        ech > 0 && h('span.petit', `${O.dIci(date(ech, { day: 'numeric', month: 'long', year: 'numeric' }))} · ${O.jours(joursRestants(ech))}`),
        ...jauges({ jalon: o, criteres: buts, avancement: buts.map(c => avancementCritere(c, mesPassages(), coffre.trouver)), atteint: false, nouveau: false, enCours: true })),
      etats.length > 0 && h('div.groupe', h('span.titre', O.jalons),
        ...etats.map((e, i) => h('section.carte', { class: e.enCours ? 'jalon-en-cours' : '' },
          h('h2', h('span', { style: 'display:flex;align-items:center;gap:8px' }, h('span.pas-jalon', { class: e.atteint ? 'atteint' : e.enCours ? 'en-cours' : '' }, e.atteint ? '✓' : String(i + 1)), String(lire(e.jalon, 'titre', ''))),
            h('span.petit', [lire(e.jalon, 'date', 0) ? date(Number(lire(e.jalon, 'date', 0)), { day: 'numeric', month: 'short' }) : '', e.atteint ? O.atteint : e.enCours ? O.enCours : O.avenir].filter(Boolean).join(' · '))),
          ...(e.atteint ? [] : jauges(e))))))));
}

/**
 * Lignes de critères modifiables.
 * @param {Critere[]} liste @param {() => void} redessiner
 */
export function editeurCriteres(liste, redessiner) {
  return h('div', { style: 'display:flex;flex-direction:column;gap:10px' },
    ...liste.map((c, i) => {
      const cotes = COMMUNE[c.discipline];
      return h('div.critere',
        h('div.segments', { role: 'group', 'aria-label': T.seance.activite },
          ...(/** @type {const} */ (['bloc', 'voie'])).map(d => h('button', { 'aria-pressed': String(c.discipline === d), on: { click: () => { if (c.discipline !== d) { c.discipline = d; c.cote = COMMUNE[d][Math.min(5, COMMUNE[d].length - 1)]; } redessiner(); } } }, T.seance.activites[d]))),
        h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:8px' },
          h('label.champ', O.cote, h('select.choix-liste', { on: { change: (/** @type {Event} */ e) => { c.cote = /** @type {HTMLSelectElement} */ (e.target).value; } } }, ...cotes.map(x => h('option', { value: x, selected: x === c.cote }, x)))),
          h('label.champ', O.nb, h('select.choix-liste', { on: { change: (/** @type {Event} */ e) => { c.blocs = Number(/** @type {HTMLSelectElement} */ (e.target).value); } } }, ...[1, 2, 3, 4, 5, 6, 8, 10].map(n => h('option', { value: String(n), selected: n === c.blocs }, String(n))))),
          c.discipline === 'bloc' && h('label.champ', O.inclinaison, h('select.choix-liste', { on: { change: (/** @type {Event} */ e) => { c.inclinaison = /** @type {HTMLSelectElement} */ (e.target).value || undefined; } } },
            h('option', { value: '', selected: !c.inclinaison }, O.toutes), ...Object.entries(INCLINAISONS).map(([k, x]) => h('option', { value: k, selected: k === c.inclinaison }, x.nom)))),
          h('label.champ', O.reussite, h('select.choix-liste', { on: { change: (/** @type {Event} */ e) => { const v = Number(/** @type {HTMLSelectElement} */ (e.target).value); c.reussite = v || undefined; } } },
            h('option', { value: '0', selected: !c.reussite }, O.aucune), ...[30, 50, 70, 80].map(n => h('option', { value: String(n), selected: n === c.reussite }, `${n} %`))))),
        h('button.btn.petit-btn', { style: 'align-self:flex-end', on: { click: () => { liste.splice(i, 1); redessiner(); } } }, O.retirerCritere));
    }),
    h('button.btn.moyen.ajout', { on: { click: () => { liste.push({ discipline: 'bloc', cote: '6A', blocs: 3 }); redessiner(); } } }, O.plusCritere));
}

/**
 * Éditeur de l'objectif et de ses jalons (nouveau si aucun objectif actif).
 * @param {HTMLElement} racine @param {() => void} retour
 */
function editeur(racine, retour) {
  const o = objectifActif();
  const dansUnAn = new Date(); dansUnAn.setFullYear(dansUnAn.getFullYear() + 1);
  const e = {
    titre: o ? String(lire(o, 'titre', '')) : '',
    echeance: o ? Number(lire(o, 'echeance', dansUnAn.getTime())) : dansUnAn.getTime(),
    /** @type {Critere[]} */
    criteres: structuredClone(o ? lire(o, 'criteres', []) : []),
    /** @type {Array<{el?: Element, titre: string, date: number, criteres: Critere[], retire?: boolean}>} */
    jalons: o ? jalonsDe(o).sort((a, b) => Number(lire(a, 'ordre', 0)) - Number(lire(b, 'ordre', 0))).map(j => ({ el: j, titre: String(lire(j, 'titre', '')), date: Number(lire(j, 'date', 0)), criteres: structuredClone(lire(j, 'criteres', [])) })) : []
  };
  if (!e.criteres.length) e.criteres.push({ discipline: 'bloc', cote: '7A', blocs: 5 });
  const err = h('p.erreur', { role: 'alert' });
  const zone = h('div', { style: 'display:flex;flex-direction:column;gap:14px' });
  const dessiner = () => {
    const titre = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', value: e.titre, placeholder: O.titreExemple, maxlength: 80, on: { input: (/** @type {Event} */ ev) => { e.titre = /** @type {HTMLInputElement} */ (ev.target).value; } } }));
    const ech = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: iso(e.echeance), on: { change: (/** @type {Event} */ ev) => { const v = /** @type {HTMLInputElement} */ (ev.target).value; if (v) e.echeance = deIso(v); } } }));
    zone.replaceChildren(
      h('label.champ', O.enQuelquesMots, titre),
      h('label.champ', O.echeance, ech),
      h('div.groupe', h('span.titre', O.buts), h('span.petit', { style: 'padding-left:4px' }, O.butsAide), h('section.carte', editeurCriteres(e.criteres, dessiner))),
      h('div.groupe', h('span.titre', O.jalons),
        ...e.jalons.filter(j => !j.retire).map(j => h('section.carte', { style: 'gap:10px' },
          h('label.champ', O.jalonTitre, h('input.texte', { type: 'text', value: j.titre, placeholder: O.jalonExemple, maxlength: 60, on: { input: (/** @type {Event} */ ev) => { j.titre = /** @type {HTMLInputElement} */ (ev.target).value; } } })),
          h('label.champ', O.jalonDate, h('input.texte', { type: 'date', value: j.date ? iso(j.date) : '', on: { change: (/** @type {Event} */ ev) => { const v = /** @type {HTMLInputElement} */ (ev.target).value; j.date = v ? deIso(v) : 0; } } })),
          editeurCriteres(j.criteres, dessiner),
          h('button.btn.danger.moyen', { on: { click: () => { j.retire = true; dessiner(); } } }, O.retirerJalon))),
        h('button.btn.moyen.ajout', { on: { click: () => { const der = e.jalons.filter(j => !j.retire).at(-1); e.jalons.push({ titre: '', date: 0, criteres: [structuredClone(der?.criteres[0] ?? e.criteres[0] ?? { discipline: 'bloc', cote: '6A', blocs: 3 })] }); dessiner(); } } }, O.plusJalon)),
      o ? h('button.btn.danger.moyen', { on: { click: () => panneau(O.retirer, f => [h('p', { style: 'margin:0;line-height:1.45' }, O.retirerAide),
        h('button.btn.danger', { on: { click: async () => { for (const j of jalonsDe(o)) await changer(j, { supprime: true }); await changer(o, { supprime: true }); f(); message(O.retire); retour(); } } }, O.retirer)]) } }, O.retirer) : h('span'));
  };
  dessiner();
  const enregistrer = async () => {
    if (!e.titre.trim()) { err.textContent = O.titreManque; return; }
    if (!e.criteres.length) { err.textContent = O.critereManque; return; }
    const valeurs = { titre: e.titre.trim(), echeance: e.echeance, criteres: e.criteres, actif: true };
    const obj = o ? await changer(o, valeurs) : await ajouter('objectif', valeurs);
    let ordre = 0;
    for (const j of e.jalons) {
      if (j.retire) { if (j.el) await changer(j.el, { supprime: true }); continue; }
      const v = { objectif: obj.id, ordre: ordre++, titre: j.titre.trim() || `${O.jalon} ${ordre}`, date: j.date, criteres: j.criteres };
      if (j.el) await changer(j.el, v); else await ajouter('jalon', { ...v, atteint: 0 });
    }
    retour();
  };
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', o ? O.titre : O.fixer)),
    h('div.contenu', zone, err),
    h('div.bas', h('button.btn.principal', { on: { click: enregistrer } }, O.enregistrer))));
}
