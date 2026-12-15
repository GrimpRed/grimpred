// Grand objectif et jalons (v0.4) : une carte en tête de Progrès, un écran de
// détail, un éditeur. Un critère = n blocs (ou voies) différents réussis à une
// cote ou plus dure sur 4 semaines, avec inclinaison et réussite facultatives.
// Un jalon atteint le reste (l'app le coche une fois pour toutes).

import { h, afficher, panneau, message } from './dom.js';
import { T } from '../textes.js';
import { drapeau, section } from './tuiles.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, supprimer } from '../session.js';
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

export const objectifActif = () => coffre.liste('objectif').filter(o => o.carnet === monCarnet() && lire(o, 'actif', true) && !lire(o, 'avenir', false))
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

/** Q177 : les objectifs à venir, dans l'ordre où ils viendront. */
const objectifsAVenir = () => coffre.liste('objectif').filter(x => x.carnet === monCarnet() && lire(x, 'avenir', false))
  .sort((a, b) => Number(lire(a, 'echeance', 0)) - Number(lire(b, 'echeance', 0)));

/**
 * Mon objectif (Q102 à Q104) : carte ocre (titre, échéance, temps restant, critères
 * avec état), jalons en ligne du temps (drapeau, date, critères, « Bloc n »),
 * jalon en retard en orange avec « Décaler », objectif atteint → « Fixer le suivant »,
 * objectifs précédents repliés. ⋯ : Modifier l'objectif · + Jalon · Supprimer.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function ecranObjectif(racine, retour) {
  const o = objectifActif();
  if (!o) { editeurObjectif(racine, retour); return; }
  const ici = () => ecranObjectif(racine, retour);
  const etats = etatJalons(jalonsDe(o), mesPassages(), coffre.trouver);
  void cocher(etats);
  /** @type {Critere[]} */
  const buts = lire(o, 'criteres', []);
  const av = buts.map(c => avancementCritere(c, mesPassages(), coffre.trouver));
  const atteint = buts.length > 0 && av.every(x => x.atteint);
  const ech = Number(lire(o, 'echeance', 0));
  const mois = ech ? Math.max(0, Math.round(joursRestants(ech) / 30)) : 0;
  const blocs = coffre.liste('cycle').filter(c => c.carnet === monCarnet()).sort((x, y) => Number(lire(x, 'debut', 0)) - Number(lire(y, 'debut', 0)));
  const precedents = coffre.liste('objectif').filter(x => x.carnet === monCarnet() && x.id !== o.id && !lire(x, 'avenir', false));
  const avenir = objectifsAVenir();
  // Q177 : l'objectif atteint passe dans « passés » et le suivant à venir devient l'objectif en cours
  if (atteint && avenir.length) {
    void (async () => { await changer(o, { actif: false, atteintLe: Date.now() }); await changer(avenir[0], { actif: true, avenir: false }); message(O.suivantEnCours(String(lire(avenir[0], 'titre', '')))); ici(); })();
  }
  const auj = new Date().setHours(0, 0, 0, 0);
  const options = () => panneau(O.titre, fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); editeurObjectif(racine, ici); } } }, h('span.lib', O.modifierObjectif), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); editeurObjectif(racine, ici); } } }, h('span.lib', O.plusJalon), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); editeurObjectif(racine, ici, { avenir: true }); } } }, h('span.lib', O.plusAVenir), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); panneau(O.retirer, f => [h('p', { style: 'margin:0;line-height:1.45' }, O.retirerAide),
      h('button.btn.danger', { on: { click: async () => { const r = await supprimer([...jalonsDe(o), o]); f(); retour(); message(O.retire, { annuler: async () => { await r(); retour(); } }); } } }, O.retirer)]); } } },
      h('span.lib', { style: 'color:var(--echec-texte)' }, O.supprimerObjectif)))]);
  /** Q103 : décaler un jalon en retard (et les suivants si on veut). @param {number} i */
  const decaler = (i) => panneau(O.decaler, fermer => {
    const j = etats[i].jalon;
    const d0 = Number(lire(j, 'date', 0));
    const c = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'date', value: iso(Math.max(Date.now(), d0) + 28 * 86_400_000) }));
    const suivants = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', checked: true }));
    return [h('label.champ', O.nouvelleDate, c), h('label', { style: 'display:flex;gap:8px;align-items:center;font-size:15px' }, suivants, O.decalerSuivants),
      h('button.btn.principal', { on: { click: async () => {
        if (!c.value) return;
        const n = deIso(c.value), delta = n - d0;
        await changer(j, { date: n });
        if (suivants.checked) for (const e of etats.slice(i + 1)) { const d = Number(lire(e.jalon, 'date', 0)); if (d) await changer(e.jalon, { date: d + delta }); }
        fermer(); ici();
      } } }, T.enregistrer)];
  });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', O.titre), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      // R6 (0.7.1) : même style que Programme — passés repliés en haut, en cours détaillé, à venir repliés en bas
      precedents.length > 0 && section('objectif:passes', O.passes(precedents.length), '', () => precedents.map(p => h('div.ligne', h('span.lib', String(lire(p, 'titre', ''))),
        h('span.val', lire(p, 'atteintLe', 0) ? O.atteintLe(date(Number(lire(p, 'atteintLe', 0)), { month: 'short', year: 'numeric' })) : lire(p, 'echeance', 0) ? date(Number(lire(p, 'echeance', 0)), { month: 'short', year: 'numeric' }) : '')))),
      h('section.carte-ocre',
        h('span', { style: 'display:flex;font-size:11px;font-weight:800;letter-spacing:.06em' }, h('span', { style: 'flex:1' }, O.enCoursMaj), ech > 0 && !atteint ? h('span', { style: 'font-weight:600;letter-spacing:0' }, O.dansMois(mois)) : null),
        h('b.titre-ocre', { style: 'font-size:22px' }, String(lire(o, 'titre', ''))),
        atteint ? h('b', O.atteintLe(date(Date.now(), { day: 'numeric', month: 'long' })))
          : ech > 0 && h('span.petit', O.dIci(date(ech, { day: 'numeric', month: 'long', year: 'numeric' }))),
        ...buts.map((c, k) => h('span', { style: 'display:flex;flex-direction:column;gap:3px' },
          h('span', { style: 'font-size:14px;display:flex;justify-content:space-between;gap:8px' }, h('span', texteCritere(c)), h('b', av[k].atteint ? '✓' : O.avance(av[k].blocs, av[k].requis))),
          h('span.jauge-blanche', h('span', { style: `display:block;height:100%;border-radius:4px;background:#fff;width:${Math.round(100 * Math.min(1, av[k].requis ? av[k].blocs / av[k].requis : 0))}%` })))),
        !atteint && buts.some((_, k) => !av[k].atteint) && h('span', { style: 'background:rgba(255,255,255,.16);border-radius:10px;padding:8px 10px;font-size:13px' },
          h('b', O.pourAvancer), ' ', buts.map((c, k) => av[k].atteint ? '' : O.encore(av[k].requis - av[k].blocs, c.cote, c.discipline)).filter(Boolean).join(' · ')),
        atteint && h('button.btn.blanc', { style: 'align-self:flex-start', on: { click: async () => { await changer(o, { actif: false }); editeurObjectif(racine, retour); } } }, O.fixerSuivant)),
      etats.length > 0 && h('span.etiquette', O.jalons),
      ...etats.map((e, i) => {
        const d = Number(lire(e.jalon, 'date', 0));
        const retard = !e.atteint && d > 0 && d < auj;
        const bloc = blocs.find(b => String(lire(b, 'titre', '')) === String(lire(e.jalon, 'titre', '')));
        const etat = e.atteint ? 'passee' : e.enCours ? 'actuelle' : 'future';
        return h('section.semaine-fil.jalon-fil', { class: `${etat}${retard ? ' en-retard' : ''}` },
          h('span.rond-fil', { 'aria-hidden': 'true' }, e.atteint ? '✓' : ''),
          h('button.carte.jalon-carte', { on: { click: () => editeurObjectif(racine, ici) } },
            h('span.ligne-titre-carte', h('b', { style: 'display:inline-flex;align-items:center;gap:6px' }, drapeau(), String(lire(e.jalon, 'titre', ''))),
              h('span.petit', e.atteint && lire(e.jalon, 'atteint', 0) ? O.atteintLe(date(Number(lire(e.jalon, 'atteint', 0)), { day: 'numeric', month: 'short' })) : d ? date(d, { day: 'numeric', month: 'short' }) : '')),
            ...e.criteres.map((c, k) => h('span', { style: 'font-size:13px;display:flex;justify-content:space-between;gap:8px' }, h('span', texteCritere(c)), h('b', e.atteint || e.avancement[k].atteint ? '✓' : O.avance(e.avancement[k].blocs, e.avancement[k].requis)))),
            bloc && h('span.petit', T.prog.blocN(blocs.indexOf(bloc) + 1) + (e.enCours ? ` · ${O.enCours}` : '')),
            retard && h('span.retard', O.enRetard)),
          retard && h('button.btn.tonal.petit-btn', { style: 'align-self:flex-start', on: { click: () => decaler(i) } }, O.decaler));
      }),
      avenir.length > 0 && section('objectif:avenir', O.aVenirN(avenir.length), String(lire(avenir[0], 'titre', '')), () => avenir.map(p => h('button.ligne', { on: { click: () => editeurObjectif(racine, ici, { cible: p }) } },
        h('span.lib', String(lire(p, 'titre', ''))), h('span.val', (lire(p, 'echeance', 0) ? date(Number(lire(p, 'echeance', 0)), { month: 'short', year: 'numeric' }) + ' ' : '') + '›')))))));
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
export function editeurObjectif(racine, retour, opts = /** @type {{cible?: Element, avenir?: boolean}} */ ({})) {
  const o = opts.cible ?? (opts.avenir ? undefined : objectifActif());
  // Q177 : un nouvel objectif « à venir » attend que l'objectif en cours soit atteint
  const aVenir = !o && !!opts.avenir && !!objectifActif();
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
        h('button.btn.danger', { on: { click: async () => { const r = await supprimer([...jalonsDe(o), o]); f(); retour(); message(O.retire, { annuler: async () => { await r(); retour(); } }); } } }, O.retirer)]) } }, O.retirer) : h('span'));
  };
  dessiner();
  const enregistrer = async () => {
    if (!e.titre.trim()) { err.textContent = O.titreManque; return; }
    if (!e.criteres.length) { err.textContent = O.critereManque; return; }
    /** @type {Record<string, unknown>} */
    const valeurs = { titre: e.titre.trim(), echeance: e.echeance, criteres: e.criteres };
    if (!o) Object.assign(valeurs, aVenir ? { actif: false, avenir: true } : { actif: true });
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
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', o ? O.titre : aVenir ? O.plusAVenirTitre : O.fixer)),
    h('div.contenu', zone, err),
    h('div.bas', h('button.btn.principal', { on: { click: enregistrer } }, O.enregistrer))));
}
