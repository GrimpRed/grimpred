// Export CSV (Q17) : un tableau par sorte de données, au format d'Excel en
// Belgique (point-virgule, virgule décimale, UTF-8 avec BOM), réunis dans un zip.
// Mes données seulement pour le journal ; salles et blocs en entier (commun).
// Pas chiffré : l'écran le dit (santé comprise).

import { definitions } from './mesures.js';
import { lire, estSupprime } from './modele.js';
import { equivalence, COULEURS, INCLINAISONS } from './echelles.js';
import { duree } from './calculs.js';
import { zipper } from './zip.js';
import { T } from '../textes.js';

/** @typedef {import('./modele.js').Element} Element */

/**
 * Une cellule : guillemets si besoin, et jamais de formule (une cellule qui
 * commence par = + - @ serait exécutée par Excel).
 * @param {unknown} v
 */
export function cellule(v) {
  if (v === undefined || v === null) return '';
  let s = typeof v === 'number' ? String(v).replace('.', ',') : typeof v === 'boolean' ? (v ? 'oui' : 'non') : String(v);
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** @param {string[]} entetes @param {unknown[][]} lignes */
export function tableau(entetes, lignes) {
  return { texte: '\uFEFF' + [entetes, ...lignes].map(l => l.map(cellule).join(';')).join('\r\n') + '\r\n', n: lignes.length };
}

const deux = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** @param {number} t */
const date = (t) => { if (!t) return ''; const d = new Date(t); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`; };
/** @param {number} t */
const heure = (t) => { if (!t) return ''; const d = new Date(t); return `${deux(d.getHours())}:${deux(d.getMinutes())}`; };
/** @param {Record<string, string>} dico @param {unknown} k */
const lib = (dico, k) => dico[String(k)] ?? String(k ?? '');

/**
 * Les tableaux CSV, par nom de fichier.
 * @param {Element[]} tous
 * @param {string} carnet
 * @returns {Record<string, {texte: string, n: number}>}
 */
export function tableaux(tous, carnet) {
  const vivants = tous.filter(e => !estSupprime(e));
  const par = new Map(vivants.map(e => [e.id, e]));
  /** @param {string} t */
  const miens = (t) => vivants.filter(e => e.type === t && e.carnet === carnet);
  /** @param {string} t */
  const communs = (t) => vivants.filter(e => e.type === t);
  const nomSalle = (/** @type {unknown} */ id) => { const s = par.get(String(id ?? '')); return s ? String(lire(s, 'nom', '')) : ''; };
  const nomSecteur = (/** @type {unknown} */ id) => { const s = par.get(String(id ?? '')); return s ? String(lire(s, 'nom', '')) : ''; };
  /** @param {Element} b */
  const eqBloc = (b) => {
    const s = par.get(String(lire(b, 'salle', '')));
    return s ? equivalence(lire(s, 'echelles', /** @type {Record<string, any>} */ ({}))[String(lire(b, 'discipline', 'bloc'))] ?? [], String(lire(b, 'niveau', ''))) ?? '' : '';
  };
  const ordre = (/** @type {Element[]} */ l, /** @type {string} */ k) => l.sort((a, b) => Number(lire(a, k, 0)) - Number(lire(b, k, 0)));
  const passages = ordre(miens('passage'), 'heure');
  const S = T.seance, B = T.bilan;

  const seances = ordre(miens('seance'), 'debut').map(s => {
    const ps = passages.filter(p => lire(p, 'seance') === s.id);
    const debut = Number(lire(s, 'debut', 0)), fin = Number(lire(s, 'fin', 0));
    return [s.id, date(debut), heure(debut), heure(fin), fin ? Math.round(duree(s) / 60_000) : '',
      lib(S.activites, lire(s, 'activite', '')), nomSalle(lire(s, 'salle', '')), lire(s, 'assurage', '') ? lib(S.assurages, lire(s, 'assurage', '')) : '',
      ps.length, ps.filter(p => lire(p, 'resultat') === 'ok').length,
      lire(s, 'effort', '') || '', lire(s, 'forme', '') ? lib(B.formes, lire(s, 'forme', '')) : '',
      lire(s, 'distance', '') ? Number(String(lire(s, 'distance', '')).replace(',', '.')) || String(lire(s, 'distance', '')) : '',
      lire(s, 'appris', ''), lire(s, 'prochaineFois', ''), Boolean(lire(s, 'bilanFait', false))];
  });

  const lignesPassages = passages.map(p => {
    const b = par.get(String(lire(p, 'bloc', '')));
    const t = Number(lire(p, 'heure', 0));
    const r = String(lire(p, 'resultat', ''));
    return [p.id, String(lire(p, 'seance', '')), date(t), heure(t), lib(S.activites, b ? lire(b, 'discipline', 'bloc') : lire(p, 'discipline', 'bloc')),
      nomSalle(b ? lire(b, 'salle', '') : lire(p, 'salle', '')), b ? b.id : '',
      b ? lib(Object.fromEntries(Object.entries(COULEURS).map(([k, c]) => [k, c.nom])), lire(b, 'couleur', '')) : '',
      b ? String(lire(b, 'niveau', '')) : String(lire(p, 'cote', '')), b ? eqBloc(b) : '',
      b ? lib(Object.fromEntries(Object.entries(INCLINAISONS).map(([k, c]) => [k, c.nom])), lire(b, 'inclinaison', '')) : '',
      r === 'ok' ? 'réussi' : r === 'sec' ? 'sec' : r === 'echec' ? 'échoué' : r,
      lire(p, 'ressenti', '') ? lib(S.ressentis, lire(p, 'ressenti', '')) : '', lire(p, 'cause', '') ? lib(B.causes, lire(p, 'cause', '')) : '',
      lire(p, 'assurage', '') ? lib(S.assurages, lire(p, 'assurage', '')) : ''];
  });

  const douleurs = ordre(miens('douleur'), 'heure').map(d => {
    const t = Number(lire(d, 'heure', 0));
    return [d.id, date(t), heure(t), lib(S.zones, lire(d, 'zone', '')), lib(S.cotes, lire(d, 'cote', '')), Number(lire(d, 'intensite', 0)),
      Boolean(lire(d, 'passee', false)), String(lire(d, 'seance', '')), String(lire(d, 'suiviDe', ''))];
  });

  // N1 : les mesures, une colonne par mesure (celles de base puis les siennes)
  const profil = vivants.find(e => e.type === 'profil' && e.carnet === carnet);
  const defs = definitions(profil).toutes;
  const mesures = ordre(miens('mesure'), 'date').map(m => {
    const v = /** @type {Record<string, number>} */ (lire(m, 'valeurs', {}));
    return [m.id, date(Number(lire(m, 'date', 0))), ...defs.map(d => v[d.cle] ?? ''), String(lire(m, 'note', ''))];
  });

  const salles = communs('salle').map(s => [s.id, String(lire(s, 'nom', '')),
    (/** @type {string[]} */ (lire(s, 'disciplines', ['bloc']))).map(d => lib(S.activites, d)).join(', '),
    communs('secteur').filter(x => lire(x, 'salle') === s.id).map(x => String(lire(x, 'nom', ''))).join(', ')]);

  const blocs = ordre(communs('bloc'), 'monte').map(b => [b.id, nomSalle(lire(b, 'salle', '')), lib(S.activites, lire(b, 'discipline', 'bloc')),
    lib(Object.fromEntries(Object.entries(COULEURS).map(([k, c]) => [k, c.nom])), lire(b, 'couleur', '')), String(lire(b, 'niveau', '')), eqBloc(b),
    lib(Object.fromEntries(Object.entries(INCLINAISONS).map(([k, c]) => [k, c.nom])), lire(b, 'inclinaison', '')),
    nomSecteur(lire(b, 'secteur', '')), String(lire(b, 'couloir', '')), String(lire(b, 'nom', '')), date(Number(lire(b, 'monte', 0))), Boolean(lire(b, 'archive', false))]);

  return {
    'séances.csv': tableau(['id', 'date', 'début', 'fin', 'durée (min)', 'activité', 'salle', 'assurage', 'passages', 'réussis', 'effort (1-10)', 'forme', 'distance (km)', 'ce que j\'ai appris', 'pour la prochaine fois', 'bilan fait'], seances),
    'passages.csv': tableau(['id', 'séance', 'date', 'heure', 'discipline', 'salle', 'bloc', 'couleur', 'cote', 'équivalence', 'inclinaison', 'résultat', 'ressenti', 'cause', 'assurage'], lignesPassages),
    'douleurs.csv': tableau(['id', 'date', 'heure', 'zone', 'côté', 'intensité (0-10)', 'passée', 'séance', 'suite de'], douleurs),
    'mesures.csv': tableau(['id', 'date', ...defs.map(d => d.nom + (d.unite ? ` (${d.unite})` : '')), 'note'], mesures),
    'salles.csv': tableau(['id', 'nom', 'disciplines', 'secteurs'], salles),
    'blocs.csv': tableau(['id', 'salle', 'discipline', 'couleur', 'cote', 'équivalence', 'inclinaison', 'secteur', 'couloir', 'nom', 'monté le', 'démonté'], blocs)
  };
}

/**
 * Le zip de l'export, et le nombre de lignes de chaque tableau.
 * @param {Element[]} tous
 * @param {string} carnet
 * @param {Date} [quand]
 */
export function exporterCsv(tous, carnet, quand = new Date()) {
  const t = tableaux(tous, carnet);
  const enc = new TextEncoder();
  const zip = zipper(Object.entries(t).map(([nom, x]) => ({ nom, octets: enc.encode(x.texte) })), quand);
  /** @type {Record<string, number>} */
  const lignes = Object.fromEntries(Object.entries(t).map(([nom, x]) => [nom, x.n]));
  return { zip, lignes, nom: `GrimpRed-export-${date(quand.getTime())}.zip` };
}
