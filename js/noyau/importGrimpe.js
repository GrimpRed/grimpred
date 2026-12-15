// Reprise des données de Grimpe 9.01 (v0.7, D6, Q134 = A, Q135).
// Lit un fichier « grimpe-export » (un carnet, ou tous les carnets d'un coach) et le traduit
// en éléments GrimpRed. Fonctions pures : l'écran s'occupe d'enregistrer (coffre.importer).
//
// Règles :
// - les identifiants sont tirés de ceux de Grimpe : reprendre deux fois le même fichier ne crée
//   aucun doublon, et un fichier plus récent met à jour ce qui a changé (fusion champ par champ) ;
// - chaque champ porte l'heure de l'export : ce que tu as changé dans GrimpRed après la reprise gagne ;
// - salles, secteurs et blocs (communs) vont dans le carnet du propriétaire du téléphone ;
// - les blocs construits deviennent des cycles (dates et phases) ; seules les séances prévues
//   à venir deviennent des séances prévues ; les séances passées non faites ne sont pas reprises.

import { creer } from './modele.js';
import { COMMUNE, COULEURS, niveauxDuModele } from './echelles.js';

/** @typedef {import('./modele.js').Element} Element */
/** @typedef {import('./modele.js').TypeElement} TypeElement */
/** @typedef {import('./echelles.js').Discipline} Discipline */
/** @typedef {import('./echelles.js').Niveau} Niveau */

export const FORMAT_GRIMPE = 'grimpe-export';
const JOUR = 86_400_000;
const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/**
 * Le texte est-il un export de Grimpe ? Renvoie l'objet, ou null.
 * @param {string} texte
 * @returns {any}
 */
export function lireGrimpe(texte) {
  if (!texte.includes(`"${FORMAT_GRIMPE}"`)) return null;
  try {
    const o = JSON.parse(texte);
    return o && o.format === FORMAT_GRIMPE && o.doc && typeof o.doc === 'object' ? o : null;
  } catch { return null; }
}

/**
 * Les carnets du fichier : le carnet ouvert dans Grimpe, puis les autres (sauvegarde d'un coach).
 * @param {any} obj
 * @returns {Array<{cle: string, prenom: string, moi: boolean, doc: any, programme: any[]|null}>}
 */
export function carnetsGrimpe(obj) {
  const a = obj.annuaire && Array.isArray(obj.carnets) ? obj.annuaire : null;
  const actif = a ? String(obj.carnetActif || a.actif || '') : '';
  const infos = (/** @type {string} */ id) => (a ? (a.carnets || []).find((/** @type {any} */ c) => c.id === id) : null) || {};
  const cleDe = (/** @type {any} */ doc, /** @type {string} */ id) => String(doc?.profil?.id || id || 'c1');
  const coach = Boolean(a && a.role === 'coach');
  const premier = infos(actif);
  const out = [{ cle: cleDe(obj.doc, actif), prenom: String(obj.doc?.profil?.prenom || premier.prenom || ''), moi: !coach || Boolean(premier.moi), doc: obj.doc, programme: Array.isArray(obj.programme) ? obj.programme : null }];
  if (a) for (const c of obj.carnets) {
    if (!c || !c.doc || c.id === actif) continue;
    const i = infos(c.id);
    out.push({ cle: cleDe(c.doc, c.id), prenom: String(c.doc?.profil?.prenom || i.prenom || ''), moi: Boolean(i.moi), doc: c.doc, programme: null });
  }
  return out;
}

/** Le fichier vient-il d'un coach (rôle coach dans l'annuaire) ? @param {any} obj */
export const estFichierCoach = (obj) => Boolean(obj.annuaire && obj.annuaire.role === 'coach');

// --- Vocabulaires ---

/** @param {string} iso @returns {number} minuit local */
export function deIso(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : 0;
}
/** @param {number} t */
const minuit = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
/** @param {number} t @param {number} n */
const plusJours = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
/** @param {number} t */
const lundiDe = (t) => { const d = new Date(t); return plusJours(minuit(t), -((d.getDay() + 6) % 7)); };

/**
 * Cotation de Grimpe → échelle commune de GrimpRed (« 5b+ » → « 5b », « 2 » → « 3 », au-delà de la liste → le plus haut).
 * @param {Discipline} d @param {string} cot
 */
export function coteCommune(d, cot) {
  const c = String(cot || '').trim();
  if (!c) return '';
  const l = COMMUNE[d];
  const x = d === 'bloc' ? c.toUpperCase().replace(/^(\d)([A-C])/, '$1$2') : c.toLowerCase();
  if (l.includes(x)) return x;
  const sans = x.replace(/\+$/, '');
  if (l.includes(sans)) return sans;
  const chiffre = parseInt(x, 10);
  if (Number.isFinite(chiffre)) {
    if (chiffre < 3) return l[0];
    const meme = l.filter(v => parseInt(v, 10) === chiffre);
    if (meme.length) return meme[meme.length - 1];
    if (chiffre > parseInt(l[l.length - 1], 10)) return l[l.length - 1];
  }
  return '';
}

/** @type {Record<string, Discipline>} */
const DISC = { Bloc: 'bloc', Voie: 'voie' };
/** @param {string} a @returns {'bloc'|'voie'|'maison'|'course'|''} */
export function activiteDe(a) {
  if (a === 'Bloc') return 'bloc';
  if (a === 'Voie' || a === 'Escalade extérieur') return 'voie';
  if (a === 'Course') return 'course';
  if (a === 'Maison' || a === 'Repos actif' || a === 'Autre sport' || a === 'Autre') return 'maison';
  return '';
}
/** @param {string} p */
export function inclinaisonDe(p) {
  if (p === 'Dalle') return 'dalle';
  if (p === 'Toit') return 'toit';
  if (['Léger dévers', 'Dévers', 'Surplomb', 'Fort dévers'].includes(p)) return 'devers';
  return 'vertical';
}
/** @type {Record<string, [string, string]>} couleur de Grimpe → [couleur GrimpRed, nuance] */
const TEINTES = {
  'Rouge': ['rouge', ''], 'Corail': ['rouge', 'claire'], 'Framboise': ['rouge', 'foncee'], 'Bordeaux': ['rouge', 'foncee'],
  'Rose': ['rose', ''], 'Rose pâle': ['rose', 'claire'], 'Fuchsia': ['rose', 'foncee'],
  'Orange': ['orange', ''], 'Abricot': ['orange', 'claire'], 'Saumon': ['orange', 'claire'], 'Orange foncé': ['orange', 'foncee'],
  'Jaune': ['jaune', ''], 'Jaune pâle': ['jaune', 'claire'], 'Jaune fluo': ['jaune', ''], 'Moutarde': ['jaune', 'foncee'],
  'Vert': ['vert', ''], 'Vert clair': ['vert', 'claire'], 'Vert pomme': ['vert', 'claire'], 'Vert foncé': ['vert', 'foncee'], 'Kaki': ['vert', 'foncee'],
  'Turquoise': ['bleu', 'claire'], 'Menthe': ['vert', 'claire'], 'Pétrole': ['bleu', 'foncee'],
  'Bleu': ['bleu', ''], 'Bleu clair': ['bleu', 'claire'], 'Bleu ciel': ['bleu', 'claire'], 'Bleu roi': ['bleu', ''], 'Bleu foncé': ['bleu', 'foncee'],
  'Violet': ['violet', ''], 'Mauve': ['violet', 'claire'], 'Lilas': ['violet', 'claire'], 'Prune': ['violet', 'foncee'],
  'Marron': ['orange', 'foncee'], 'Caramel': ['orange', 'foncee'], 'Chocolat': ['orange', 'foncee'], 'Beige': ['blanc', 'foncee'],
  'Gris': ['blanc', 'foncee'], 'Gris clair': ['blanc', 'foncee'], 'Anthracite': ['noir', 'claire'], 'Noir': ['noir', ''], 'Blanc': ['blanc', ''], 'Crème': ['blanc', '']
};
/** @param {string} hex */
const rgb = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); const n = m ? parseInt(m[1], 16) : 0; return [n >> 16, (n >> 8) & 255, n & 255]; };
/**
 * Couleur de prise de Grimpe (nom de la palette, ou couleur propre à la salle) → [couleur, nuance].
 * @param {string} nom @param {any} salle
 * @returns {[string, string]}
 */
export function teinteDe(nom, salle) {
  if (TEINTES[nom]) return TEINTES[nom];
  const perso = (salle?.couleurs || []).find((/** @type {any} */ c) => c.nom === nom);
  if (!perso) return ['blanc', ''];
  const [r, g, b] = rgb(perso.hex);
  let mieux = 'blanc', d0 = Infinity;
  for (const [k, c] of Object.entries(COULEURS)) { const [r2, g2, b2] = rgb(c.fond); const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2; if (d < d0) { d0 = d; mieux = k; } }
  return [mieux, ''];
}
/** @type {Record<string, string>} */
const ZONES = { 'Doigts': 'doigts', 'Poignet': 'poignet', 'Coude': 'coude', 'Coudes': 'coude', 'Épaule': 'epaule', 'Épaules': 'epaule', 'Dos': 'dos', 'Genou': 'genou' };
/** @type {Record<string, string>} */
const CAUSES = { 'Lecture': 'technique', 'Pieds': 'technique', 'Placement ou gainage': 'technique', 'Force': 'bras', 'Endurance': 'bras', 'Peur': 'tete' };
/** @type {Record<string, string>} rôle d'un jour dans un bloc de Grimpe → activité */
const ROLES = { voie: 'voie', dure: 'bloc', volume: 'bloc', bloc: 'bloc', course: 'course', prevention: 'maison', maison: 'maison' };
const PHASES = new Set(['respiration', 'base', 'construction', 'realisation', 'decharge']);

/**
 * L'échelle d'une salle de Grimpe pour une discipline.
 * @param {any} salle @param {Discipline} d
 * @returns {Niveau[]}
 */
export function echelleDe(salle, d) {
  const c = salle?.cotation?.[d === 'bloc' ? 'Bloc' : 'Voie'];
  const liste = Array.isArray(c?.liste) ? c.liste : [];
  if (c && (c.mode === 'liste' || c.mode === 'couleurs') && liste.length) {
    /** @type {Niveau[]} */
    const out = [];
    for (const x of liste) {
      const n = String(x.salle ?? x.nom ?? x.couleur ?? '').trim();
      if (n && !out.some(y => y.n === n)) out.push({ n, eq: coteCommune(d, String(x.app || '')) || '' });
    }
    if (out.length) return out;
  }
  return niveauxDuModele(d === 'bloc' ? 'fontainebleau' : 'francaise', d);
}

/**
 * Le contenu d'une séance de Grimpe → titre, consigne, étapes, plan B.
 * @param {string} contenu @param {string} defaut
 */
export function lireContenu(contenu, defaut) {
  let titre = '', dansB = false;
  /** @type {string[]} */ const consignes = [];
  /** @type {string[]} */ const etapes = [];
  /** @type {string[]} */ const planB = [];
  const propre = (/** @type {string} */ l) => l.replace(/\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
  for (const brut of String(contenu || '').split('\n')) {
    const l = brut.trim();
    if (!l) continue;
    if (l.startsWith('## ')) {
      if (/remplacement|plan b|sans partenaire|pas de partenaire/i.test(l)) { dansB = true; continue; }
      if (!titre) titre = propre(l.slice(3));
      dansB = false; continue;
    }
    const texte = propre(l.replace(/^[>!]\s*/, ''));
    if (!texte) continue;
    if (dansB) { planB.push(texte); continue; }
    if (l.startsWith('!')) { if (consignes.length < 2) consignes.push(texte); continue; }
    etapes.push(texte);
  }
  return { titre: titre || defaut, consigne: consignes.join(' '), etapes, planB: planB.join('\n') };
}

/**
 * Traduit un fichier de Grimpe.
 * @param {any} obj  l'objet lu par lireGrimpe
 * @param {{auteur: string, carnetDe: (cle: string, moi: boolean) => string, proprio: string, maintenant?: number, programmeActif?: (carnet: string) => boolean}} o
 *   carnetDe : le carnet GrimpRed qui reçoit un carnet de Grimpe ; proprio : le carnet du téléphone (salles, blocs)
 * @returns {{elements: Element[], resume: {carnets: number, seances: number, passages: number, salles: number, blocs: number, douleurs: number, mesures: number, prevues: number, cycles: number, sansDate: number}}}
 */
export function convertirGrimpe(obj, o) {
  const t = Date.parse(String(obj.exporteLe || '')) || o.maintenant || Date.now();
  const auj = minuit(o.maintenant ?? Date.now());
  /** @type {Map<string, Element>} */
  const els = new Map();
  const resume = { carnets: 0, seances: 0, passages: 0, salles: 0, blocs: 0, douleurs: 0, mesures: 0, prevues: 0, cycles: 0, sansDate: 0 };
  /** @param {TypeElement} type @param {string} id @param {string} carnet @param {Record<string, unknown>} v */
  const mettre = (type, id, carnet, v) => { if (!els.has(id)) els.set(id, creer(type, v, { carnet, auteur: o.auteur, maintenant: t, id })); return id; };

  // --- Salles (communes : dans le carnet du téléphone ; une salle recopiée chez plusieurs grimpeurs n'est créée qu'une fois) ---
  /** @type {Map<string, any>} */
  const salles = new Map();
  const carnets = carnetsGrimpe(obj);
  for (const c of carnets) for (const s of c.doc.salles || []) if (s && s.id && !salles.has(s.id)) salles.set(s.id, s);
  const idSalle = (/** @type {string} */ s) => salles.has(s) ? `G-salle-${s}` : '';
  /** @type {Map<string, string>} */
  const idBloc = new Map();
  for (const s of salles.values()) {
    const voies = (s.voies || []).filter((/** @type {any} */ v) => v && v.id);
    /** @type {Set<Discipline>} */
    const ds = new Set();
    if (/bloc/i.test(s.type || '')) ds.add('bloc');
    if (/voie/i.test(s.type || '')) ds.add('voie');
    for (const v of voies) if (DISC[v.disc]) ds.add(DISC[v.disc]);
    if (!ds.size) ds.add('bloc');
    /** @type {Record<string, Niveau[]>} */
    const echelles = {};
    for (const d of ds) echelles[d] = echelleDe(s, d);
    const sid = mettre('salle', `G-salle-${s.id}`, o.proprio, { nom: String(s.nom || 'Salle'), disciplines: [...ds], echelles });
    resume.salles++;
    const secteurs = (s.secteurs || []).filter((/** @type {any} */ x) => x && x.id);
    secteurs.forEach((/** @type {any} */ x, /** @type {number} */ i) => {
      const discs = new Set(voies.filter((/** @type {any} */ v) => v.secteurId === x.id).map((/** @type {any} */ v) => DISC[v.disc]).filter(Boolean));
      const d = discs.size === 1 ? [...discs][0] : [...ds][0];
      mettre('secteur', `G-secteur-${s.id}-${x.id}`, o.proprio, { salle: sid, discipline: d, nom: String(x.nom || `S${i + 1}`), ordre: i });
    });
    for (const v of voies) {
      const d = DISC[v.disc] || [...ds][0];
      const ech = echelles[d] ?? echelleDe(s, d);
      const app = coteCommune(d, v.cot);
      let niveau = String(v.cotSalle || '').trim();
      if (!ech.some(x => x.n === niveau)) niveau = ech.find(x => x.eq === app)?.n ?? niveau ?? '';
      const [couleur, nuance] = teinteDe(String(v.couleur || ''), s);
      const id = mettre('bloc', `G-bloc-${s.id}-${v.id}`, o.proprio, {
        salle: sid, discipline: d, couleur, nuance, niveau, inclinaison: inclinaisonDe(String(v.profil || '')),
        secteur: v.secteurId && secteurs.some((/** @type {any} */ x) => x.id === v.secteurId) ? `G-secteur-${s.id}-${v.secteurId}` : '',
        nom: String(v.nom || ''), couloir: d === 'voie' ? String(v.couloir || '') : '',
        monte: deIso(v.ouverte) || t, archive: Boolean(v.demontee) || v.statut === 'demontee'
      });
      idBloc.set(`${s.id}/${v.id}`, id);
      resume.blocs++;
    }
  }

  for (const c of carnets) {
    resume.carnets++;
    const carnet = o.carnetDe(c.cle, c.moi);
    const doc = c.doc, k = c.cle;
    const etoiles = new Set();
    for (const s of doc.salles || []) for (const v of s.voies || []) if (v && v.etoile && idBloc.has(`${s.id}/${v.id}`)) etoiles.add(idBloc.get(`${s.id}/${v.id}`));
    for (const b of etoiles) mettre('projet', `G-${k}-projet-${b}`, carnet, { bloc: b, actif: false, etoile: true });

    /** @type {Map<string, any>} */
    const prog = new Map((c.programme || []).map(s => [s.id, s]));
    /** @param {any} tt @param {Discipline} d @param {string} salle */
    const passage = (tt, d, salle) => {
      const sg = String(tt.salle || salle || '');
      /** @type {Record<string, unknown>} */
      const v = { resultat: tt.res === 'ok' ? 'ok' : tt.res === 'sec' ? 'sec' : 'echec', discipline: d, salle: idSalle(sg) };
      const b = tt.voieId ? idBloc.get(`${sg}/${tt.voieId}`) : undefined;
      if (b) v.bloc = b;
      else v.cote = String(tt.cotSalle || '').trim() && idSalle(sg) ? String(tt.cotSalle).trim() : coteCommune(d, tt.cot);
      if (tt.aisance && ['facile', 'correct', 'arrache'].includes(tt.aisance)) v.ressenti = tt.aisance;
      if (tt.style === 'À vue') v.aVue = true;
      if (tt.cause && CAUSES[tt.cause]) v.cause = CAUSES[tt.cause];
      return v;
    };

    // --- Séances faites et leurs passages ---
    for (const [sid, sa] of Object.entries(doc.seances || {})) {
      if (!sa || typeof sa !== 'object' || sa.statut === 'sautee') continue;
      const ts = Array.isArray(sa.tentatives) ? sa.tentatives : [];
      const p = prog.get(sid) || sa.prevue || {};
      const date = deIso(sa.dateReelle || p.date || '');
      const fini = Number(sa.fin) > 0;
      if (!fini && !ts.length) continue;
      let debut = Number(sa.debut) || (date ? date + 18 * 3_600_000 : 0) || Number(ts[0]?.t) || 0;
      if (!debut) { resume.sansDate++; continue; }
      const finS = Number(sa.fin) || Math.max(debut + (Number(sa.duree) || 60) * 60_000, ...ts.map((/** @type {any} */ x) => Number(x.t) + 300_000));
      let act = activiteDe(String(p.activite || ''));
      if (!act && ts.length) act = DISC[ts[0].disc] || 'bloc';
      if (!act) act = 'maison';
      const salle = String(sa.salle || ts.find((/** @type {any} */ x) => x.salle)?.salle || '');
      /** @type {Record<string, unknown>} */
      const v = { activite: act, salle: act === 'bloc' || act === 'voie' ? idSalle(salle) : '', debut, fin: finS, pauses: Number(sa.pauseTotale) > 0 ? [{ debut: finS - Number(sa.pauseTotale), fin: finS }] : [],
        bilanFait: true, prevue: '', etapesFaites: [], etapesPlusTard: [], importe: 'grimpe' };
      if (Number(sa.effort) > 0) v.effort = Number(sa.effort);
      if (sa.notes) v.appris = String(sa.notes);
      if (sa.motCoach?.texte) v.motCoach = { texte: String(sa.motCoach.texte), de: String(sa.motCoach.de || ''), t: deIso(sa.motCoach.date) || finS };
      const idS = mettre('seance', `G-${k}-seance-${sid}`, carnet, v);
      resume.seances++;
      ts.forEach((/** @type {any} */ tt, /** @type {number} */ i) => {
        const d = DISC[tt.disc] || (act === 'voie' ? 'voie' : 'bloc');
        mettre('passage', `G-${k}-passage-${sid}-${i}`, carnet, { seance: idS, heure: Number(tt.t) || debut + i * 60_000, ...passage(tt, d, salle) });
        resume.passages++;
      });
      const dl = sa.douleur || {};
      /** @param {string} quoi @param {string} zone @param {number} n @param {number} heure */
      const douleur = (quoi, zone, n, heure) => { if (!(n > 0)) return; mettre('douleur', `G-${k}-douleur-${sid}-${quoi}`, carnet, { seance: idS, zone: ZONES[zone] || 'autre', cote: '', intensite: Math.min(10, n), heure }); resume.douleurs++; };
      douleur('avant', String(dl.zoneAvant || ''), Number(dl.avant), debut);
      (Array.isArray(dl.pendant) ? dl.pendant : []).forEach((/** @type {any} */ x, /** @type {number} */ i) => douleur(`pendant-${i}`, String(x.zone || ''), Number(x.niveau), Math.round((debut + finS) / 2)));
      douleur('apres', String(dl.zone || ''), Number(dl.apres), finS);
    }

    // --- Passages anciens (sans séance dans Grimpe) : une séance passée par jour ---
    /** @type {Map<string, any[]>} */
    const parJour = new Map();
    for (const pa of doc.passagesAnciens || []) {
      const iso = pa?.date || (Number(pa?.t) > 0 ? new Date(Number(pa.t)).toISOString().slice(0, 10) : '');
      if (!pa || pa.dateInconnue || !iso) { resume.sansDate++; continue; }
      const l = parJour.get(iso) ?? []; l.push(pa); parJour.set(iso, l);
    }
    for (const [iso, l] of parJour) {
      const d0 = deIso(iso) + 18 * 3_600_000;
      const parDisc = new Map();
      for (const pa of l) { const d = DISC[pa.disc] || 'bloc'; parDisc.set(d, [...(parDisc.get(d) ?? []), pa]); }
      for (const [d, ps] of parDisc) {
        const salle = String(ps.find((/** @type {any} */ x) => x.salle)?.salle || '');
        const idS = mettre('seance', `G-${k}-anciens-${iso}-${d}`, carnet, { activite: d, salle: idSalle(salle), debut: d0, fin: d0 + 3_600_000, pauses: [], bilanFait: true, prevue: '', ajoutee: true, etapesFaites: [], etapesPlusTard: [], importe: 'grimpe' });
        resume.seances++;
        for (const pa of ps) { mettre('passage', `G-${k}-ancien-${pa.id}`, carnet, { seance: idS, heure: Number(pa.t) || d0, ...passage(pa, d, salle) }); resume.passages++; }
      }
    }

    // --- Mesures (semaine → date) ---
    const d0m = lundiDe(deIso(doc.debutMesures || doc.reglages?.dateDebut || '') || t);
    for (const [w, m] of Object.entries(doc.mesures || {})) {
      if (!m || typeof m !== 'object') continue;
      /** @type {Record<string, number>} */
      const valeurs = {};
      for (const cle of ['planche', 'course', 'tractions', 'genou', 'squat']) if (m[cle] !== '' && m[cle] != null && Number.isFinite(Number(m[cle]))) valeurs[cle] = Number(m[cle]);
      if (!Object.keys(valeurs).length && !m.notes) continue;
      mettre('mesure', `G-${k}-mesure-${w}`, carnet, { date: plusJours(d0m, (Math.max(1, Number(w)) - 1) * 7), valeurs, note: String(m.notes || '') });
      resume.mesures++;
    }

    // --- Exercices : suivi, favoris, fiches personnelles ---
    const favoris = new Set(Array.isArray(doc.favoris) ? doc.favoris : []);
    const suivis = doc.exosSuivi || {};
    for (const nom of new Set([...Object.keys(suivis), ...favoris])) {
      const s = suivis[nom] || {};
      mettre('exercice', `G-${k}-exercice-${nom}`, carnet, { fiche: nom, etat: ['decouvrir', 'essaye', 'reussi', 'maitrise'].includes(s.etat) ? s.etat : '', faits: (s.dates || []).map(deIso).filter(Boolean), favori: favoris.has(nom) });
    }
    for (const x of doc.exos || []) {
      if (!x || !x.nom) continue;
      mettre('fiche', `G-${k}-fiche-${x.id || x.nom}`, carnet, { nom: String(x.nom), categorie: String(x.categorie || ''), niveau: String(x.niveau || ''), discipline: String(x.discipline || 'Voie et bloc'), duree: 0,
        but: String(x.but || ''), comment: String(x.comment || ''), dose: '', reussite: '', securite: String(x.securite || ''), original: String(x.base || '') });
    }

    // --- Grand objectif et jalons ---
    const dateDebut = deIso(doc.reglages?.dateDebut || doc.programmeBase?.dateDebut || doc.profil?.debut || '') || 0;
    const g = doc.grandObjectif;
    if (g && (g.bloc || g.voie)) {
      /** @param {any} b @param {any} v */
      const criteres = (b, v) => {
        /** @type {Array<Record<string, unknown>>} */
        const l = [];
        if (b?.cot) { l.push({ discipline: 'bloc', cote: coteCommune('bloc', b.cot), blocs: Number(b.nb) || 5, ...(Number(b.taux) ? { reussite: Number(b.taux) } : {}) });
          if (Number(b.devers)) l.push({ discipline: 'bloc', cote: coteCommune('bloc', b.cot), blocs: Number(b.devers), inclinaison: 'devers' }); }
        else if (typeof b === 'string' && b) l.push({ discipline: 'bloc', cote: coteCommune('bloc', b), blocs: 5 });
        const cv = v?.cot || (typeof v === 'string' ? v : '');
        if (cv) l.push({ discipline: 'voie', cote: coteCommune('voie', cv), blocs: 3 });
        return l.filter(x => x.cote);
      };
      const idO = mettre('objectif', `G-${k}-objectif`, carnet, { titre: String(g.texte || 'Grand objectif'), echeance: deIso(g.date) || plusJours(t, 365), criteres: criteres(g.bloc, g.voie), actif: true });
      Object.entries(g.jalons || {}).sort((a, b) => Number(a[0]) - Number(b[0])).forEach(([n, j], i) => {
        const cr = criteres(j?.bloc, j?.voie);
        if (!cr.length) return;
        mettre('jalon', `G-${k}-jalon-${n}`, carnet, { objectif: idO, ordre: i, titre: `Bloc ${n}`, date: dateDebut ? plusJours(lundiDe(dateDebut), Number(n) * 56 - 1) : 0, criteres: cr, atteint: 0 });
      });
    }

    // --- Programme : blocs construits → cycles ; séances prévues à venir → séances prévues ---
    const lundi0 = dateDebut ? lundiDe(dateDebut) : 0;
    const dateDe = (/** @type {any} */ s) => deIso(s.date) || (lundi0 && s.semaine ? plusJours(lundi0, (Number(s.semaine) - 1) * 7 + Math.max(0, JOURS.indexOf(s.jour))) : 0);
    const blocs = (doc.blocs || []).filter((/** @type {any} */ b) => b && Number(b.debut) > 0 && Number(b.nb) > 0);
    /** @type {any[]} */
    let aVenir = c.programme ? c.programme.filter(s => !doc.seances?.[s.id]?.fin && !doc.seances?.[s.id]?.statut) :
      [...(doc.programmeBase?.seances || []), ...blocs.flatMap((/** @type {any} */ b) => b.seances || [])];
    aVenir = aVenir.map(s => ({ ...s, quand: dateDe(s) })).filter(s => s.quand >= auj && activiteDe(String(s.activite || '')) && !s.bonus);
    if (!lundi0 && !aVenir.length) continue;
    const idP = (blocs.length || aVenir.length) ? mettre('programme', `G-${k}-programme`, carnet, { nom: 'Programme de Grimpe', debut: lundi0 || lundiDe(t), actif: !(o.programmeActif?.(carnet)) }) : '';
    if (!idP) continue;
    /** @type {Array<{id: string, debut: number, fin: number, phases: string[]}>} */
    const cycles = [];
    for (const b of blocs) {
      if (!lundi0) break;
      const debut = plusJours(lundi0, (Number(b.debut) - 1) * 7);
      const sem = (b.plan?.semaines || []).map((/** @type {any} */ x) => PHASES.has(x?.type) ? x.type : 'construction');
      const phases = Array.from({ length: Number(b.nb) }, (_, i) => sem[i] ?? 'construction');
      /** @type {Record<string, string>} */
      const jours = {};
      JOURS.forEach((j, i) => { jours[String(i)] = ROLES[String(b.plan?.jours?.[j] || '')] ?? ''; });
      const feux = [];
      for (const f of b.feux || []) {
        const crs = f.criteres || [];
        for (const x of crs) {
          if (x.type !== 'differents' || !DISC[x.disc]) continue;
          const taux = crs.find((/** @type {any} */ y) => y.type === 'taux' && y.disc === x.disc && y.cot === x.cot);
          const cote = coteCommune(DISC[x.disc], x.cot);
          if (cote) feux.push({ discipline: DISC[x.disc], cote, blocs: Number(x.min) || 1, ...(x.profil ? { inclinaison: x.profil === 'devers' ? 'devers' : inclinaisonDe(x.profil) } : {}), ...(taux ? { reussite: Number(taux.min) } : {}) });
        }
      }
      const id = mettre('cycle', `G-${k}-cycle-${b.id}`, carnet, { programme: idP, titre: String(b.titre || b.nom || 'Bloc'), debut, semaines: Number(b.nb), jours, phases, filRouge: '', feux });
      cycles.push({ id, debut, fin: plusJours(debut, Number(b.nb) * 7), phases });
      resume.cycles++;
    }
    for (const s of aVenir) {
      const cy = cycles.find(x => s.quand >= x.debut && s.quand < x.fin);
      const w = cy ? Math.floor((s.quand - cy.debut) / (7 * JOUR)) : 0;
      const act = activiteDe(String(s.activite));
      const lu = lireContenu(String(s.contenu || ''), String(s.phase || '').split('·').pop()?.trim() || act);
      mettre('prevue', `G-${k}-prevue-${s.id || `${s.semaine}-${s.jour}-${s.activite}`}`, carnet, { programme: idP, cycle: cy?.id ?? '', phase: cy ? cy.phases[w] ?? 'construction' : 'base', jour: s.quand, activite: act, salle: '',
        titre: lu.titre, consigne: lu.consigne, etapes: lu.etapes, planB: lu.planB });
      resume.prevues++;
    }
  }
  return { elements: [...els.values()], resume };
}
