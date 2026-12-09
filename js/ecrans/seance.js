// La séance (décisions du 8/12/2026) : démarrer depuis Aujourd'hui (panneau),
// noter au pouce (panneau en bas, grille qui ne bouge pas, 4 tuiles par ligne),
// fil de séance sous le chrono avec ↶, secteurs en segments, « + bloc » et
// « + cote sans bloc », ressenti 5 s après ✓, chrono avec pause, minuteur de
// repos, douleur, fin de séance → bilan. Jamais de message après un passage.

import { h, afficher, picto, PICTOS, panneau, message } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, choisirCarnet, proprietaire } from '../session.js';
import { estCoach, grimpeurs, grimpeurDe, pastille } from './coach.js';
import { nouvelId } from '../noyau/ids.js';
import { lire } from '../noyau/modele.js';
import { duree, chrono } from '../noyau/calculs.js';
import { duJour, seanceDe, etapesDe } from '../noyau/plan.js';
import { prevues, ligneAFaire, prevueDe } from './programme.js';
import { teinte } from '../noyau/echelles.js';
import { tuile, nomDuBloc, court } from './tuile.js';
import { disciplinesDe, echelleDe, blocsDe, secteursDe, panneauBloc } from './salles.js';
import { vibrer } from '../adaptateurs/vibrer.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {'bloc'|'voie'|'maison'|'course'} Activite */

const X = T.seance;
const ACTIVITES = /** @type {const} */ (['bloc', 'voie', 'maison', 'course']);

/** @type {number|undefined} */
let minuterie;

/**
 * Panneau « Nouvelle séance ». Avec une séance prévue (v0.4), l'activité et la
 * salle viennent du plan ; s'il y en a une aujourd'hui, on peut la suivre ou
 * faire une séance libre.
 * @param {(seance: Element) => void} fini
 * @param {Element} [prevueChoisie]
 */
export function demarrerSeance(fini, prevueChoisie) {
  const profil = coffre.liste('profil').find(p => p.carnet === monCarnet());
  const salles = coffre.liste('salle');
  const duJourListe = duJour(prevues(), coffre.liste('seance').filter(s => s.carnet === monCarnet())).aujourdhui.filter(p => !seanceDe(p, coffre.liste('seance')));
  /** @type {{activite: Activite, salle: string, assurage: string, prevue: Element|undefined}} */
  const etat = {
    activite: /** @type {Activite} */ (profil ? lire(profil, 'discipline', 'bloc') : 'bloc'),
    salle: '',
    assurage: 'moulinette',
    prevue: prevueChoisie ?? duJourListe[0]
  };
  // R20 : la salle proposée est la dernière utilisée pour cette activité ;
  // le profil ne sert que tant qu'aucune séance n'a été faite.
  const salleDe = (/** @type {Activite} */ a) => {
    const derniere = coffre.liste('seance').filter(s => s.carnet === monCarnet() && String(lire(s, 'activite', '')) === a && lire(s, 'salle', ''))
      .sort((x, y) => Number(lire(y, 'debut', 0)) - Number(lire(x, 'debut', 0)))[0];
    const id = derniere ? String(lire(derniere, 'salle', '')) : String(profil ? lire(profil, 'salle', '') : '');
    return salles.some(s => s.id === id) ? id : '';
  };
  etat.salle = salleDe(etat.activite);
  const suivrePlan = (/** @type {Element|undefined} */ p) => {
    etat.prevue = p;
    if (p) { etat.activite = /** @type {Activite} */ (lire(p, 'activite', etat.activite)); if (lire(p, 'salle', '')) etat.salle = String(lire(p, 'salle', '')); }
  };
  suivrePlan(etat.prevue);
  const choixPlan = duJourListe.length > 0 || prevueChoisie;
  const derniere = coffre.liste('seance').filter(s => s.carnet === monCarnet() && lire(s, 'prochaineFois', '')).sort((a, b) => Number(lire(b, 'debut', 0)) - Number(lire(a, 'debut', 0)))[0];
  const zone = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
  // v0.6 : séance de groupe (coach) — les carnets des grimpeurs présents.
  /** @type {Set<string>} */
  const groupe = new Set();
  const avecGroupe = estCoach() && grimpeurs().length > 0;
  const dessiner = () => {
    const avecSalle = etat.activite === 'bloc' || etat.activite === 'voie';
    const sallesOk = salles.filter(s => disciplinesDe(s).includes(/** @type {any} */ (etat.activite)));
    if (avecSalle && !sallesOk.some(s => s.id === etat.salle)) etat.salle = sallesOk[0]?.id ?? '';
    const options = prevueChoisie ? [prevueChoisie] : duJourListe;
    zone.replaceChildren(...[
      avecGroupe && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', T.coach.groupe),
        h('div.rangee-initiales', { role: 'group', 'aria-label': T.coach.groupe },
          ...[proprietaire(), ...grimpeurs().map(g => String(lire(g, 'carnetId', '')))].map(c => h('button.initiale-btn', { 'aria-pressed': String(groupe.has(c)), 'aria-label': c === proprietaire() ? T.coach.monCarnet : String(lire(/** @type {Element} */ (grimpeurDe(c)), 'prenom', '')),
            on: { click: () => { if (groupe.has(c)) groupe.delete(c); else groupe.add(c); dessiner(); } } }, pastille(grimpeurDe(c), groupe.has(c)), h('span', c === proprietaire() ? T.coach.monCarnet : String(lire(/** @type {Element} */ (grimpeurDe(c)), 'prenom', '')))))),
        groupe.size > 0 && h('span.petit', T.coach.groupeAide)),
      groupe.size === 0 && choixPlan && h('div.segments', { role: 'group', 'aria-label': T.plan.suivre },
        ...options.map(p => h('button', { 'aria-pressed': String(etat.prevue?.id === p.id), on: { click: () => { suivrePlan(p); dessiner(); } } }, String(lire(p, 'titre', T.plan.suivre)))),
        h('button', { 'aria-pressed': String(!etat.prevue), on: { click: () => { etat.prevue = undefined; dessiner(); } } }, T.plan.libre)),
      etat.prevue && h('span.petit', [T.plan.nEtapes(etapesDe(etat.prevue).length), String(lire(etat.prevue, 'consigne', ''))].filter(Boolean).join(' · ')),
      h('div.boites', { role: 'group', 'aria-label': X.activite, style: 'grid-template-columns:repeat(4,1fr)' },
        ...ACTIVITES.map(a => h('button.boite.activite', { class: a, 'aria-pressed': String(etat.activite === a), style: 'min-height:64px;flex-direction:column', on: { click: () => { etat.activite = a; etat.salle = salleDe(a); dessiner(); } } },
          picto(PICTOS[a], { taille: 22 }), X.activites[a]))),
      avecSalle && (sallesOk.length
        ? h('label.champ', X.salle, h('select.choix-liste', { on: { change: (/** @type {Event} */ e) => { etat.salle = /** @type {HTMLSelectElement} */ (e.target).value; } } },
          ...sallesOk.map(s => h('option', { value: s.id, selected: s.id === etat.salle }, String(lire(s, 'nom', ''))))))
        : h('p.aide', X.sansSalle)),
      etat.activite === 'voie' && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', X.assurage),
        h('div.segments', { role: 'group', 'aria-label': X.assurage }, ...Object.entries(X.assurages).map(([k, lib]) =>
          h('button', { 'aria-pressed': String(etat.assurage === k), on: { click: () => { etat.assurage = k; dessiner(); } } }, lib))))
    ].filter(x => x instanceof Node));
  };
  dessiner();
  panneau(X.nouvelle, fermer => [
    zone,
    derniere && h('div.rappel', { style: 'padding:10px 12px;gap:2px' }, h('b', X.pourAujourdhui), h('span', String(lire(derniere, 'prochaineFois', '')))),
    h('button.btn.principal', { style: 'min-height:56px', on: { click: async () => {
      const avecSalle = etat.activite === 'bloc' || etat.activite === 'voie';
      if (groupe.size > 0) {
        const g = nouvelId();
        const ici = monCarnet();
        /** @type {Element[]} */
        const crees = [];
        for (const c of groupe) {
          choisirCarnet(c);
          crees.push(await ajouter('seance', { activite: etat.activite, salle: avecSalle ? etat.salle : '', debut: Date.now(), pauses: [], assurage: etat.activite === 'voie' ? etat.assurage : '', bilanFait: false, prevue: '', etapesFaites: [], etapesPlusTard: [], groupe: g }));
        }
        choisirCarnet(ici);
        fermer(); fini(crees[0]); return;
      }
      const s = await ajouter('seance', { activite: etat.activite, salle: avecSalle ? etat.salle : '', debut: Date.now(), pauses: [], assurage: etat.activite === 'voie' ? etat.assurage : '', bilanFait: false, prevue: etat.prevue?.id ?? '', etapesFaites: [], etapesPlusTard: [] });
      fermer(); fini(s);
    } } }, X.commencer)
  ]);
}

/**
 * Passages d'une séance, du plus ancien au plus récent.
 * @param {string} idSeance
 */
export const passagesDe = (idSeance) => coffre.liste('passage').filter(p => lire(p, 'seance') === idSeance).sort((a, b) => Number(lire(a, 'heure', 0)) - Number(lire(b, 'heure', 0)));

/** @param {string} idBloc */
const passagesDuBloc = (idBloc) => coffre.liste('passage').filter(p => lire(p, 'bloc') === idBloc && p.carnet === monCarnet());

/**
 * Marque d'un bloc pour cette séance : ✓ / ✓3, s, ✗ / ✗2, ou ✓ « Enfin ! » (premier ✓ après au moins 2 ✗).
 * @param {Element[]} ici  passages de la séance sur ce bloc
 * @param {Element[]} tous passages de toujours sur ce bloc
 * @returns {HTMLElement|null}
 */
function marque(ici, tous) {
  if (!ici.length) return null;
  const ok = ici.filter(p => lire(p, 'resultat') === 'ok').length;
  const ech = ici.filter(p => lire(p, 'resultat') === 'echec').length;
  if (ok) {
    const premierOk = tous.filter(p => lire(p, 'resultat') === 'ok').sort((a, b) => Number(lire(a, 'heure', 0)) - Number(lire(b, 'heure', 0)))[0];
    const avant = tous.filter(p => lire(p, 'resultat') === 'echec' && Number(lire(p, 'heure', 0)) < Number(lire(premierOk, 'heure', 0))).length;
    const enfin = ici.includes(premierOk) && avant >= 2;
    return h('span.marque.ok', { class: enfin ? 'enfin' : '', 'aria-hidden': 'true' }, ok > 1 ? `✓${ok}` : '✓');
  }
  if (ici.some(p => lire(p, 'resultat') === 'sec')) return h('span.marque.sec', { 'aria-hidden': 'true' }, 's');
  return h('span.marque.echec', { 'aria-hidden': 'true' }, ech > 1 ? `✗${ech}` : '✗');
}

/**
 * Écran de séance.
 * @param {HTMLElement} racine
 * @param {string} id
 * @param {{retour: () => void, bilan: (id: string) => void}} nav
 * @param {{choisi?: string, cote?: string, secteur?: string, ressenti?: string}} [vue]
 */
export function ecranSeance(racine, id, nav, vue = {}) {
  clearInterval(minuterie);
  const seance = coffre.trouver(id);
  if (!seance || lire(seance, 'fin', 0)) { nav.retour(); return; }
  choisirCarnet(seance.carnet);   // ce qui est noté va dans le carnet de cette séance (v0.6)
  const groupeId = String(lire(seance, 'groupe', ''));
  const membres = groupeId ? coffre.liste('seance').filter(x => lire(x, 'groupe', '') === groupeId && !lire(x, 'fin', 0)) : [];
  const act = /** @type {Activite} */ (lire(seance, 'activite', 'bloc'));
  const grimpe = act === 'bloc' || act === 'voie';
  const salle = grimpe ? coffre.trouver(String(lire(seance, 'salle', ''))) : undefined;
  const echelle = salle ? echelleDe(salle, /** @type {any} */ (act)) : [];
  const ps = passagesDe(id);
  /** @type {Array<{debut: number, fin?: number}>} */
  const pauses = lire(seance, 'pauses', []);
  const enPause = pauses.some(p => !p.fin);
  const ici = (/** @type {typeof vue} */ v = {}) => ecranSeance(racine, id, nav, { secteur: vue.secteur, ...v });

  // chrono, repos
  const affChrono = h('span.chrono', { 'aria-live': 'off' }, chrono(duree(seance)));
  const finRepos = Number(sessionStorage.getItem('repos-' + id) || 0);
  const affRepos = h('span.repos');
  const tic = () => {
    affChrono.textContent = chrono(duree(seance));
    const reste = finRepos - Date.now();
    if (finRepos && reste > 0) affRepos.textContent = X.reposReste(chrono(reste));
    else if (finRepos && reste <= 0 && affRepos.textContent) { affRepos.textContent = ''; sessionStorage.removeItem('repos-' + id); vibrer(); }
  };
  tic();
  if (!enPause) minuterie = window.setInterval(tic, 1000);

  const pause = async () => {
    const p = pauses.map(x => ({ ...x }));
    if (enPause) /** @type {any} */ (p[p.length - 1]).fin = Date.now(); else p.push({ debut: Date.now() });
    await changer(seance, { pauses: p });
    ici({});
  };
  const repos = () => panneau(X.repos, fermer => [1, 2, 3, 4, 5].map(m => h('button.boite', { style: 'min-height:48px;font-size:15px', on: { click: () => { sessionStorage.setItem('repos-' + id, String(Date.now() + m * 60_000)); fermer(); ici({}); } } }, X.minutes(m))));

  // noter
  /** @param {'ok'|'sec'|'echec'} r */
  const noter = async (r) => {
    /** @type {Record<string, unknown>} */
    const v = { seance: id, resultat: r, heure: Date.now(), discipline: act, salle: salle?.id ?? '' };
    if (vue.choisi) v.bloc = vue.choisi; else v.cote = vue.cote;
    if (act === 'voie') v.assurage = lire(seance, 'assurage', '');
    const p = await ajouter('passage', v);
    ici(r === 'ok' ? { ressenti: p.id } : {});
  };
  const annulerDernier = async () => {
    const d = ps[ps.length - 1];
    if (d) { await changer(d, { supprime: true }); ici({}); }
  };
  const plus = () => {
    const dernier = ps[ps.length - 1];
    panneau(X.plusTitre, fermer => [
      dernier && lire(dernier, 'resultat') === 'sec' && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', X.nbRepos),
        h('div.boites', { style: 'grid-template-columns:repeat(3,1fr)' }, ...['1', '2', '3+'].map(n => h('button.boite', { 'aria-pressed': String(lire(dernier, 'repos', '') === n), on: { click: async () => { await changer(dernier, { repos: n }); fermer(); } } }, n)))),
      act === 'voie' && h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', X.assurageSeance),
        h('div.boites', { style: 'grid-template-columns:repeat(3,1fr)' }, ...Object.entries(X.assurages).map(([k, lib]) => h('button.boite', { 'aria-pressed': String(lire(seance, 'assurage', '') === k), on: { click: async () => { await changer(seance, { assurage: k }); fermer(); ici({}); } } }, lib)))),
      h('button.btn.moyen', { on: { click: () => { fermer(); douleur(); } } }, X.douleur)
    ]);
  };
  const douleur = () => panneauDouleur(id);

  // grille
  const secteurs = salle ? secteursDe(salle.id, /** @type {any} */ (act)) : [];
  const projets = new Set(coffre.liste('projet').filter(p => p.carnet === monCarnet() && lire(p, 'actif', false)).map(p => String(lire(p, 'bloc', ''))));
  const blocs = salle ? blocsDe(salle.id).filter(b => lire(b, 'discipline', 'bloc') === act && !lire(b, 'archive', false) && (!vue.secteur || lire(b, 'secteur', '') === vue.secteur))
    .sort((a, b) => (projets.has(b.id) ? 1 : 0) - (projets.has(a.id) ? 1 : 0) || echelle.findIndex(x => x.n === lire(a, 'niveau')) - echelle.findIndex(x => x.n === lire(b, 'niveau'))) : [];

  const coteSansBloc = () => panneau(X.coteSansBloc, fermer => [h('div.boites', { style: `grid-template-columns:repeat(${Math.min(echelle.length, 5)},1fr)` },
    ...echelle.map(x => h('button.boite', { style: 'min-height:48px;font-size:17px', on: { click: () => { fermer(); ici({ cote: x.n }); } } }, x.n)))]);

  // fil de séance
  const fil = h('div.fil', { 'aria-label': X.fil },
    h('b.fil-nb', String(ps.length)),
    ...ps.slice(-7).reverse().map(p => {  // Q31 : le plus récent à gauche, à côté du compteur
      const b = coffre.trouver(String(lire(p, 'bloc', '')));
      const c = teinte(String(b ? lire(b, 'couleur', 'blanc') : 'blanc'), String(b ? lire(b, 'nuance', '') : ''));
      const r = String(lire(p, 'resultat', ''));
      return h('span.mini', { style: `background:${c.fond};color:${c.encre}`, title: b ? nomDuBloc(b) : String(lire(p, 'cote', '')) },
        court(String(b ? lire(b, 'niveau', '') : lire(p, 'cote', ''))), h('span.point', { class: r }, r === 'ok' ? '✓' : r === 'sec' ? 's' : '✗'));
    }),
    h('span', { style: 'flex:1' }),
    ps.length > 0 && h('button.btn.petit-btn', { 'aria-label': X.annulerDernier, style: 'border-width:1px;border-color:var(--trait)', on: { click: annulerDernier } }, '↶'));

  // bas de l'écran : panneau du bloc choisi, ressenti, ou Douleur · Fin
  /** @type {HTMLElement} */
  let bas;
  const choisi = vue.choisi ? coffre.trouver(vue.choisi) : undefined;
  if (choisi || vue.cote) {
    const tous = choisi ? passagesDuBloc(choisi.id) : [];
    const ech = tous.filter(p => lire(p, 'resultat') === 'echec').length;
    const c = teinte(String(choisi ? lire(choisi, 'couleur', 'blanc') : 'blanc'), String(choisi ? lire(choisi, 'nuance', '') : ''));
    bas = h('div.bas.panneau-noter', { role: 'region', 'aria-label': X.noter },
      h('div.tete-panneau',
        h('span.mini.grand', { style: `background:${c.fond};color:${c.encre}` }, court(choisi ? String(lire(choisi, 'niveau', '')) : String(vue.cote))),
        h('span', { style: 'flex:1;display:flex;flex-direction:column;line-height:1.2' }, h('b', choisi ? nomDuBloc(choisi) : X.sansBloc(String(vue.cote))), h('span.petit', choisi ? (ech ? X.dejaEchecs(ech) : X.jamaisTente(act)) : X.coteSeule)),
        h('button.btn.petit-btn', { style: 'border-width:1px;border-color:var(--trait)', on: { click: () => ici({}) } }, T.fermer)),
      h('div.rangee', { style: 'flex-wrap:nowrap' },
        h('button.btn.resultat.ok', { 'aria-label': X.reussi, on: { click: () => noter('ok') } }, '✓'),
        h('button.btn.resultat', { 'aria-label': X.sec, on: { click: () => noter('sec') } }, 'sec'),
        h('button.btn.resultat.echec', { 'aria-label': X.echoue, on: { click: () => noter('echec') } }, '✗'),
        h('button.btn.resultat', { style: 'flex:0 0 48px', 'aria-label': X.plusTitre, on: { click: plus } }, '⋯')));
  } else if (vue.ressenti) {
    const p = coffre.trouver(vue.ressenti);
    bas = h('div.bas.panneau-noter', { role: 'region', 'aria-label': X.ressenti },
      h('div.tete-panneau', h('b', X.commentCetait), h('span.petit', X.facultatif)),
      h('div.rangee', { style: 'flex-wrap:nowrap' }, ...Object.entries(X.ressentis).map(([k, lib]) => h('button.btn.moyen', { on: { click: async () => { if (p) await changer(p, { ressenti: k }); ici({}); } } }, lib))),
      h('div.barre', h('span')));
    setTimeout(() => { if (racine.querySelector('.barre')) ici({}); }, 5000);
  } else {
    bas = h('div.bas.rangee',
      h('button.btn.douleur', { on: { click: douleur } }, picto(PICTOS.douleur, { taille: 18, trait: 2.6 }), X.douleur),
      h('button.btn.principal', { on: { click: async () => {
        clearInterval(minuterie);
        if (membres.length > 1) { for (const m of membres) await changer(m, { fin: Date.now() }); message(T.coach.groupeFin); nav.retour(); return; }
        await changer(seance, { fin: Date.now() }); nav.bilan(id);
      } } }, X.fin));
  }

  afficher(racine, h('section.ecran.seance',
    h('header.entete',
      h('button.icone', { 'aria-label': X.quitter, on: { click: () => { clearInterval(minuterie); nav.retour(); } } }, '‹'),
      h('h1', { style: 'font-size:14px;font-weight:600;color:var(--gris);text-align:center' }, new Date(Number(lire(seance, 'debut', 0))).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' })),
      h('button.icone', { 'aria-label': T.options, on: { click: plus } }, '⋯')),
    h('div.contenu', { style: 'gap:10px' },
      h('div', { style: 'display:flex;justify-content:space-between;align-items:center' },
        h('span.pilule', { class: act }, picto(PICTOS[act], { taille: 13, trait: 2.2 }), X.activites[act]),
        salle && h('span.petit', { style: 'font-weight:600' }, String(lire(salle, 'nom', '')))),
      h('div', { style: 'display:flex;align-items:flex-end;justify-content:space-between;gap:8px' },
        h('div', { style: 'display:flex;flex-direction:column' }, affChrono, enPause && h('span.petit', { style: 'font-weight:700' }, X.enPause)),
        h('div', { style: 'display:flex;flex-direction:column;gap:6px;align-items:flex-end' },
          h('button.btn.moyen', { on: { click: pause } }, enPause ? X.reprendre : X.pause),
          h('button.btn.moyen', { on: { click: repos } }, X.reposBtn), affRepos)),
      act === 'voie' && h('span.petit', X.assurageDuJour(X.assurages[/** @type {keyof typeof X.assurages} */ (lire(seance, 'assurage', 'moulinette'))] ?? '')),
      membres.length > 1 && h('div.rangee-initiales', { role: 'group', 'aria-label': T.coach.pourQui },
        ...membres.map(m => { const g = grimpeurDe(m.carnet); const nom = g ? String(lire(g, 'prenom', '')) : T.coach.monCarnet;
          return h('button.initiale-btn', { 'aria-pressed': String(m.id === id), 'aria-label': nom, on: { click: () => { clearInterval(minuterie); ecranSeance(racine, m.id, nav, { secteur: vue.secteur }); } } }, pastille(g, m.id === id), h('span', nom)); })),
      ligneAFaire(seance, () => ici({})),
      grimpe && fil,
      grimpe && secteurs.length > 0 && h('div.segments', { role: 'group', 'aria-label': T.salles.secteurs },
        h('button', { 'aria-pressed': String(!vue.secteur), on: { click: () => ici({ secteur: '' }) } }, T.salles.tout),
        ...secteurs.map(s => h('button', { 'aria-pressed': String(s.id === vue.secteur), on: { click: () => ici({ secteur: s.id }) } }, String(lire(s, 'nom', ''))))),
      grimpe && salle && h('div.grille.grande',
        ...blocs.map(b => tuile(b, echelle, { taille: 'grande', choisie: b.id === vue.choisi, marque: marque(ps.filter(p => lire(p, 'bloc') === b.id), passagesDuBloc(b.id)), onclick: () => ici({ choisi: b.id }) })),
        h('button.tuile-ajout', { on: { click: () => panneauBloc({ salle, discipline: /** @type {any} */ (act), secteur: vue.secteur }, b => ici({ choisi: b.id })) } }, act === 'bloc' ? T.salles.plusBloc : T.salles.plusVoie),
        echelle.length > 0 && h('button.tuile-ajout', { on: { click: coteSansBloc } }, X.plusCote)),
      grimpe && !salle && h('p.aide', X.sansSalle),
      !grimpe && !prevueDe(seance) && h('p.aide', act === 'course' ? X.aideCourse : X.aideMaison)),
    bas));
}

/**
 * Panneau « Douleur » (décision du 8/12/2026) : zone, côté, intensité 0 à 10 ; conseil à 7 ou plus.
 * @param {string} idSeance
 * @param {() => void} [apres]
 * @param {number} [heure] heure de la douleur (séance passée : celle de la séance, R19)
 */
export function panneauDouleur(idSeance, apres, heure) {
  const etat = { zone: '', cote: 'gauche', intensite: -1 };
  const conseil = h('div');
  const err = h('p.erreur', { role: 'alert' });
  /** @param {HTMLElement} groupe @param {string} cle @param {string} v */
  const choisir = (groupe, cle, v) => (/** @type {Event} */ e) => {
    /** @type {any} */ (etat)[cle] = cle === 'intensite' ? Number(v) : v;
    groupe.querySelectorAll('[aria-pressed]').forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget)));
    if (cle === 'intensite') conseil.replaceChildren(etat.intensite >= 7 ? h('div.rappel', { style: 'padding:10px 12px' }, h('span', h('b', X.douleurForte), ' ', X.douleurConseil)) : '');
  };
  const zones = h('div.rangee', { role: 'group', 'aria-label': X.ou, style: 'gap:6px' });
  zones.append(...Object.entries(X.zones).map(([k, lib]) => h('button.boite', { 'aria-pressed': 'false', style: 'padding:0 12px;flex:none', on: { click: choisir(zones, 'zone', k) } }, lib)));
  const cotes = h('div.segments', { role: 'group', 'aria-label': X.cote });
  cotes.append(...Object.entries(X.cotes).map(([k, lib]) => h('button', { 'aria-pressed': String(k === 'gauche'), on: { click: choisir(cotes, 'cote', k) } }, lib)));
  const intens = h('div.boites.intensite', { role: 'group', 'aria-label': X.combien, style: 'grid-template-columns:repeat(11,1fr);gap:3px' });
  intens.append(...Array.from({ length: 11 }, (_, i) => h('button.boite', { 'aria-pressed': 'false', style: 'padding:0', on: { click: choisir(intens, 'intensite', String(i)) } }, String(i))));
  panneau(X.douleur, fermer => [
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('span.etiquette', X.ou), zones),
    cotes,
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('span.etiquette', X.combien), intens, h('div', { style: 'display:flex;justify-content:space-between', class: 'petit' }, h('span', X.rien), h('span', X.insupportable))),
    conseil, err,
    h('button.btn.principal', { on: { click: async () => {
      if (!etat.zone || etat.intensite < 0) { err.textContent = X.douleurManque; return; }
      await ajouter('douleur', { seance: idSeance, zone: etat.zone, cote: etat.cote, intensite: etat.intensite, heure: heure ?? Date.now() });
      fermer(); apres?.();
    } } }, X.noterDouleur),
    h('span.petit', { style: 'text-align:center;display:flex;align-items:center;justify-content:center;gap:4px' }, picto(PICTOS.cadenas, { taille: 12 }), X.douleurPrive)
  ]);
}
