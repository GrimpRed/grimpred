// Mon profil (D12 modifiée, Q49, Q96 à Q101) : ce que le grimpeur déclare.
// En-tête (initiale, prénom, rôle, niveau en résumé), 4 grandes tuiles
// (Mes infos · Mon objectif · Mes jours · Mon coach / Mes grimpeurs),
// Mes salles en carte pleine largeur, ligne « Je suis coach ».
// Le coach qui a ouvert le carnet d'un grimpeur voit le profil de ce grimpeur (Q98).

import { h, afficher, panneau, picto, PICTOS } from './dom.js';
import { T } from '../textes.js';
import * as coffre from '../stockage/coffre.js';
import { changer, monCarnet, proprietaire } from '../session.js';
import { lire } from '../noyau/modele.js';
import { joursHabituels } from '../noyau/assistant.js';
import { etatJalons, joursRestants } from '../noyau/plan.js';
import { grandeTuile, septJours, crayon, pastilles, ICO } from './tuiles.js';
import { anneesDepuis } from '../noyau/personne.js';
import { estCoach, grimpeurs, ecranGrimpeurs, ecranMonCoach } from './coach.js';
import { objectifActif, jalonsDe, ecranObjectif, editeurObjectif } from './objectif.js';
import { ecranSalles, nouvelleSalle as nouvelleSalleDepuis, COULEURS_SALLES } from './salles.js';
import { afficherReglages } from './reglages.js';

/** @typedef {import('../noyau/modele.js').Element} Element */

const P = T.profil;
const ACTS = /** @type {const} */ (['bloc', 'voie', 'maison', 'course']);
const profilDu = (/** @type {string} */ c) => coffre.liste('profil').find(p => p.carnet === c);

/**
 * Jours habituels (Q43, Q100) : ceux encodés, sinon devinés d'après les séances.
 * @param {string} carnet
 * @returns {{jours: string[][], devines: boolean}} lundi d'abord, jusqu'à 4 activités par jour
 */
export function joursDe(carnet) {
  const p = profilDu(carnet);
  /** @type {Record<string, string[]>|null} */
  const enc = p ? lire(p, 'jours', /** @type {Record<string, string[]>|null} */ (null)) : null;
  if (enc) return { jours: Array.from({ length: 7 }, (_, i) => enc[String(i)] ?? []), devines: false };
  const seances = coffre.liste('seance').filter(s => s.carnet === carnet);
  const d = joursHabituels(seances);
  return { jours: Array.from({ length: 7 }, (_, i) => d[String(i)] ? [String(d[String(i)])] : []), devines: true };
}

/**
 * Contenu de l'onglet Mon profil.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, evolution: () => void, effacer: () => Promise<void>}} nav
 * @returns {HTMLElement[]}
 */
export function ongletProfil(racine, nav) {
  // Remarque du 14/12 : Mon profil reste toujours le tien, même quand le coach a ouvert un autre carnet.
  const c = proprietaire();
  const p = profilDu(c);
  const prenom = String((p && lire(p, 'prenom', '')) || '');
  const passages = coffre.liste('passage').filter(x => x.carnet === c);
  // Étiquette (0.7.1) : plus de raccourci « Bloc 6A · Voie 5a › » ; ce qui décrit la personne
  const ans = p ? anneesDepuis(String(lire(p, 'debutEscalade', ''))) : null;
  const nc = p ? String(lire(p, 'niveauCoach', '')) : '';
  const discP = p ? String(lire(p, 'discipline', '')) : '';
  const ligne2 = [T.infos.niveaux[/** @type {'debutant'} */ (nc)], { bloc: 'Bloc', voie: 'Voie', deux: 'Bloc et voie' }[discP]].filter(Boolean).join(' · ');
  const coach = estCoach();
  const photo = p ? String(lire(p, 'photo', '')) : '';

  const entete = h('section.entete-profil',
    h('button.avatar-profil', { 'aria-label': P.photo, on: { click: () => choisirPhoto(p, nav.revenir) } },
      photo ? h('img', { src: photo, alt: '' }) : h('span.initiale-profil', (prenom.trim()[0] ?? '•').toUpperCase()),
      h('span.badge-photo', { 'aria-hidden': 'true' }, picto(ICO.photo, { taille: 13 }))),
    h('span.corps',
      // F10 : sans prénom, on invite à l'ajouter plutôt que de répéter « Mon profil »
      prenom ? h('b.prenom', prenom) : h('button.niveau-lien', { on: { click: () => afficherReglages(racine, { retour: nav.revenir, effacer: nav.effacer }, 'infos') } }, `${P.ajoutePrenom} ›`),
      h('span.role', [coach ? P.grimpeurCoach : P.grimpeur, ans !== null ? T.infos.ansEscalade(ans) : ''].filter(Boolean).join(' · ')),
      ligne2 && h('span.role', { style: 'opacity:.8;font-size:12.5px' }, ligne2)));

  // Mes infos : les jours habituels (la discipline et le niveau sont déjà dans l'en-tête)
  const j = joursDe(c);
  const nbJours = j.jours.filter(x => x.length).length;
  // Mon objectif
  const o = objectifActif();
  let objGrand = P.aFixer, objSous = '';
  if (o) {
    const ech = Number(lire(o, 'echeance', 0));
    objGrand = [String(lire(o, 'titre', '')), ech ? new Date(ech).toLocaleDateString('fr-BE', { month: 'short' }) : ''].filter(Boolean).join(' · ');
    const etats = etatJalons(jalonsDe(o), passages, coffre.trouver);
    const i = etats.findIndex(e => e.enCours);
    objSous = i >= 0 ? P.jalon(i + 1, etats.length) : '';
    void joursRestants;
  }
  // Mon coach / Mes grimpeurs
  const liensCoach = coffre.liste('lien').filter(l => l.carnet === proprietaire() && String(lire(l, 'role', '')) === 'coach' && !lire(l, 'fin', false));
  const gs = grimpeurs();
  const quatrieme = coach
    ? grandeTuile({ teinte: 'var(--rubrique)', ico: ICO.groupe, titre: P.grimpeurs, grand: P.nGrimpeurs(gs.length), nom: 'grimpeurs',
      sous: gs.map(g => String(lire(g, 'prenom', ''))).join(' · '),
      bas: pastilles(gs.map(g => { const k = Number(lire(g, 'couleur', 0)) % 8; return { lettre: String(lire(g, 'prenom', '?'))[0]?.toUpperCase() ?? '?', fond: `var(--gp${k})`, encre: `var(--g${k})` }; })),
      onclick: () => ecranGrimpeurs(racine, nav.revenir) })
    : grandeTuile({
      teinte: 'var(--rubrique)', ico: ICO.groupe, titre: liensCoach.length > 1 ? P.coachs : P.coach, nom: 'coach',
      grand: liensCoach.length > 1 ? P.nCoachs(liensCoach.length) : liensCoach.length ? String(lire(liensCoach[0], 'prenom', '')) : P.aucunCoach,
      sous: liensCoach.length === 1 && lire(liensCoach[0], 'dernierEnvoi', 0) ? P.envoyeIlYa('', Math.floor((Date.now() - Number(lire(liensCoach[0], 'dernierEnvoi', 0))) / 86_400_000)).replace(/^ · /, '') : '',
      onclick: () => ecranMonCoach(racine, nav.revenir)
    });
  // Mes salles : tuile comme les autres (nombre et couleurs) ; toucher → liste des salles
  const salles = coffre.liste('salle').filter(s => !lire(s, 'archive', false)).sort((a, b) => String(lire(a, 'nom')).localeCompare(String(lire(b, 'nom')), 'fr'));
  const toutes = coffre.liste('salle').sort((a, b) => String(lire(a, 'nom')).localeCompare(String(lire(b, 'nom')), 'fr'));
  const couleurDe = (/** @type {Element} */ s) => String(lire(s, 'couleurCarte', '')) || COULEURS_SALLES[toutes.indexOf(s) % COULEURS_SALLES.length];

  return [
    h('header.entete', h('h1.grand', P.titre)),
    h('div.contenu',
      entete,
      h('div.grille-tuiles',
        grandeTuile({ teinte: 'var(--rubrique)', ico: ICO.profil, titre: P.infos, grand: P.nJoursSemaine(nbJours),
          bas: septJours(j.jours.map(x => x[0] ?? '')), onclick: () => afficherReglages(racine, { retour: nav.revenir, effacer: nav.effacer }, 'infos'), nom: 'infos' }),
        grandeTuile({ teinte: 'var(--prog)', plein: true, ico: ICO.cible, titre: P.objectif, grand: objGrand, sous: objSous, onclick: () => o ? ecranObjectif(racine, nav.revenir) : editeurObjectif(racine, nav.revenir), nom: 'objectif' }),
        grandeTuile({ teinte: 'var(--rubrique)', ico: ICO.salle, titre: P.salles, nom: 'salles', grand: P.nSalles(salles.length),
          sous: salles.map(s => String(lire(s, 'nom', ''))).join(' · '),
          bas: pastilles(salles.map(s => ({ lettre: String(lire(s, 'nom', '?'))[0]?.toUpperCase() ?? '?', fond: couleurDe(s) }))),
          onclick: () => salles.length ? ecranSalles(racine, nav.revenir) : nouvelleSalleDepuis(racine, nav.revenir) }),
        quatrieme))
  ];
}

/**
 * Photo du profil (remarque du 14/12) : facultative, réduite à 256 px, gardée chiffrée dans le carnet ;
 * jamais envoyée au coach.
 * @param {Element|undefined} p @param {() => void} revenir
 */
function choisirPhoto(p, revenir) {
  if (!p) return;
  const prendre = () => {
    const input = /** @type {HTMLInputElement} */ (h('input', { type: 'file', accept: 'image/*' }));
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      if (!f) return;
      const url = await reduire(f, 256);
      if (url) { await changer(p, { photo: url }); revenir(); }
    });
    input.click();
  };
  if (!lire(p, 'photo', '')) { prendre(); return; }
  panneau(P.photo, fermer => [h('p.aide', P.photoAide), h('div.lignes',
    h('button.ligne', { on: { click: () => { fermer(); prendre(); } } }, h('span.lib', P.photoChoisir), h('span.val', '›')),
    h('button.ligne', { on: { click: async () => { fermer(); await changer(p, { photo: '' }); revenir(); } } }, h('span.lib', { style: 'color:var(--echec-texte)' }, P.photoRetirer)))]);
}
/** Réduit une image en carré (JPEG). @param {File} f @param {number} taille @returns {Promise<string>} */
function reduire(f, taille) {
  return new Promise(res => {
    const img = new Image();
    const url = URL.createObjectURL(f);
    img.onload = () => {
      const cote = Math.min(img.width, img.height);
      const c = document.createElement('canvas'); c.width = c.height = taille;
      const ctx = c.getContext('2d');
      if (!ctx) { res(''); return; }
      ctx.drawImage(img, (img.width - cote) / 2, (img.height - cote) / 2, cote, cote, 0, 0, taille, taille);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); res(''); };
    img.src = url;
  });
}

/**
 * Les jours habituels en lignes (Q43, Q100), pour Mes infos : jusqu'à 4 activités par jour ;
 * devinés tant que rien n'est encodé.
 * @param {() => void} ici
 * @returns {Array<HTMLElement|false>}
 */
export function lignesJours(ici) {
  const c = proprietaire();
  const p = profilDu(c);
  const { jours, devines } = joursDe(c);
  /** @param {string[][]} js */
  const garder = async (js) => { if (p) await changer(p, { jours: Object.fromEntries(js.map((x, i) => [String(i), x])) }); ici(); };
  /** @param {number} i */
  const choisir = (i) => panneau(P.joursNoms[i], fermer => {
    const choisis = new Set(jours[i]);
    const zone = h('div.boites', { style: 'grid-template-columns:repeat(2,1fr)' });
    const dessiner = () => zone.replaceChildren(
      h('button.boite', { 'aria-pressed': String(choisis.size === 0), style: 'min-height:52px', on: { click: () => { choisis.clear(); dessiner(); } } }, P.repos),
      ...ACTS.map(a => h('button.boite.activite', { class: a, 'aria-pressed': String(choisis.has(a)), style: 'min-height:52px',
        on: { click: () => { if (choisis.has(a)) choisis.delete(a); else if (choisis.size < 4) choisis.add(a); dessiner(); } } }, picto(PICTOS[a], { taille: 18 }), T.seance.activites[a])));
    dessiner();
    return [h('span.petit', P.jusqua4), zone,
      h('button.btn.principal', { on: { click: async () => { fermer(); const js = jours.map(x => [...x]); js[i] = ACTS.filter(a => choisis.has(a)); await garder(js); } } }, T.enregistrer)];
  });
  return [
    devines && h('div.rappel.ligne-devines', h('span', { style: 'flex:1' }, P.devines), h('button.btn.principal.petit-btn', { on: { click: () => garder(jours) } }, P.confirmer)),
    h('div.lignes', ...jours.map((acts, i) => h('button.ligne', { class: devines ? 'devine' : '', on: { click: () => choisir(i) } },
      h('span.lib', P.joursNoms[i]),
      h('span.val', ...(acts.length ? acts.map(a => h('span.pilule', { class: a }, picto(PICTOS[/** @type {'bloc'} */ (a)], { taille: 12, trait: 2.2 }), T.seance.activites[/** @type {'bloc'} */ (a)])) : [P.repos]), ' ›'))))];
}

/**
 * Mes jours (Q43, Q100) : 7 lignes, jusqu'à 4 activités par jour ; devinés tant que rien n'est encodé.
 * @param {HTMLElement} racine @param {() => void} retour
 */
export function ecranJours(racine, retour) {
  const c = monCarnet();
  const ici = () => ecranJours(racine, retour);
  const p = profilDu(c);
  const { jours, devines } = joursDe(c);
  /** @param {string[][]} js */
  const garder = async (js) => { if (p) await changer(p, { jours: Object.fromEntries(js.map((x, i) => [String(i), x])) }); ici(); };
  /** @param {number} i */
  const choisir = (i) => panneau(P.joursNoms[i], fermer => {
    const choisis = new Set(jours[i]);
    const zone = h('div.boites', { style: 'grid-template-columns:repeat(2,1fr)' });
    const dessiner = () => zone.replaceChildren(
      h('button.boite', { 'aria-pressed': String(choisis.size === 0), style: 'min-height:52px', on: { click: () => { choisis.clear(); dessiner(); } } }, P.repos),
      ...ACTS.map(a => h('button.boite.activite', { class: a, 'aria-pressed': String(choisis.has(a)), style: 'min-height:52px',
        on: { click: () => { if (choisis.has(a)) choisis.delete(a); else if (choisis.size < 4) choisis.add(a); dessiner(); } } }, picto(PICTOS[a], { taille: 18 }), T.seance.activites[a])));
    dessiner();
    return [h('span.petit', P.jusqua4), zone,
      h('button.btn.principal', { on: { click: async () => { fermer(); const js = jours.map(x => [...x]); js[i] = ACTS.filter(a => choisis.has(a)); await garder(js); } } }, T.enregistrer)];
  });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: retour } }, '‹'), h('h1', P.mesJours)),
    h('div.contenu',
      devines && h('div.rappel.ligne-devines', h('span', { style: 'flex:1' }, P.devines), h('button.btn.principal.petit-btn', { on: { click: () => garder(jours) } }, P.confirmer)),
      h('div.lignes', ...jours.map((acts, i) => h('button.ligne', { class: devines ? 'devine' : '', on: { click: () => choisir(i) } },
        h('span.lib', P.joursNoms[i]),
        h('span.val', ...(acts.length ? acts.map(a => h('span.pilule', { class: a }, picto(PICTOS[/** @type {'bloc'} */ (a)], { taille: 12, trait: 2.2 }), T.seance.activites[/** @type {'bloc'} */ (a)])) : [P.repos]), ' ›')))))));
}

void crayon;
