// Bilan de séance (décisions du 8/12/2026) : résumé calculé, effort 1 à 10 en
// jauge vert → rouge (A'), forme du jour en couleurs + batterie (3'),
// compléter les passages, projets à retenter, ce que j'ai appris (santé),
// pour la prochaine fois, distance (course). Tout est facultatif.

import { h, afficher, picto, PICTOS, panneau } from './dom.js';
import { T } from '../textes.js';
import { carteEnGros } from './engros.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet } from '../session.js';
import { lire } from '../noyau/modele.js';
import { resume, hm, premiereReussite } from '../noyau/calculs.js';
import { planCourt } from './programme.js';
import { passagesDe, ecranSeance, panneauDouleur } from './seance.js';
import { nomDuBloc, court } from './tuile.js';
import { teinte } from '../noyau/echelles.js';

/** @typedef {import('../noyau/modele.js').Element} Element */

const B = T.bilan;
export const EFFORT = ['#218529', '#2F8521', '#448321', '#577E20', '#6A7C1F', '#7A781F', '#8D7223', '#A16828', '#A34E29', '#A33329'];
export const FORME = /** @type {const} */ ({ fatigue: { fond: '#B3362B', w: 4 }, normal: { fond: '#7A781F', w: 10 }, forme: { fond: '#2E7D32', w: 16 } });

const SVG = 'http://www.w3.org/2000/svg';
/** Dessin de batterie (forme du jour). @param {number} remplissage */
export function batterie(remplissage) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('width', '26'); s.setAttribute('height', '14'); s.setAttribute('viewBox', '0 0 26 14'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('fill', 'none');
  s.innerHTML = `<rect x="1" y="1" width="21" height="12" rx="3" stroke="currentColor" stroke-width="1.8"/><rect x="23" y="4.5" width="2" height="5" rx="1" fill="currentColor"/><rect x="3.5" y="3.5" width="${remplissage}" height="7" rx="1.5" fill="currentColor"/>`;
  return s;
}

/** @param {number} t */
const heure = (t) => new Date(t).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });

/**
 * @param {HTMLElement} racine
 * @param {string} id
 * @param {() => void} retour
 */
export function ecranBilan(racine, id, retour) {
  const seance = coffre.trouver(id);
  if (!seance) { retour(); return; }
  const act = String(lire(seance, 'activite', 'bloc'));
  const ps = passagesDe(id);
  const r = resume(seance, ps, coffre.trouver);
  const salle = coffre.trouver(String(lire(seance, 'salle', '')));
  /** @type {{effort: number, forme: string, appris: string, prochaineFois: string, distance: string, causes: Record<string, string>, ressentis: Record<string, string>, projets: Record<string, boolean>}} */
  const etat = {
    effort: Number(lire(seance, 'effort', 0)), forme: String(lire(seance, 'forme', '')),
    appris: String(lire(seance, 'appris', '')), prochaineFois: String(lire(seance, 'prochaineFois', '')), distance: String(lire(seance, 'distance', '')),
    causes: {}, ressentis: {}, projets: {}
  };
  const mesProjets = coffre.liste('projet').filter(p => p.carnet === monCarnet());

  // effort : jauge A'
  const jauge = h('div.boites', { role: 'radiogroup', 'aria-label': B.effort, style: 'grid-template-columns:repeat(10,1fr);gap:4px' });
  const dessinerJauge = () => jauge.replaceChildren(...EFFORT.map((c, i) => {
    const n = i + 1, plein = n <= etat.effort;
    return h('button.boite.effort', { role: 'radio', 'aria-checked': String(n === etat.effort), 'aria-label': B.effortN(n),
      style: plein ? `background:${c};border-color:${c};color:#fff` : '', class: n === etat.effort ? 'choisi' : '',
      on: { click: () => { etat.effort = n; dessinerJauge(); } } }, String(n));
  }));
  dessinerJauge();

  // forme : 3'
  const formes = h('div.boites', { role: 'radiogroup', 'aria-label': B.forme, style: 'grid-template-columns:repeat(3,1fr)' });
  const dessinerFormes = () => formes.replaceChildren(...Object.entries(FORME).map(([k, f]) =>
    h('button.boite.forme', { role: 'radio', 'aria-checked': String(etat.forme === k), style: `background:${f.fond};border-color:${f.fond};color:#fff`, class: etat.forme === k ? 'choisi' : '',
      on: { click: () => { etat.forme = etat.forme === k ? '' : k; dessinerFormes(); } } }, batterie(f.w), B.formes[/** @type {keyof typeof B.formes} */ (k)])));
  dessinerFormes();

  // compléter les passages
  // Q31 : le plus récent en haut
  const aPreciser = [...ps].reverse().filter(p => !lire(p, 'enGros', false)).filter(p => (lire(p, 'resultat') === 'echec' && !lire(p, 'cause', '')) || (lire(p, 'resultat') === 'ok' && !lire(p, 'ressenti', '')));
  /** Q154 : « flash », « à vue » ou « après travail » sur la première réussite d'un bloc. @param {Element} p */
  const styleDe = (p) => {
    const b = String(lire(p, 'bloc', ''));
    if (!b || lire(p, 'resultat') !== 'ok') return '';
    const pr = premiereReussite(coffre.liste('passage').filter(x => lire(x, 'bloc') === b && x.carnet === p.carnet));
    return pr && pr.heure === Number(lire(p, 'heure', 0)) ? T.seance.styles[pr.style] : '';
  };
  const premieres = ps.filter(p => styleDe(p));
  /** @param {Element} p */
  const lignePassage = (p) => {
    const ok = lire(p, 'resultat') === 'ok';
    const b = coffre.trouver(String(lire(p, 'bloc', '')));
    const c = teinte(String(b ? lire(b, 'couleur', 'blanc') : 'blanc'), String(b ? lire(b, 'nuance', '') : ''));
    const choix = ok ? T.seance.ressentis : B.causes;
    const cible = ok ? etat.ressentis : etat.causes;
    const groupe = h('div.rangee', { role: 'group', 'aria-label': ok ? B.aisance : B.cause, style: 'gap:6px' });
    groupe.append(...Object.entries(choix).map(([k, lib]) => h('button.boite', { 'aria-pressed': 'false', style: 'flex:none;padding:0 12px;min-height:40px;font-size:13px',
      on: { click: (/** @type {Event} */ e) => { cible[p.id] = cible[p.id] === k ? '' : k; groupe.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget && cible[p.id] === k))); } } }, lib)));
    return h('div', { style: 'padding:10px 14px;border-top:1px solid var(--sep);display:flex;flex-direction:column;gap:8px' },
      h('div', { style: 'display:flex;align-items:center;gap:10px;font-size:14px' },
        // V9 (0.6.5) : le résultat en petit rond devant, comme dans le fil
        h('span.marque-ligne', { class: ok ? 'ok' : 'echec', 'aria-hidden': 'true' }, ok ? '✓' : '✗'),
        h('span.mini', { style: `background:${c.fond};color:${c.encre}` }, court(String(b ? lire(b, 'niveau', '') : lire(p, 'cote', '')))),
        h('span', { style: 'flex:1;font-weight:600' }, b ? nomDuBloc(b) : T.seance.sansBloc(String(lire(p, 'cote', '')))),
        styleDe(p) && h('span.pilule-style', styleDe(p))),
      groupe);
  };

  // projets à retenter : les blocs échoués de la séance
  const echoues = [...new Set(ps.filter(p => lire(p, 'resultat') === 'echec' && lire(p, 'bloc', '')).map(p => String(lire(p, 'bloc'))))];
  const projetsZone = h('div.rangee', { style: 'gap:8px' }, ...echoues.map(idb => {
    const b = /** @type {Element} */ (coffre.trouver(idb));
    const deja = mesProjets.find(p => lire(p, 'bloc') === idb);
    etat.projets[idb] = deja ? Boolean(lire(deja, 'actif', false)) : false;
    const btn = h('button.boite', { 'aria-pressed': String(etat.projets[idb]), style: 'flex:none;padding:0 12px', on: { click: () => { etat.projets[idb] = !etat.projets[idb]; btn.setAttribute('aria-pressed', String(etat.projets[idb])); } } }, nomDuBloc(b));
    return btn;
  }));

  const appris = /** @type {HTMLTextAreaElement} */ (h('textarea.texte', { rows: 3, maxlength: 500, 'aria-label': B.appris, on: { input: (/** @type {Event} */ e) => { etat.appris = /** @type {HTMLTextAreaElement} */ (e.target).value; } } }));
  appris.value = etat.appris;
  const prochaine = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', maxlength: 120, value: etat.prochaineFois, 'aria-label': B.prochaineFois, on: { input: (/** @type {Event} */ e) => { etat.prochaineFois = /** @type {HTMLInputElement} */ (e.target).value; } } }));
  const distance = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'text', inputmode: 'decimal', maxlength: 6, value: etat.distance, 'aria-label': B.distance, on: { input: (/** @type {Event} */ e) => { etat.distance = /** @type {HTMLInputElement} */ (e.target).value; } } }));

  const corrigerHeures = () => panneau(B.heures, fermer => {
    const v = (/** @type {number} */ t) => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(11, 16);
    const deb = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'time', value: v(Number(lire(seance, 'debut', 0))) }));
    const fin = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'time', value: v(Number(lire(seance, 'fin', Date.now()))) }));
    const regler = (/** @type {number} */ base, /** @type {string} */ hhmm) => { const d = new Date(base); const [a, b] = hhmm.split(':').map(Number); d.setHours(a, b, 0, 0); return d.getTime(); };
    return [h('label.champ', B.debut, deb), h('label.champ', B.finH, fin),
      h('button.btn.principal', { on: { click: async () => {
        const d = regler(Number(lire(seance, 'debut', 0)), deb.value); let f = regler(Number(lire(seance, 'debut', 0)), fin.value);
        if (f <= d) f += 86_400_000;
        await changer(seance, { debut: d, fin: f }); fermer(); ecranBilan(racine, id, retour);
      } } }, T.enregistrer)];
  });

  /** @param {boolean} fait */
  const enregistrer = async (fait) => {
    const s = /** @type {Element} */ (coffre.trouver(id));
    /** @type {Record<string, unknown>} */
    const v = { bilanFait: fait };
    if (etat.effort) v.effort = etat.effort;
    if (etat.forme !== String(lire(s, 'forme', ''))) v.forme = etat.forme;
    for (const k of /** @type {const} */ (['appris', 'prochaineFois', 'distance'])) if (etat[k] !== String(lire(s, k, ''))) v[k] = etat[k].trim();
    await changer(s, v);
    for (const p of ps) {
      if (etat.causes[p.id]) await changer(p, { cause: etat.causes[p.id] });
      if (etat.ressentis[p.id]) await changer(p, { ressenti: etat.ressentis[p.id] });
    }
    for (const [idb, actif] of Object.entries(etat.projets)) {
      const deja = mesProjets.find(p => lire(p, 'bloc') === idb);
      if (deja && Boolean(lire(deja, 'actif', false)) !== actif) await changer(deja, { actif });
      else if (!deja && actif) await ajouter('projet', { bloc: idb, actif: true });
    }
    retour();
  };

  const debut = Number(lire(seance, 'debut', 0)), finT = Number(lire(seance, 'fin', 0));
  const douleurs = coffre.liste('douleur').filter(d => lire(d, 'seance') === id);
  const reprendre = async () => { await changer(seance, { fin: 0, bilanFait: false }); ecranSeance(racine, id, { retour, bilan: (/** @type {string} */ i) => ecranBilan(racine, i, retour) }); };
  const plan = planCourt(seance);
  const chiffre = (/** @type {string} */ v, /** @type {string} */ l) => h('span.chiffre-act', h('b', v), h('span', l));
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: () => enregistrer(Boolean(lire(seance, 'bilanFait', false))) } }, '‹'),
      h('h1', B.titreCourt)),
    h('div.contenu',
      // Q72 : on a fini trop tôt
      !lire(seance, 'groupe', '') && h('button.ligne-rappels', { on: { click: reprendre } }, h('b', { style: 'flex:1' }, B.reprendre), h('span.fleche', '›')),
      // Q78 : en-tête à la couleur de l'activité
      h('section.entete-act', { class: act },
        h('span.ligne-titre', { style: 'justify-content:space-between' }, h('b', new Date(debut).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'short' })),
          h('button.btn.contour-blanc.petit-btn', { 'aria-label': B.heures, on: { click: corrigerHeures } }, `${heure(debut)} – ${finT ? heure(finT) : '…'} ✎`)),
        salle && h('span.petit', String(lire(salle, 'nom', ''))),
        h('div.chiffres-act',
          chiffre(hm(r.duree), B.duree),
          (act === 'bloc' || act === 'voie') && chiffre(`${r.ok}/${r.passages}`, B.reussisEssayes),
          r.meilleure && chiffre(r.meilleure.eq, B.meilleureCourt),
          plan && chiffre(plan, B.plan))),
      lire(seance, 'finAuto', false) && h('div.rappel', { style: 'padding:10px 12px' }, h('span', B.finAuto)),
      // Q78 : effort et forme dans une seule carte
      h('section.carte', h('h2', B.commentCetait, h('span.petit', B.facultatif)),
        h('span.etiquette', B.effort), jauge, h('div', { style: 'display:flex;justify-content:space-between', class: 'petit' }, h('span', B.tresFacile), h('span', B.maximal)),
        h('span.etiquette', B.forme), formes),
      // Q79 : douleurs
      h('section.carte', { style: 'flex-direction:row;align-items:center;gap:10px' },
        h('b', { style: 'flex:1' }, douleurs.length ? `${T.seance.douleur} : ${douleurs.map(d => `${T.seance.zones[/** @type {keyof typeof T.seance.zones} */ (lire(d, 'zone', 'autre'))].toLowerCase()} ${lire(d, 'intensite', 0)}/10`).join(', ')}` : B.aucuneDouleur),
        h('button.btn.ajout.petit-btn', { 'aria-label': T.seance.noterDouleur, on: { click: () => panneauDouleur(id, () => ecranBilan(racine, id, retour), finT || debut) } }, '+')),
      act === 'course' && h('section.carte', h('h2', B.distance), distance),
      aPreciser.length > 0 && h('section.repli', { 'open-repli': '' }, h('div.tete', { style: 'min-height:48px;display:flex;align-items:center;gap:10px;padding:0 14px;background:var(--tete);font-weight:700' }, h('span', { style: 'flex:1' }, B.completer), h('span.resume', B.aPreciser(aPreciser.length))), ...aPreciser.map(lignePassage)),
      // Q154 : les premières réussites de la séance, avec flash, à vue ou après travail
      premieres.length > 0 && h('section.carte', { style: 'gap:6px' }, h('h2', B.premieres),
        ...premieres.map(p => { const b = coffre.trouver(String(lire(p, 'bloc', ''))); return h('div', { style: 'display:flex;align-items:center;gap:10px;font-size:14px;min-height:32px' },
          h('span', { style: 'flex:1;font-weight:600' }, b ? nomDuBloc(b) : ''), h('span.pilule-style', styleDe(p))); })),
      // Q162 : « En gros »
      carteEnGros(seance),
      echoues.length > 0 && h('section.carte', h('h2', B.projets), h('p.petit', { style: 'margin:0' }, B.projetsAide), projetsZone),
      // Q80 : « Pour la prochaine fois » avant « Ce que j'ai appris »
      h('section.carte', h('h2', B.prochaineFois), h('p.petit', { style: 'margin:0' }, B.prochaineAide), prochaine),
      h('section.carte', h('h2', B.appris, h('span.petit', { style: 'display:flex;align-items:center;gap:4px' }, picto(PICTOS.cadenas, { taille: 12 }), B.prive)), appris)),
    h('div.bas.rangee',
      h('button.btn', { on: { click: () => enregistrer(false) } }, B.plusTard),
      h('button.btn.principal', { on: { click: () => enregistrer(true) } }, T.enregistrer))));
}
