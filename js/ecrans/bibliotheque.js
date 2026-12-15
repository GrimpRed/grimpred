// Bibliothèque d'exercices (v0.5) : 123 fiches livrées avec l'app (contenu
// commun), recherche et catégories, fiche complète, suivi personnel
// (À découvrir · Essayé · Réussi · Maîtrisé, « + Fait aujourd'hui »).
// Une étape de séance guidée qui cite une fiche (« Nom ») la compte comme faite.

import { h, afficher, panneau, message, picto } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, supprimer } from '../session.js';
import { lire } from '../noyau/modele.js';
import { FICHES, ROUTINES } from '../donnees/bibliotheque.js';
import { CATEGORIES, fiche as ficheDe, fichesCitees } from '../noyau/assistant.js';
import { ecranLexique } from './aide.js';
import { simplifier } from '../noyau/mots.js';

/** @typedef {import('../donnees/bibliotheque.js').Fiche} Fiche */
/** @typedef {import('../noyau/modele.js').Element} Element */

const B = T.biblio;
/** @type {{cat: string, cherche: string, disc: string, niveau: string, suivi: string, ouvertes: Set<string>, favoris: boolean, semaine: boolean}} */
const etat = { cat: '', cherche: '', disc: '', niveau: '', suivi: '', ouvertes: new Set(), favoris: false, semaine: false };
const ICO_LIVRES = 'M4 4h5v16H4zM10 4h5v16h-5zM16 5l4 1-3 14-4-1z';

/** Q161 : fiche en favori (gardé avec son suivi). @param {string} nom */
const estFavori = (nom) => Boolean(suiviDe(nom) && lire(/** @type {Element} */ (suiviDe(nom)), 'favori', false));
/** @param {string} nom */
async function basculerFavori(nom) { const s = suiviDe(nom); if (s) await changer(s, { favori: !lire(s, 'favori', false) }); else await ajouter('exercice', { fiche: nom, etat: '', faits: [], favori: true }); }
/** Q161 : les fiches citées dans les séances prévues de cette semaine (« Nom »). */
function fichesDeLaSemaine() {
  const l = new Date(); l.setHours(0, 0, 0, 0); l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  const fin = l.getTime() + 7 * 86_400_000;
  const noms = coffre.liste('prevue').filter(p => p.carnet === monCarnet() && Number(lire(p, 'jour', 0)) >= l.getTime() && Number(lire(p, 'jour', 0)) < fin)
    .flatMap(p => (/** @type {string[]} */ (lire(p, 'etapes', []))).flatMap(e => fichesCitees(e)));
  return new Set(noms);
}
/** Q161 : 3 fiches proches : même catégorie, niveau voisin, sans la suivante (déjà proposée). @param {Fiche} f */
function voirAussi(f) {
  const n = NIVEAUX.indexOf(f.niveau);
  return toutesLesFiches().filter(x => x.nom !== f.nom && x.nom !== f.ensuite && x.categorie === f.categorie && Math.abs(NIVEAUX.indexOf(x.niveau) - n) <= 1).slice(0, 3);
}
/** Le suivi d'une fiche (élément « exercice »). @param {string} nom */
const suiviDe = (nom) => coffre.liste('exercice').find(e => e.carnet === monCarnet() && lire(e, 'fiche') === nom);

/** Q111 : les familles qui regroupent les catégories (comme Grimpe 9.01). */
const FAMILLES = /** @type {Array<[string, string, string[]]>} */ ([
  ['Technique', 'var(--t-niveau)', ['Pieds', 'Dévers', 'Corps et équilibre', 'Hanches', 'Prises et positions', 'Dynamique', 'En tête et falaise', 'Allure et technique']],
  ['Force et gainage', 'var(--t-corps)', ['Gainage', 'Haut du corps', 'Épaules et dos', 'Endurance', 'Jeux et endurance']],
  ['Mental et méthode', 'var(--rubrique)', ['Méthode', 'Apprendre', 'Méthodes de séance']],
  ['Prévention et récupération', 'var(--rubrique)', ['Prévention', 'Récupération', 'Peau']],
  ['Tests', 'var(--t-histo)', ['Tests']]
]);
const NIVEAUX = ['Débutant', 'Intermédiaire', 'Avancé'];
/** Discipline d'une fiche pour le filtre Bloc · Voie · Prépa. @param {Fiche} f */
const disciplinesFiche = (f) => f.discipline === 'Voie et bloc' ? ['bloc', 'voie'] : f.discipline === 'Bloc' ? ['bloc'] : f.discipline === 'Voie' ? ['voie'] : ['maison'];

/** Fiches à soi et versions modifiées (Q112) : éléments « fiche » du carnet. */
const persos = () => coffre.liste('fiche').filter(e => e.carnet === monCarnet());
/** @param {Element} e @returns {Fiche & {aMoi: boolean, original: string, id: string}} */
const versFiche = (e) => ({ ...(/** @type {Fiche} */ (/** @type {unknown} */ (Object.fromEntries(['categorie', 'nom', 'but', 'comment', 'dose', 'reussite', 'securite', 'erreurs', 'facile', 'difficile', 'ensuite', 'depuis', 'discipline', 'niveau'].map(k => [k, String(lire(e, k, ''))]))))), semaine: 0, duree: Number(lire(e, 'duree', 0)), aMoi: !lire(e, 'original', ''), original: String(lire(e, 'original', '')), id: e.id });
/** Une fiche telle qu'on la voit : sa version modifiée si elle existe. @param {string} nom */
export function ficheVue(nom) {
  const p = persos().find(e => String(lire(e, 'original', '')) === nom || (String(lire(e, 'nom', '')) === nom));
  return p ? versFiche(p) : ficheDe(nom);
}
/** Toutes les fiches : celles de l'app (ou leur version) puis celles à soi. */
export function toutesLesFiches() {
  const ps = persos();
  const versions = new Map(ps.filter(e => lire(e, 'original', '')).map(e => [String(lire(e, 'original', '')), versFiche(e)]));
  return [...FICHES.map(f => versions.get(f.nom) ?? f), ...ps.filter(e => !lire(e, 'original', '')).map(versFiche)];
}

/**
 * Éditeur d'une fiche (Q112) : « + Exercice » (fiche à soi) ou « Modifier » (crée sa version ; l'originale est gardée).
 * @param {HTMLElement} racine @param {(Fiche & {id?: string, original?: string})|null} f @param {() => void} retour @param {string} [original] nom de la fiche de l'app modifiée
 */
function editeurFiche(racine, f, retour, original) {
  /** @type {Record<string, string>} */
  const v = Object.fromEntries(['nom', 'categorie', 'niveau', 'duree', 'discipline', 'but', 'comment', 'dose', 'reussite', 'securite'].map(k => [k, f ? String(/** @type {any} */ (f)[k] ?? '') : '']));
  if (!v.categorie) v.categorie = CATEGORIES[0]; if (!v.niveau) v.niveau = NIVEAUX[0]; if (!v.discipline) v.discipline = 'Voie et bloc';
  const champ = (/** @type {string} */ k, /** @type {string} */ lib, long = false) => h('label.champ', lib, h(long ? 'textarea.texte' : 'input.texte', { rows: long ? 3 : undefined, value: v[k], on: { input: (/** @type {Event} */ e) => { v[k] = /** @type {HTMLInputElement} */ (e.target).value; } } }));
  const choix = (/** @type {string} */ k, /** @type {string} */ lib, /** @type {string[]} */ opts) => h('label.champ', lib, h('select.choix-liste', { on: { change: (/** @type {Event} */ e) => { v[k] = /** @type {HTMLSelectElement} */ (e.target).value; } } }, ...opts.map(o => h('option', { value: o, selected: o === v[k] }, o))));
  const err = h('p.erreur', { role: 'alert' });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', original ? B.maVersion : f ? B.modifier : B.plusExercice)),
    h('div.contenu', champ('nom', B.nom), choix('categorie', B.categorie, CATEGORIES), choix('niveau', B.niveau, NIVEAUX), choix('discipline', B.discipline, ['Voie et bloc', 'Bloc', 'Voie', 'Muscu', 'Mobilité']),
      champ('duree', B.dureeMin), champ('but', B.but, true), champ('comment', B.comment, true), champ('dose', B.dose), champ('reussite', B.reussiteQuand), champ('securite', B.securite, true), err),
    h('div.bas', h('button.btn.principal', { on: { click: async () => {
      if (!v.nom.trim()) { err.textContent = B.nomManque; return; }
      const val = { ...v, nom: v.nom.trim(), duree: Number(v.duree) || 0, original: original ?? (f?.original ?? '') };
      if (f?.id) await changer(/** @type {Element} */ (coffre.trouver(f.id)), val); else await ajouter('fiche', val);
      message(B.enregistree); retour();
    } } }, T.enregistrer))));
}

/**
 * État d'une fiche : celui choisi, sinon « Essayé » dès qu'elle a été faite.
 * @param {string} nom
 * @returns {keyof typeof B.etats}
 */
export function etatFiche(nom) {
  const s = suiviDe(nom);
  const choisi = s ? String(lire(s, 'etat', '')) : '';
  if (choisi === 'decouvrir' || choisi === 'essaye' || choisi === 'reussi' || choisi === 'maitrise') return choisi;
  return s && /** @type {number[]} */ (lire(s, 'faits', [])).length ? 'essaye' : 'decouvrir';
}

/**
 * Note une fiche comme faite maintenant.
 * @param {string} nom
 */
export async function noterFait(nom) {
  const s = suiviDe(nom);
  /** @type {number[]} */
  const faits = s ? lire(s, 'faits', []) : [];
  if (s) await changer(s, { faits: [...faits, Date.now()] });
  else await ajouter('exercice', { fiche: nom, etat: '', faits: [Date.now()] });
}

/** @param {string} titre @param {string} texte */
const bloc = (titre, texte) => texte ? h('section.carte', { style: 'gap:6px' }, h('h2', titre),
  ...texte.split('\n').filter(Boolean).map(l => h('p', { style: 'margin:0;font-size:15px;line-height:1.45' }, l))) : null;

/**
 * Le contenu d'une fiche (pour l'écran et pour le panneau en séance).
 * @param {Fiche} f @param {{complet: boolean, ouvrir?: (nom: string) => void}} o
 */
function contenuFiche(f, o) {
  const ensuite = f.ensuite && ficheDe(f.ensuite);
  return [
    f.but && h('p', { style: 'margin:0;font-size:16px;line-height:1.45;font-weight:600' }, f.but),
    h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' },
      ...[f.categorie, f.discipline, f.niveau, f.duree ? B.duree(f.duree) : '', f.depuis ? `${B.depuis} : ${f.depuis}` : ''].filter(Boolean).map(x => h('span.etiquette-cause', x))),
    bloc(B.comment, f.comment),
    bloc(B.dose, f.dose),
    bloc(B.reussiteQuand, f.reussite),
    o.complet && bloc(B.securite, f.securite),
    o.complet && bloc(B.erreurs, f.erreurs),
    o.complet && bloc(B.facile, f.facile),
    o.complet && bloc(B.difficile, f.difficile),
    o.complet && ensuite && o.ouvrir && h('button.carte-lien', { on: { click: () => o.ouvrir?.(ensuite.nom) } }, h('span.corps', h('span.petit', B.ensuite), h('b', ensuite.nom)), h('span.fleche', '›'))
  ];
}

/**
 * Fiche dans un panneau (pendant une séance, sans la quitter).
 * @param {string} nom
 */
export function panneauFiche(nom) {
  const f = ficheVue(nom);
  if (!f) return;
  panneau(f.nom, () => /** @type {HTMLElement[]} */ (contenuFiche(f, { complet: false }).filter(x => x instanceof Node)));
}

/**
 * Écran d'une fiche.
 * @param {HTMLElement} racine @param {string} nom @param {() => void} retour
 */
export function ecranFiche(racine, nom, retour) {
  const f = /** @type {(Fiche & {aMoi?: boolean, original?: string, id?: string})|undefined} */ (ficheVue(nom));
  if (!f) { retour(); return; }
  const ici = () => ecranFiche(racine, nom, retour);
  const s = suiviDe(nom);
  /** @type {number[]} */
  const faits = s ? lire(s, 'faits', []) : [];
  const etatActuel = etatFiche(nom);
  /** @param {string} e */
  const choisir = async (e) => { if (s) await changer(s, { etat: e }); else await ajouter('exercice', { fiche: nom, etat: e, faits: [] }); ici(); };
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', f.nom), h('button.icone', { 'aria-label': T.options, on: { click: () => panneau(f.nom, fermer => [h('div.lignes',
      h('button.ligne', { on: { click: () => { fermer(); editeurFiche(racine, f.id ? f : { ...f }, ici, f.id ? undefined : f.nom); } } }, h('span.lib', B.modifier, h('span.petit', f.aMoi || f.id ? '' : B.maVersionAide)), h('span.val', '›')),
      f.original && h('button.ligne', { on: { click: async () => { fermer(); if (f.id) await changer(/** @type {Element} */ (coffre.trouver(f.id)), { supprime: true }); ici(); } } }, h('span.lib', B.revenirOriginale), h('span.val', '›')),
      f.aMoi && f.id && h('button.ligne', { on: { click: async () => { fermer(); const r = await supprimer([/** @type {Element} */ (coffre.trouver(/** @type {string} */ (f.id)))]); retour(); message(B.ficheSupprimee, { annuler: async () => { await r(); retour(); } }); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, B.supprimerFiche)))]) } }, '⋯')),
    h('div.contenu',
      (f.aMoi || f.original) && h('span.petit', f.aMoi ? B.aMoi : B.versionModifiee),
      h('section.carte', { style: 'gap:10px' }, h('h2', B.monEtat, h('span.petit', faits.length ? B.faitFois(faits.length, new Date(Math.max(...faits)).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })) : B.jamaisFait)),
        h('div.segments.quatre', { role: 'group', 'aria-label': B.monEtat }, ...Object.entries(B.etats).map(([k, l]) => h('button', { 'aria-pressed': String(etatActuel === k), on: { click: () => choisir(k) } }, l))),
        h('span.petit', B.etatAide),
        h('div.rangee',
          h('button.btn.moyen', { on: { click: async () => { await noterFait(nom); message(B.note); ici(); } } }, B.faitAujourdhui),
          h('button.btn.moyen.favori', { 'aria-pressed': String(estFavori(nom)), on: { click: async () => { await basculerFavori(nom); ici(); } } }, estFavori(nom) ? B.favoriOui : B.favoriNon))),
      ...contenuFiche(f, { complet: true, ouvrir: (n) => ecranFiche(racine, n, ici) }),
      // Q161 : « Voir aussi » — des fiches proches (même catégorie, niveau voisin)
      voirAussi(f).length > 0 && h('section.carte', { style: 'gap:0' }, h('h2', B.voirAussi),
        ...voirAussi(f).map(x => h('button.ligne', { on: { click: () => ecranFiche(racine, x.nom, ici) } }, h('span.lib', h('b', x.nom), h('span.petit', [x.niveau, x.duree ? B.duree(x.duree) : ''].filter(Boolean).join(' · '))), h('span.val', '›')))))));
}

/**
 * Bibliothèque (Q111) : recherche, filtres Discipline (Bloc · Voie · Prépa) et Niveau,
 * carte « Mon suivi », familles repliables avec leurs catégories, fiches rangées par
 * niveau, routines à la fin ; ⋯ : + Exercice (Q112).
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function ecranBibliotheque(racine, retour) {
  const ici = () => ecranBibliotheque(racine, retour);
  const toutes = toutesLesFiches();
  const q = simplifier(etat.cherche);
  const deLaSemaine = fichesDeLaSemaine();
  const passe = (/** @type {Fiche} */ f) => (!etat.favoris || estFavori(f.nom)) && (!etat.semaine || deLaSemaine.has(f.nom)) && (!etat.disc || disciplinesFiche(f).includes(etat.disc)) && (!etat.niveau || f.niveau === etat.niveau) && (!etat.suivi || etatFiche(f.nom) === etat.suivi)
    && (!q || simplifier(`${f.nom} ${f.but} ${f.categorie}`).includes(q));
  const fs = toutes.filter(passe);
  const filtre = !!(q || etat.disc || etat.niveau || etat.suivi || etat.favoris || etat.semaine);
  /** @param {string} k @param {string} lib @param {string} val @param {(v: string) => void} f */
  const puce = (k, lib, val, f) => h('button.puce', { 'aria-pressed': String(k === val), on: { click: () => { f(k === val ? '' : k); ici(); } } }, lib);
  const ligneFiche = (/** @type {Fiche & {aMoi?: boolean}} */ f) => {
    const e = etatFiche(f.nom);
    return h('button.ligne', { on: { click: () => ecranFiche(racine, f.nom, ici) } },
      h('span.lib', h('b', (estFavori(f.nom) ? '★ ' : '') + f.nom + (f.aMoi ? ` · ${B.aMoiCourt}` : '')), h('span.petit', [f.niveau, f.duree ? B.duree(f.duree) : ''].filter(Boolean).join(' · '))),
      e !== 'decouvrir' && h('span.etat-fiche', { class: e }, B.etats[e]), h('span', { style: 'color:var(--gris)' }, '›'));
  };
  const parNiveau = (/** @type {Fiche[]} */ l) => [...l].sort((x, y) => NIVEAUX.indexOf(x.niveau) - NIVEAUX.indexOf(y.niveau));
  const familles = FAMILLES.map(([nom, teinte, cats]) => {
    const dans = fs.filter(f => cats.includes(f.categorie));
    if (!dans.length) return null;
    const ouverte = filtre || etat.ouvertes.has(nom);
    return h('section.carte-t.famille', { style: `--t:${teinte}` },
      h('button.tete-t', { 'aria-expanded': String(ouverte), on: { click: () => { if (etat.ouvertes.has(nom)) etat.ouvertes.delete(nom); else etat.ouvertes.add(nom); ici(); } } },
        h('span.rond', picto(ICO_LIVRES, { taille: 17 })), h('b', nom), h('span.droite', `${dans.length} ${ouverte ? '▾' : '▸'}`)),
      ouverte && h('div.corps-t', { style: 'gap:2px' }, ...cats.filter(c => dans.some(f => f.categorie === c)).map(c => {
        const ici2 = dans.filter(f => f.categorie === c);
        const cOuverte = filtre || cats.length === 1 || etat.ouvertes.has(nom + '/' + c);
        return h('div.categorie',
          cats.length > 1 && h('button.tete-cat', { 'aria-expanded': String(cOuverte), on: { click: () => { const k = nom + '/' + c; if (etat.ouvertes.has(k)) etat.ouvertes.delete(k); else etat.ouvertes.add(k); ici(); } } },
            h('span', { style: 'color:var(--gris);font-size:11px' }, cOuverte ? '▾' : '▸'), h('b', { style: 'flex:1' }, c), h('span.petit', String(ici2.length))),
          cOuverte && h('div.lignes.lignes-plates', ...parNiveau(ici2).map(ligneFiche)));
      })));
  }).filter(Boolean);
  // routines, repliées par genre
  const genres = [...new Set(Object.values(ROUTINES).map(r => r.genre))];
  const routines = !filtre && h('section.carte-t.famille', { style: '--t:var(--rubrique)' },
    h('button.tete-t', { 'aria-expanded': String(etat.ouvertes.has('routines')), on: { click: () => { if (etat.ouvertes.has('routines')) etat.ouvertes.delete('routines'); else etat.ouvertes.add('routines'); ici(); } } },
      h('span.rond', picto(ICO_LIVRES, { taille: 17 })), h('b', B.routines), h('span.droite', `${Object.keys(ROUTINES).length} ${etat.ouvertes.has('routines') ? '▾' : '▸'}`)),
    etat.ouvertes.has('routines') && h('div.corps-t', ...genres.map(g => h('div.categorie', h('b', { style: 'display:block;padding:6px 0' }, B.genres[/** @type {keyof typeof B.genres} */ (g)] ?? g),
      h('div.lignes.lignes-plates', ...Object.entries(ROUTINES).filter(([, r]) => r.genre === g).map(([n, r]) => h('button.ligne', { on: { click: () => panneau(n, () => [h('ol', { style: 'margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:14px;line-height:1.4' }, ...r.etapes.map(e => h('li', h('b', e.etape), ` · ${Math.round(e.duree / 60)} min — ${e.quoi}`)))]) } },
        h('span.lib', h('b', n), h('span.petit', B.duree(Math.round(r.etapes.reduce((t, e) => t + e.duree, 0) / 60)))), h('span', { style: 'color:var(--gris)' }, '›'))))))));
  const recherche = /** @type {HTMLInputElement} */ (h('input.texte', { type: 'search', value: etat.cherche, placeholder: B.chercher, 'aria-label': B.chercher, on: { change: (/** @type {Event} */ e) => { etat.cherche = /** @type {HTMLInputElement} */ (e.target).value; ici(); } } }));
  const nbEtat = (/** @type {string} */ e) => toutes.filter(f => etatFiche(f.nom) === e).length;
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', B.titre),
      h('button.icone', { 'aria-label': T.options, on: { click: () => panneau(B.titre, fermer => [h('div.lignes', h('button.ligne', { on: { click: () => { fermer(); editeurFiche(racine, null, ici); } } }, h('span.lib', B.plusExercice), h('span.val', '›')))]) } }, '⋯')),
    h('div.contenu',
      recherche,
      // Q161 : ★ favoris et « Cette semaine » (fiches citées dans les séances prévues de la semaine)
      h('div.filtres', { role: 'group', 'aria-label': B.raccourcis },
        h('button.puce', { 'aria-pressed': String(etat.favoris), on: { click: () => { etat.favoris = !etat.favoris; ici(); } } }, B.favoris),
        h('button.puce', { 'aria-pressed': String(etat.semaine), on: { click: () => { etat.semaine = !etat.semaine; ici(); } } }, B.cetteSemaine(deLaSemaine.size))),
      h('div.filtres', { role: 'group', 'aria-label': B.discipline }, puce('bloc', 'Bloc', etat.disc, v => { etat.disc = v; }), puce('voie', 'Voie', etat.disc, v => { etat.disc = v; }), puce('maison', T.seance.activites.maison, etat.disc, v => { etat.disc = v; })),
      h('div.filtres', { role: 'group', 'aria-label': B.niveau }, ...NIVEAUX.map(n => puce(n, n, etat.niveau, v => { etat.niveau = v; }))),
      h('section.carte.mon-suivi', h('b', B.monSuivi),
        h('div.filtres', ...Object.entries(B.etats).map(([k, l]) => puce(k, `${l} ${nbEtat(k)}`, etat.suivi, v => { etat.suivi = v; })))),
      filtre && h('span.petit', B.nb(fs.length)),
      ...familles,
      routines,
      filtre && fs.length === 0 && h('p.aide', B.aucun),
      h('button.carte-lien', { on: { click: () => ecranLexique(racine, ici) } }, h('span.corps', h('b', T.aide.lexique), h('span.petit', T.aide.lexiqueAide)), h('span.fleche', '›')))));
}
