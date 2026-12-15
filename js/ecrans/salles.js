// Salles (décisions du 8/12/2026) : liste, nouvelle salle (modèle d'échelle),
// fiche (Blocs · Voies, échelle, secteurs facultatifs, tuiles 5 par ligne,
// « + bloc », démontés repliés), échelle et équivalences, nouveau bloc, fiche
// d'un bloc, partage et réception d'une salle en fichier non chiffré.

import { panneauResultat } from './passage.js';
import { premiereReussite } from '../noyau/calculs.js';
import { h, afficher, picto, PICTOS, panneau, message } from './dom.js';
import { T } from '../textes.js';
import { crayon } from './tuiles.js';
import * as coffre from '../stockage/coffre.js';
import { ajouter, changer, monCarnet, supprimer } from '../session.js';
import { lire } from '../noyau/modele.js';
import { fusionnerElement } from '../noyau/fusion.js';
import { MODELES, niveauxDuModele, COMMUNE, COULEURS, INCLINAISONS, estCommune, NUANCES, teinte } from '../noyau/echelles.js';
import { exporterSalle, lireSalle } from '../noyau/partageSalle.js';
import * as fichiers from '../adaptateurs/fichiers.js';
import { tuile, nomDuBloc } from './tuile.js';

/** @typedef {import('../noyau/modele.js').Element} Element */
/** @typedef {import('../noyau/echelles.js').Discipline} Discipline */
/** @typedef {import('../noyau/echelles.js').Niveau} Niveau */

const S = T.salles;

/** @param {Element} salle @returns {Discipline[]} */
export const disciplinesDe = (salle) => lire(salle, 'disciplines', /** @type {Discipline[]} */ (['bloc']));
/** @param {Element} salle @param {Discipline} d @returns {Niveau[]} */
export const echelleDe = (salle, d) => lire(salle, 'echelles', /** @type {Record<string, Niveau[]>} */ ({}))[d] ?? [];
/** @param {string} idSalle */
export const blocsDe = (idSalle) => coffre.liste('bloc').filter(b => lire(b, 'salle') === idSalle);
/** @param {string} idSalle @param {Discipline} d */
export const secteursDe = (idSalle, d) => coffre.liste('secteur').filter(s => lire(s, 'salle') === idSalle && lire(s, 'discipline') === d)
  .sort((a, b) => Number(lire(a, 'ordre', 0)) - Number(lire(b, 'ordre', 0)));

/** Couleurs des cartes de salle (claires, texte foncé). */
export const COULEURS_SALLES = ['#F2D98A', '#E8C3E1', '#C6D3F0', '#CFE3BE', '#F5C9B4', '#D9D0F0'];


/**
 * Ajoute une salle reçue (fichier en clair, D4) ; dit ce qui s'est passé.
 * @param {string} texte @returns {Promise<boolean>}
 */
export async function importerSalle(texte) {
  try {
    const els = lireSalle(texte);
    for (const e of els) {
      const deja = coffre.trouver(e.id);
      // A5 : un fichier reçu ne démonte pas un bloc qu'on a déjà
      if (deja && 'archive' in e.champs) { const { archive, ...reste } = e.champs; void archive; e.champs = reste; }
      await coffre.enregistrer(deja ? fusionnerElement(deja, e) : e);
    }
    message(S.recue(String(lire(/** @type {Element} */ (els.find(e => e.type === 'salle')), 'nom', ''))));
    return true;
  } catch (e) { message(S.fichierRefuse); return false; }
}

/**
 * Contenu de l'onglet Salles.
 * @param {HTMLElement} racine
 * @param {() => void} revenir  réaffiche l'onglet
 * @returns {HTMLElement[]}
 */
export function ongletSalles(racine, revenir) {
  const salles = coffre.liste('salle').sort((a, b) => String(lire(a, 'nom')).localeCompare(String(lire(b, 'nom')), 'fr'));
  return [
    h('header.entete', h('h1.grand', S.titre)),
    h('div.contenu',
      salles.length === 0 && h('div.vide', picto(PICTOS.salles, { taille: 28 }), h('strong', S.vide), h('span', S.aide)),
      ...salles.map((s, i) => {
        const ds = disciplinesDe(s);
        const nb = blocsDe(s.id).filter(b => !lire(b, 'archive', false)).length;
        const ech = ds.map(d => { const e = echelleDe(s, d); return estCommune(e) ? (d === 'bloc' ? 'Fontainebleau' : 'Française') : `${e[0]?.n ?? ''} à ${e[e.length - 1]?.n ?? ''}`; }).join(' · ');
        // 0.6.1 (Red) : chaque salle a sa couleur ; le petit ✎ modifie l'échelle.
        return h('div.carte-salle', { style: `background:${COULEURS_SALLES[i % COULEURS_SALLES.length]}` },
          h('button.corps-salle', { on: { click: () => ficheSalle(racine, s.id, revenir) } },
            h('b', String(lire(s, 'nom', ''))), h('span', { style: 'font-size:14px;color:#3E4348' }, `${ds.map(d => d === 'bloc' ? 'Bloc' : 'Voie').join(' · ')} · ${S.nbBlocs(nb)}`), h('span', { style: 'font-size:12px;color:#4A4F55' }, ech)),
          crayon(S.modifierSalle(String(lire(s, 'nom', ''))), () => ecranEchelle(racine, s.id, ds[0], revenir))); // V11 : H3 partout
      }),
      // F9 : recevoir une salle passe par Outils › Ouvrir un fichier (Q108)
      h('button.btn.ajout.moyen', { on: { click: () => nouvelleSalle(racine, revenir) } }, S.ajouter),
      h('p.petit', S.partageAide))
  ];
}

/**
 * « En bref » en tête d'une salle (0.6.1, Red) : par niveau, les blocs réussis,
 * les projets (essayés sans réussite) et les jamais essayés.
 * Q106 : les puces ✓ ✗ ○ et chaque barre filtrent les tuiles dessous.
 * @param {Array<{d: Discipline, echelle: Niveau[], blocs: Element[]}>} groupes @param {VueSalle} vue @param {(v: Partial<VueSalle>) => void} ici
 */
function enBref(groupes, vue, ici) {
  const tous = groupes.flatMap(g => g.blocs);
  if (!tous.length) return null;
  const etat = etatsDesBlocs();
  const n = (/** @type {string} */ e) => tous.filter(b => etat(b) === e).length;
  const cotes = vue.cotes ?? [];
  const deux = groupes.length > 1;
  const sigle = (/** @type {Discipline} */ d) => d === 'bloc' ? 'B' : 'V';
  const bas = (/** @type {{blocs: Element[], echelle: Niveau[], d: Discipline}} */ g) => {
    const etats = g.blocs.map(b => ({ b, e: etat(b) }));
    const parNiveau = g.echelle.map(x => { const l = etats.filter(y => lire(y.b, 'niveau') === x.n); return { x, ok: l.filter(y => y.e === 'ok').length, projet: l.filter(y => y.e === 'projet').length, jamais: l.filter(y => y.e === 'jamais').length, tot: l.length }; });
    const max = Math.max(1, ...parNiveau.map(p => p.tot));
    return h('div.barres-niveaux', { style: `--a:var(--${g.d})`, role: 'group', 'aria-label': parNiveau.map(p => `${p.x.n} : ${p.tot}`).join(', ') },
      deux && h('span.sigle-barres', { class: g.d }, sigle(g.d)),
      ...parNiveau.map(p => { const cle = `${g.d}:${p.x.n}`; const choisie = cotes.includes(cle);
        return h('button.col', { class: choisie ? 'choisie' : '', 'aria-pressed': String(choisie), 'aria-label': `${p.x.n} : ${p.tot}`, on: { click: () => ici({ cotes: choisie ? cotes.filter(c => c !== cle) : [...cotes, cle] }) } },
          h('span.pile-niv', { style: `height:${p.tot ? Math.max(8, p.tot / max * 100) : 0}px` },
            p.jamais ? h('span.jamais', { style: `flex:${p.jamais}` }) : null, p.projet ? h('span.projet', { style: `flex:${p.projet}` }) : null, p.ok ? h('span.ok', { style: `flex:${p.ok}` }) : null),
          h('b.cote-col', p.x.n.length > 3 ? p.x.n.slice(0, 3) : p.x.n),
          h('span.nb-col', p.tot ? String(p.tot) : ''),
          !estCommune(g.echelle) && h('span.petit', { style: 'font-size:10px' }, `≈${p.x.eq}`)); }));
  };
  return h('section.carte.en-bref',
    h('h2', S.enBref, h('span.petit', S.nbBlocs(tous.length))),
    ...groupes.map(bas),
    h('span.petit', S.enBrefLegende),
    h('div.filtres', { role: 'group', 'aria-label': S.enBref }, ...(/** @type {const} */ ([['ok', `✓ ${S.reussisCourt} ${n('ok')}`], ['projet', `✗ ${S.essayesCourt} ${n('projet')}`], ['jamais', `○ ${S.jamaisCourt} ${n('jamais')}`]])).map(([k, l]) =>
      h('button.puce', { 'aria-pressed': String(vue.filtre === k), on: { click: () => ici({ filtre: vue.filtre === k ? '' : k }) } }, l))));
}

/** @typedef {{discipline?: Discipline|'deux', secteur?: string, demontes?: boolean, filtre?: string, cotes?: string[]}} VueSalle */

/** État de chaque bloc pour le carnet ouvert : réussi, essayé (projet) ou jamais tenté. */
function etatsDesBlocs() {
  const mesPs = coffre.liste('passage').filter(p => p.carnet === monCarnet());
  /** @param {Element} b */
  return (b) => { const ps = mesPs.filter(p => lire(p, 'bloc') === b.id); return ps.some(p => lire(p, 'resultat') === 'ok') ? 'ok' : ps.length ? 'projet' : 'jamais'; };
}

/**
 * Écran « Mes salles » (ouvert depuis Réglages, D12 : plus d'onglet Salles).
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function ecranSalles(racine, retour) {
  const ici = () => ecranSalles(racine, retour);
  const [, contenu] = ongletSalles(racine, ici);
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', S.titre)),
    contenu));
}

/**
 * @param {HTMLElement} racine
 * @param {() => void} retour
 */
export function nouvelleSalle(racine, retour) {
  /** @type {{nom: string, disciplines: Set<Discipline>, modele: Record<Discipline, import('../noyau/echelles.js').Modele>}} */
  const etat = { nom: '', disciplines: new Set(['bloc']), modele: { bloc: 'niveaux', voie: 'francaise' } };
  const err = h('p.erreur', { role: 'alert' });
  const champNom = /** @type {HTMLInputElement} */ (h('input', { type: 'text', maxlength: 40, autocomplete: 'off', on: { input: () => { err.textContent = ''; } } }));
  const zoneModeles = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });

  const dessinerModeles = () => {
    zoneModeles.replaceChildren(...[...etat.disciplines].map(d => {
      const sel = /** @type {HTMLSelectElement} */ (h('select.choix-liste', { 'aria-label': S.modeleDe(d), on: { change: (/** @type {Event} */ e) => { etat.modele[d] = /** @type {any} */ (/** @type {HTMLSelectElement} */ (e.target).value); } } },
        ...Object.entries(MODELES).filter(([, m]) => /** @type {readonly string[]} */ (m.disciplines).includes(d)).map(([k, m]) => h('option', { value: k, selected: etat.modele[d] === k }, m.nom))));
      return h('label.champ', S.modeleDe(d), sel);
    }));
  };
  /** @param {Discipline} d */
  const boite = (d) => h('button.boite', { 'aria-pressed': String(etat.disciplines.has(d)), on: { click: (/** @type {Event} */ e) => {
    if (etat.disciplines.has(d) && etat.disciplines.size > 1) etat.disciplines.delete(d); else etat.disciplines.add(d);
    /** @type {HTMLElement} */ (e.currentTarget).setAttribute('aria-pressed', String(etat.disciplines.has(d)));
    dessinerModeles();
  } } }, picto(PICTOS[d], { taille: 18 }), d === 'bloc' ? 'Bloc' : 'Voie');

  const creer = async () => {
    const nom = champNom.value.trim();
    if (!nom) { err.textContent = S.nomManquant; champNom.focus(); return; }
    /** @type {Record<string, Niveau[]>} */
    const echelles = {};
    for (const d of etat.disciplines) echelles[d] = niveauxDuModele(etat.modele[d], d);
    const s = await ajouter('salle', { nom, disciplines: [...etat.disciplines], echelles });
    ficheSalle(racine, s.id, retour);
  };

  dessinerModeles();
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', S.nouvelle)),
    h('div.contenu',
      h('label.champ', S.nom, champNom), err,
      h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span.etiquette', S.disciplines), h('div.boites', { style: 'grid-template-columns:1fr 1fr' }, boite('bloc'), boite('voie'))),
      zoneModeles,
      h('p.petit', S.modeleAide)),
    h('div.bas', h('button.btn.principal', { on: { click: creer } }, S.creer))));
  champNom.focus();
}

/**
 * Fiche d'une salle.
 * @param {HTMLElement} racine
 * @param {string} id
 * @param {() => void} retour
 * @param {VueSalle} [vue]
 */
export function ficheSalle(racine, id, retour, vue = {}) {
  const salle = coffre.trouver(id);
  if (!salle) { retour(); return; }
  const ds = disciplinesDe(salle);
  // Remarque du 14/12 : Blocs · Voies · Les deux ; « Les deux » montre les deux échelles, avec leur sigle
  const lesDeux = vue.discipline === 'deux' && ds.length > 1;
  const d = /** @type {Discipline} */ (vue.discipline && vue.discipline !== 'deux' && ds.includes(vue.discipline) ? vue.discipline : ds[0]);
  const montrees = lesDeux ? ds : [d];
  const echelle = echelleDe(salle, d);
  const secteurs = lesDeux ? [] : secteursDe(id, d);
  const secteur = vue.secteur && secteurs.some(s => s.id === vue.secteur) ? vue.secteur : '';
  const ici = (/** @type {Partial<VueSalle>} */ v) => ficheSalle(racine, id, retour, { discipline: lesDeux ? 'deux' : d, secteur, demontes: vue.demontes, filtre: vue.filtre, cotes: vue.cotes, ...v });
  const etatDe = etatsDesBlocs();
  const discDe = (/** @type {Element} */ b) => /** @type {Discipline} */ (lire(b, 'discipline', 'bloc'));
  const tous = blocsDe(id).filter(b => montrees.includes(discDe(b)));
  const cotes = vue.cotes ?? [];
  const groupes = montrees.map(x => ({ d: x, echelle: echelleDe(salle, x), blocs: tous.filter(b => discDe(b) === x && !lire(b, 'archive', false)) }));
  const rang = (/** @type {Element} */ b) => { const g = groupes.findIndex(x => x.d === discDe(b)); return g * 1000 + groupes[g].echelle.findIndex(x => x.n === lire(b, 'niveau')); };
  const visibles = tous.filter(b => !lire(b, 'archive', false) && (!secteur || lire(b, 'secteur', '') === secteur) && (!vue.filtre || etatDe(b) === vue.filtre) && (!cotes.length || cotes.includes(`${discDe(b)}:${lire(b, 'niveau')}`)))
    .sort((a, b) => rang(a) - rang(b));
  const tuileDe = (/** @type {Element} */ b) => tuile(b, echelleDe(salle, discDe(b)), { onclick: () => ficheBloc(racine, b.id, () => ici({})), marque: lesDeux ? h('span.sigle-tuile', { class: discDe(b) }, discDe(b) === 'bloc' ? 'B' : 'V') : undefined });
  const demontes = tous.filter(b => lire(b, 'archive', false));

  // Q105 : ⋯ de la salle = Modifier (nom, couleur de la carte, secteurs) · Partager · Archiver
  const options = () => panneau(String(lire(salle, 'nom', '')), fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); renommer(); } } }, h('span.lib', S.renommer), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); couleurCarte(); } } }, h('span.lib', S.couleurCarte), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); ajouterSecteur(); } } }, h('span.lib', S.ajouterSecteur), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); partager(); } } }, h('span.lib', S.partager), h('span.val', '›')),
    h('button.ligne', { on: { click: async () => { fermer(); await changer(salle, { archive: !lire(salle, 'archive', false) }); message(lire(salle, 'archive', false) ? S.archivee : S.desarchivee); retour(); } } }, h('span.lib', lire(salle, 'archive', false) ? S.desarchiver : S.archiver), h('span.val', '›')),
    h('button.ligne', { on: { click: () => { fermer(); retirer(); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, S.retirer)))]);
  const couleurCarte = () => panneau(S.couleurCarte, fermer => [h('div.mini-salles.grille-salles', ...COULEURS_SALLES.map(c => h('button.mini-salle', { style: `background:${c}`, 'aria-label': c, 'aria-pressed': String(String(lire(salle, 'couleurCarte', '')) === c), on: { click: async () => { await changer(salle, { couleurCarte: c }); fermer(); ici({}); } } }, h('b', String(lire(salle, 'nom', ''))))))]);
  // Q107 : démonter tout un secteur d'un coup (l'historique des essais est gardé)
  const demonterSecteur = () => panneau(S.demonterSecteur, fermer => [h('p', { style: 'margin:0;line-height:1.45' }, S.demonterSecteurAide),
    h('button.btn.danger', { on: { click: async () => { for (const b of tous.filter(x => lire(x, 'secteur', '') === secteur && !lire(x, 'archive', false))) await changer(b, { archive: true }); fermer(); message(S.secteurDemonte); ici({}); } } }, S.demonterSecteurOui)]);
  const renommer = () => panneau(S.renommer, fermer => {
    const c = /** @type {HTMLInputElement} */ (h('input', { type: 'text', maxlength: 40, value: String(lire(salle, 'nom', '')) }));
    return [h('label.champ', S.nom, c), h('button.btn.principal', { on: { click: async () => { if (c.value.trim()) { await changer(salle, { nom: c.value.trim() }); fermer(); ici({}); } } } }, T.enregistrer)];
  });
  const ajouterSecteur = () => panneau(S.ajouterSecteur, fermer => {
    const c = /** @type {HTMLInputElement} */ (h('input', { type: 'text', maxlength: 20, placeholder: `S${secteurs.length + 1}` }));
    return [h('label.champ', S.nomSecteur, c), h('button.btn.principal', { on: { click: async () => {
      const s = await ajouter('secteur', { salle: id, discipline: d, nom: c.value.trim() || `S${secteurs.length + 1}`, ordre: secteurs.length });
      fermer(); ici({ secteur: s.id });
    } } }, S.creer)];
  });
  const retirer = () => panneau(S.retirer, fermer => [
    h('p', { style: 'margin:0' }, S.retirerAide),
    h('button.btn.danger', { on: { click: async () => { const r = await supprimer([salle]); fermer(); retour(); message(S.salleRetiree, { annuler: async () => { await r(); retour(); } }); } } }, S.retirerOui)
  ]);
  const partager = async () => {
    const texte = exporterSalle(salle, coffre.liste('secteur').filter(s => lire(s, 'salle') === id), blocsDe(id).filter(b => !lire(b, 'archive', false)));
    const nom = String(lire(salle, 'nom', 'salle')).normalize('NFD').replace(/[^\w -]/g, '').trim().replace(/\s+/g, '-') || 'salle';
    const r = await fichiers.partager(`${nom}.grimpred-salle.json`, texte);
    if (r === 'telecharge') message(S.fichierPret);
  };

  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', String(lire(salle, 'nom', ''))), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('section.entete-salle', { style: `background:${String(lire(salle, 'couleurCarte', '')) || COULEURS_SALLES[Math.max(0, coffre.liste('salle').sort((a, b) => String(lire(a, 'nom')).localeCompare(String(lire(b, 'nom')), 'fr')).findIndex(x => x.id === id)) % COULEURS_SALLES.length]}` },
        h('span.corps', h('b', String(lire(salle, 'nom', ''))),
          h('span.pilules', ...ds.map(x => h('span.pilule', { class: x }, picto(PICTOS[x], { taille: 12, trait: 2.2 }), x === 'bloc' ? 'Bloc' : 'Voie'))),
          h('span.petit', S.echelle(estCommune(echelle) ? (d === 'bloc' ? 'Fontainebleau' : 'Française') : `${echelle[0]?.n ?? ''} à ${echelle[echelle.length - 1]?.n ?? ''}`))),
        crayon(S.echelleTitre(d), () => ecranEchelle(racine, id, d, () => ici({})))),
      ds.length > 1 && h('div.segments', { role: 'group', 'aria-label': S.disciplines },
        ...ds.map(x => h('button', { 'aria-pressed': String(!lesDeux && x === d), on: { click: () => ici({ discipline: x, secteur: '', cotes: [], filtre: '' }) } }, x === 'bloc' ? 'Blocs' : 'Voies')),
        h('button', { 'aria-pressed': String(lesDeux), on: { click: () => ici({ discipline: 'deux', secteur: '', cotes: [], filtre: '' }) } }, S.lesDeux)),
      enBref(groupes, vue, ici),
      // V6 (0.6.5) : le ⋯ du secteur au bout de la rangée des secteurs
      secteurs.length > 0 && h('div.rangee-secteurs',
        h('div.segments', { role: 'group', 'aria-label': S.secteurs, style: 'overflow-x:auto;flex:1;min-width:0' },
          h('button', { 'aria-pressed': String(!secteur), on: { click: () => ici({ secteur: '' }) } }, S.tout),
          ...secteurs.map(s => h('button', { 'aria-pressed': String(s.id === secteur), on: { click: () => ici({ secteur: s.id }) } }, String(lire(s, 'nom', ''))))),
        secteur && h('button.icone', { 'aria-label': S.optionsSecteur, on: { click: demonterSecteur } }, '⋯')),
      h('div.grille',
        ...visibles.map(tuileDe),
        h('button.tuile-ajout', { on: { click: () => panneauBloc({ salle, discipline: d, secteur }, () => ici({})) } }, d === 'bloc' ? S.plusBloc : S.plusVoie)),
      visibles.length === 0 && h('p.petit', d === 'bloc' ? S.aucunBloc : S.aucuneVoie),
      demontes.length > 0 && h('div.repli', vue.demontes ? { 'open-repli': '' } : {},
        h('button.tete', { 'aria-expanded': String(!!vue.demontes), on: { click: () => ici({ demontes: !vue.demontes }) } },
          h('span', { style: 'color:var(--gris)' }, vue.demontes ? '▾' : '▸'), h('span', { style: 'flex:1' }, S.demontes), h('span.resume', S.historiqueGarde(demontes.length))),
        vue.demontes && h('div.corps-repli', h('div.grille', ...demontes.map(tuileDe))))),
    h('div.bas.rangee',
      h('button.btn.ajout', { on: { click: () => panneauBloc({ salle, discipline: d, secteur }, () => ici({})) } }, d === 'bloc' ? S.plusBlocBtn : S.plusVoieBtn))));
}

/**
 * Échelle d'une salle : niveaux et équivalences.
 * @param {HTMLElement} racine
 * @param {string} id
 * @param {Discipline} d
 * @param {() => void} retour
 */
function ecranEchelle(racine, id, d, retour) {
  const salle = /** @type {Element} */ (coffre.trouver(id));
  /** @type {Niveau[]} */
  const niveaux = echelleDe(salle, d).map(x => ({ ...x }));
  const enregistrer = async () => {
    const echelles = { ...lire(salle, 'echelles', {}), [d]: niveaux.filter(x => x.n.trim()) };
    await changer(salle, { echelles });
    retour();
  };
  const dessiner = () => {
    liste.replaceChildren(...niveaux.map((x, i) => h('div.niveau-ligne',
      h('input', { type: 'text', value: x.n, maxlength: 10, 'aria-label': S.niveauN(i + 1), style: 'width:70px;height:44px;border-radius:9px;border:1.5px solid var(--encre);background:transparent;padding:0 8px;font:800 17px var(--chiffres);color:var(--encre)',
        on: { input: (/** @type {Event} */ e) => { x.n = /** @type {HTMLInputElement} */ (e.target).value.trim(); } } }),
      h('span', { style: 'flex:1;color:var(--gris)' }, '≈'),
      h('select.choix-liste', { 'aria-label': S.equivalenceDe(x.n), on: { change: (/** @type {Event} */ e) => { x.eq = /** @type {HTMLSelectElement} */ (e.target).value; } } },
        ...COMMUNE[d].map(c => h('option', { value: c, selected: c === x.eq }, c))),
      h('button.btn.petit-btn', { 'aria-label': S.retirerNiveau(x.n), style: 'border-width:1px;border-color:var(--trait)', on: { click: () => { niveaux.splice(i, 1); dessiner(); } } }, '×'))));
  };
  const liste = h('section.lignes');
  const modele = /** @type {HTMLSelectElement} */ (h('select.choix-liste', { 'aria-label': S.modele, on: { change: (/** @type {Event} */ e) => {
    const v = /** @type {HTMLSelectElement} */ (e.target).value;
    if (!v) return;
    niveaux.splice(0, niveaux.length, ...niveauxDuModele(/** @type {any} */ (v), d));
    dessiner();
  } } }, h('option', { value: '' }, S.partirModele),
  ...Object.entries(MODELES).filter(([, m]) => /** @type {readonly string[]} */ (m.disciplines).includes(d)).map(([k, m]) => h('option', { value: k }, m.nom))));
  dessiner();
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', S.echelleTitre(d))),
    h('div.contenu',
      h('p.aide', S.echelleAide(d === 'bloc' ? 'Fontainebleau' : 'française')),
      modele, liste,
      h('button.btn.ajout.moyen', { on: { click: () => { const der = niveaux[niveaux.length - 1]; niveaux.push({ n: '', eq: der?.eq ?? COMMUNE[d][0] }); dessiner(); /** @type {HTMLInputElement|null} */ (liste.querySelector('.niveau-ligne:last-child input'))?.focus(); } } }, S.plusNiveau)),
    h('div.bas', h('button.btn.principal', { on: { click: enregistrer } }, T.enregistrer))));
}

/**
 * Panneau « Nouveau bloc » (ou modifier un bloc existant).
 * @param {{salle: Element, discipline: Discipline, secteur?: string, bloc?: Element, depart?: {couleur: string, nuance: string, niveau: string, inclinaison: string, secteur: string}}} o
 * @param {(bloc: Element) => void} fini
 */
export function panneauBloc(o, fini) {
  const echelle = echelleDe(o.salle, o.discipline);
  const secteurs = secteursDe(o.salle.id, o.discipline);
  const b = o.bloc;
  // Q157 : « Créer et en ajouter un autre » rouvre le panneau avec les réglages du précédent (o.depart)
  const d0 = o.depart;
  const etat = {
    couleur: b ? String(lire(b, 'couleur', 'rose')) : d0?.couleur ?? 'rose',
    nuance: b ? String(lire(b, 'nuance', '')) : d0?.nuance ?? '',
    niveau: b ? String(lire(b, 'niveau', '')) : d0?.niveau ?? (echelle[Math.floor(echelle.length / 2)]?.n ?? ''),
    inclinaison: b ? String(lire(b, 'inclinaison', 'vertical')) : d0?.inclinaison ?? 'vertical',
    secteur: b ? String(lire(b, 'secteur', '')) : d0?.secteur ?? (o.secteur ?? '')
  };
  /**
   * @param {HTMLElement} conteneur
   * @param {string} cle
   */
  const basculer = (conteneur, cle) => (/** @type {Event} */ e) => {
    const bouton = /** @type {HTMLElement} */ (e.currentTarget);
    /** @type {any} */ (etat)[cle] = bouton.dataset.v;
    conteneur.querySelectorAll('[aria-pressed]').forEach(x => x.setAttribute('aria-pressed', String(x === bouton)));
  };
  const zCouleurs = h('div.boites', { role: 'group', 'aria-label': S.couleur, style: 'grid-template-columns:repeat(auto-fill,minmax(44px,1fr));justify-items:center' });
  // Q27 : un appui long sur une couleur ouvre ses nuances (claire · normale · foncée).
  const zNuances = h('div.boites.nuances', { role: 'group', 'aria-label': S.nuance, style: 'grid-template-columns:repeat(3,1fr)' });
  const dessinerNuances = (/** @type {boolean} */ ouvert) => {
    zNuances.replaceChildren(...(ouvert ? Object.keys(NUANCES).filter(n => !(etat.couleur === 'blanc' && n === 'claire')).map(n => {
      const t = teinte(etat.couleur, n === 'normale' ? '' : n);
      return h('button.boite.nuance', { 'aria-pressed': String((etat.nuance || 'normale') === n), style: `background:${t.fond};color:${t.encre}`,
        on: { click: () => { etat.nuance = n === 'normale' ? '' : n; dessinerNuances(true); } } }, t.nom);
    }) : []));
  };
  zCouleurs.append(...Object.entries(COULEURS).map(([k, c]) => {
    let minuterie = 0, long = false;
    const choisir = () => { etat.couleur = k; zCouleurs.querySelectorAll('[aria-pressed]').forEach(x => x.setAttribute('aria-pressed', String(/** @type {HTMLElement} */ (x).dataset.v === k))); };
    return h('button.pastille-couleur', { class: k === 'blanc' ? 'claire' : '', 'data-v': k, 'aria-label': c.nom, 'aria-pressed': String(etat.couleur === k), style: `background:${c.fond}`,
      on: {
        pointerdown: () => { long = false; minuterie = window.setTimeout(() => { long = true; choisir(); dessinerNuances(true); }, 450); },
        pointerup: () => clearTimeout(minuterie), pointerleave: () => clearTimeout(minuterie),
        contextmenu: (/** @type {Event} */ e) => e.preventDefault(),
        click: () => { if (long) return; choisir(); etat.nuance = ''; dessinerNuances(false); }
      } });
  }));
  dessinerNuances(Boolean(etat.nuance));
  const zNiveaux = h('div.boites', { role: 'group', 'aria-label': S.niveau, style: `grid-template-columns:repeat(${Math.min(echelle.length, 9)},1fr)` });
  zNiveaux.append(...echelle.map(x => h('button.boite', { 'data-v': x.n, 'aria-pressed': String(etat.niveau === x.n), on: { click: basculer(zNiveaux, 'niveau') } }, x.n)));
  const zIncl = h('div.boites', { role: 'group', 'aria-label': S.inclinaison, style: 'grid-template-columns:repeat(4,1fr)' });
  zIncl.append(...Object.entries(INCLINAISONS).map(([k, x]) => h('button.boite', { 'data-v': k, 'aria-pressed': String(etat.inclinaison === k), on: { click: basculer(zIncl, 'inclinaison') } }, x.nom)));
  const champNom = /** @type {HTMLInputElement} */ (h('input', { type: 'text', maxlength: 30, value: b ? String(lire(b, 'nom', '')) : '' }));
  const champCouloir = /** @type {HTMLInputElement} */ (h('input', { type: 'text', inputmode: 'numeric', maxlength: 4, value: b ? String(lire(b, 'couloir', '')) : '' }));
  const selSecteur = /** @type {HTMLSelectElement} */ (h('select.choix-liste', { 'aria-label': S.secteur, on: { change: (/** @type {Event} */ e) => { etat.secteur = /** @type {HTMLSelectElement} */ (e.target).value; } } },
    h('option', { value: '' }, S.sansSecteur), ...secteurs.map(s => h('option', { value: s.id, selected: s.id === etat.secteur }, String(lire(s, 'nom', ''))))));

  panneau(b ? S.modifierBloc(o.discipline) : S.nouveauBloc(o.discipline), fermer => [
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('span.etiquette', S.couleur, h('span.petit', { style: 'font-weight:400;margin-left:6px' }, S.nuanceAide)), zCouleurs, zNuances),
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('span.etiquette', S.niveau), zNiveaux),
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('span.etiquette', S.inclinaison), zIncl),
    secteurs.length > 0 && selSecteur,
    o.discipline === 'voie' && h('label.champ', S.couloir, champCouloir),
    h('label.champ', S.nomFacultatif, champNom),
    h('button.btn.principal', { on: { click: async () => {
      const valeurs = { ...etat, nom: champNom.value.trim(), couloir: o.discipline === 'voie' ? champCouloir.value.trim() : '' };
      const el = b ? await changer(b, valeurs) : await ajouter('bloc', { salle: o.salle.id, discipline: o.discipline, monte: Date.now(), archive: false, ...valeurs });
      fermer(); fini(el);
    } } }, b ? T.enregistrer : S.creerBloc(o.discipline)),
    !b && h('button.btn.tonal', { on: { click: async () => {
      const valeurs = { ...etat, nom: champNom.value.trim(), couloir: o.discipline === 'voie' ? champCouloir.value.trim() : '' };
      const el = await ajouter('bloc', { salle: o.salle.id, discipline: o.discipline, monte: Date.now(), archive: false, ...valeurs });
      fermer(); fini(el); message(S.blocCree);
      panneauBloc({ ...o, depart: { ...etat } }, fini);
    } } }, S.creerEtAutre)
  ]);
}

/**
 * Fiche d'un bloc.
 * @param {HTMLElement} racine
 * @param {string} id
 * @param {() => void} retour
 */
export function ficheBloc(racine, id, retour) {
  const bloc = coffre.trouver(id);
  if (!bloc) { retour(); return; }
  const salle = /** @type {Element} */ (coffre.trouver(String(lire(bloc, 'salle'))));
  const d = /** @type {Discipline} */ (lire(bloc, 'discipline', 'bloc'));
  const sect = coffre.trouver(String(lire(bloc, 'secteur', '')));
  const archive = lire(bloc, 'archive', false);
  const monte = new Date(Number(lire(bloc, 'monte', 0))).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long' });
  const ici = () => ficheBloc(racine, id, retour);
  const essais = coffre.liste('passage').filter(p => lire(p, 'bloc') === id && p.carnet === monCarnet()).sort((a, b) => Number(lire(b, 'heure', 0)) - Number(lire(a, 'heure', 0)));
  // Q154 : flash, à vue ou après n essais, calculé à partir des passages
  const pr = premiereReussite(essais);
  const resumeEssais = pr ? `${S.resumeEssais(essais.length, '')} · ${T.seance.styleReussite(pr.style, pr.essais, new Date(pr.heure).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' }))}` : S.resumeEssais(essais.length, '');
  const projet = coffre.liste('projet').find(p => p.carnet === monCarnet() && lire(p, 'bloc') === id);
  const projetActif = projet ? Boolean(lire(projet, 'actif', false)) : false;
  const basculerProjet = async () => { if (projet) await changer(projet, { actif: !projetActif }); else await ajouter('projet', { bloc: id, actif: true }); ici(); };
  // Q157 : ★ à essayer (gardé avec le projet, propre au carnet)
  const etoile = projet ? Boolean(lire(projet, 'etoile', false)) : false;
  const basculerEtoile = async () => { if (projet) await changer(projet, { etoile: !etoile }); else await ajouter('projet', { bloc: id, actif: false, etoile: true }); ici(); };
  const grande = tuile(bloc, echelleDe(salle, d), { taille: 'grande' });
  grande.style.width = '80px'; grande.style.flex = 'none';
  grande.setAttribute('tabindex', '-1');
  const c = teinte(String(lire(bloc, 'couleur', 'blanc')), String(lire(bloc, 'nuance', '')));
  // Q105 : en-tête à la couleur de la prise ; ⋯ = Modifier · Démonter
  const options = () => panneau(nomDuBloc(bloc), fermer => [h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); panneauBloc({ salle, discipline: d, bloc }, ici); } } }, h('span.lib', S.modifier), h('span.val', '›')),
    h('button.ligne', { on: { click: async () => { fermer(); await changer(bloc, { archive: !archive }); message(archive ? S.remis : S.archive); retour(); } } }, h('span.lib', archive ? S.remettre : S.demonter, h('span.petit', S.historiqueGardeCourt)), h('span.val', '›')))]);
  const incl = String(lire(bloc, 'inclinaison', ''));
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', nomDuBloc(bloc)), h('button.icone', { 'aria-label': T.options, on: { click: options } }, '⋯')),
    h('div.contenu',
      h('section.entete-prise', { style: `background:${c.fond};color:${c.encre}` }, grande,
        h('div', { style: 'flex:1;display:flex;flex-direction:column;gap:3px' },
          h('b', { style: 'font-size:17px' }, String(lire(bloc, 'nom', '')) || nomDuBloc(bloc)),
          h('span', { style: 'font-size:13px' }, [incl ? (INCLINAISONS[/** @type {keyof typeof INCLINAISONS} */ (incl)]?.nom ?? '') : '', sect ? String(lire(sect, 'nom', '')) : '', lire(bloc, 'couloir', '') ? `couloir ${lire(bloc, 'couloir', '')}` : ''].filter(Boolean).join(' · ')),
          h('span', { style: 'font-size:13px;opacity:.9' }, [String(lire(salle, 'nom', '')), S.monteLe(monte)].join(' · ')))),
      archive && h('p.aide', S.estDemonte),
      h('button.carte-lien', { role: 'switch', 'aria-checked': String(projetActif), on: { click: basculerProjet } },
        h('span.corps', { style: 'gap:2px' }, h('b', S.projet), h('span.petit', S.projetAide)),
        h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(projetActif) })),
      h('button.carte-lien', { role: 'switch', 'aria-checked': String(etoile), on: { click: basculerEtoile } },
        h('span.corps', { style: 'gap:2px' }, h('b', S.aEssayer), h('span.petit', S.aEssayerAide)),
        h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(etoile) })),
      h('section.repli', { 'open-repli': '' },
        h('div.tete', { style: 'min-height:44px;display:flex;align-items:center;gap:10px;padding:0 14px;background:var(--tete);font-weight:700' }, h('span', { style: 'flex:1' }, S.mesEssais), h('span.resume', resumeEssais),
          // Q149 : un passage hors séance, depuis la fiche du bloc
          h('button.btn.ajout.petit-btn', { 'aria-label': T.passage.plus, on: { click: () => panneauResultat({ bloc, salle, discipline: d }, ici) } }, '+')),
        essais.length === 0 ? h('p.aide', { style: 'padding:12px 14px;margin:0' }, S.aucunEssai) :
        h('div', ...essais.map(p => {
          const r = String(lire(p, 'resultat', ''));
          const note = r === 'echec' ? (T.bilan.causes[/** @type {keyof typeof T.bilan.causes} */ (lire(p, 'cause', ''))] ?? '') : (T.seance.ressentis[/** @type {keyof typeof T.seance.ressentis} */ (lire(p, 'ressenti', ''))] ?? '');
          return h('div.niveau-ligne', { style: 'font-size:14px' },
            h('span', { style: 'flex:1' }, new Date(Number(lire(p, 'heure', 0))).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'short' })),
            h('span.petit', note),
            h('span.marque-ligne', { class: r === 'ok' ? 'ok' : r === 'echec' ? 'echec' : 'sec' }, r === 'ok' ? '✓' : r === 'sec' ? 's' : '✗'));
        })))),
    ));
}
