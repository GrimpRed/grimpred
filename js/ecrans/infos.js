// Infos d'une personne (0.7.1, R3, Q175) : sections repliables (G1) et roues (G2).
// Servent pour soi (Mon profil › Infos) et pour un grimpeur (sa page › Infos, tenue par le coach).

import { h, panneau } from './dom.js';
import { T } from '../textes.js';
import { roue, MOIS, annees, nombres } from './roue.js';
import { section } from './tuiles.js';
import { anneesDepuis, lireMois, indiceEnvergure, NIVEAUX_COACH } from '../noyau/personne.js';

const I = T.infos;

/** @param {string} lib @param {string} val @param {() => void} f @param {string} [aide] */
export const ligne = (lib, val, f, aide) => h('button.ligne', { on: { click: f } }, h('span.lib', lib, aide ? h('span.petit', aide) : null), h('span.val', (val ? val + ' ' : '') + '›'));
/** @param {string} lib @param {string} val @param {string} [aide] */
export const ligneLue = (lib, val, aide) => h('div.ligne', h('span.lib', lib, aide ? h('span.petit', aide) : null), h('span.val', val));

/**
 * @param {string} titre @param {string} val @param {(v: string) => Promise<void>|void} f @param {{type?: string, max?: number}} [o]
 */
export function saisir(titre, val, f, o = {}) {
  panneau(titre, fermer => {
    const c = /** @type {HTMLInputElement} */ (h('input', { type: o.type ?? 'text', maxlength: o.max ?? 40, value: val }));
    return [h('label.champ', titre, c), h('button.btn.principal', { on: { click: async () => { fermer(); await f(c.value.trim()); } } }, T.enregistrer)];
  });
}
/** Jusqu'à 3 choix : boîtes. @param {string} titre @param {Array<[string, string]>} opts @param {string} val @param {(v: string) => Promise<void>|void} f */
export function choisir(titre, opts, val, f) {
  panneau(titre, fermer => opts.map(([v, lib]) => h('button.boite', { 'aria-pressed': String(v === val), style: 'min-height:48px;font-size:15px', on: { click: async () => { fermer(); await f(v); } } }, lib)));
}

/** Âge et années d'escalade d'une personne, pour les résumés. @param {(k: string, d?: any) => any} v */
export function resumePersonne(v) {
  const age = anneesDepuis(String(v('naissance', '')));
  const ans = anneesDepuis(String(v('debutEscalade', '')));
  const nc = String(v('niveauCoach', ''));
  return { age, ans, niveau: I.niveaux[/** @type {'debutant'} */ (nc)] ?? '' };
}

/**
 * Sections Moi · Escalade · En cas d'urgence d'une personne.
 * @param {{cle: string, v: (k: string, d?: any) => any, sauver: (x: Record<string, unknown>) => Promise<void>, prenom?: boolean, niveauModifiable: boolean, pourCoach?: boolean, escaladePlus?: () => Array<Node|false>}} o
 */
export function sectionsInfos(o) {
  const { v, sauver } = o;
  const prenom = String(v('prenom', '')), nom = String(v('nom', '')), naiss = String(v('naissance', '')), debut = String(v('debutEscalade', ''));
  const taille = Number(v('taille', 0)), env = Number(v('envergure', 0));
  const { age, ans } = resumePersonne(v);
  const moisAn = (/** @type {string} */ am) => { const x = lireMois(am); return x ? `${MOIS[x.m - 1].t} ${x.a}` : ''; };
  const an = new Date().getFullYear();
  /** @param {string} titre @param {string} cle @param {string} am @param {number} recul @param {number} defaut */
  const mois = (titre, cle, am, recul, defaut) => { const x = lireMois(am);
    roue(titre, [{ valeurs: MOIS, choix: x?.m ?? new Date().getMonth() + 1 }, { valeurs: annees(an, an - recul), choix: x?.a ?? defaut }],
      ([m, a]) => void sauver({ [cle]: `${a}-${String(m).padStart(2, '0')}` }), { effacer: () => void sauver({ [cle]: '' }) }); };
  const cm = (/** @type {number} */ n) => n ? I.cm(n) : '—';
  const nc = String(v('niveauCoach', ''));
  /** @type {{nom?: string, tel?: string}} */
  const urg = v('urgence', {}) || {};
  const main = String(v('mainForte', '')), prat = String(v('pratique', ''));
  return [
    section(`${o.cle}:moi`, I.moi, [prenom, age !== null ? I.ans(age) : ''].filter(Boolean).join(' · '), () => [
      o.prenom !== false && ligne(T.reglages.prenom, prenom || '—', () => saisir(T.reglages.prenom, prenom, x => sauver({ prenom: x || prenom }))),
      ligne(I.nom, nom || '—', () => saisir(I.nom, nom, x => sauver({ nom: x })), I.nomAide),
      ligne(I.naissance, [moisAn(naiss), age !== null ? I.ans(age) : ''].filter(Boolean).join(' · ') || '—', () => mois(I.naissance, 'naissance', naiss, 90, an - 25), I.naissanceAide),
      ligne(I.tailleEnvergure, taille || env ? `${cm(taille)} · ${cm(env)}` : '—', () => roue(I.tailleEnvergure,
        [{ valeurs: nombres(100, 220, 1, n => I.cm(n)), choix: taille || 170 }, { valeurs: nombres(100, 230, 1, n => I.cm(n)), choix: env || taille || 170 }],
        ([t1, e1]) => void sauver({ taille: Number(t1), envergure: Number(e1) }), { effacer: () => void sauver({ taille: 0, envergure: 0 }) }), I.envergureAide(indiceEnvergure(taille, env))),
      ligne(I.mainForte, I.mains[/** @type {'droite'} */ (main)] ?? '—', () => choisir(I.mainForte, [['droite', I.mains.droite], ['gauche', I.mains.gauche]], main, x => sauver({ mainForte: x })))]),
    section(`${o.cle}:escalade`, I.escalade, [ans !== null ? I.ansEscalade(ans) : '', I.niveaux[/** @type {'debutant'} */ (nc)] ?? ''].filter(Boolean).join(' · '), () => [
      ligne(I.debut, [moisAn(debut), ans !== null ? I.ansEscalade(ans) : ''].filter(Boolean).join(' · ') || '—', () => mois(I.debut, 'debutEscalade', debut, 70, an)),
      ...(o.escaladePlus ? o.escaladePlus() : []),
      o.niveauModifiable
        ? ligne(I.niveauCoach, I.niveaux[/** @type {'debutant'} */ (nc)] ?? '—', () => roue(I.niveauCoach, [{ valeurs: NIVEAUX_COACH.map(k => ({ v: k, t: I.niveaux[k] })), choix: nc || 'debutant' }],
          ([x]) => void sauver({ niveauCoach: x }), { effacer: () => void sauver({ niveauCoach: '' }) }), o.pourCoach ? I.niveauCoachTiens : I.niveauCoachSoi)
        : ligneLue(I.niveauCoach, I.niveaux[/** @type {'debutant'} */ (nc)] ?? '—', I.niveauCoachAide),
      ligne(I.pratique, I.pratiques[/** @type {'loisir'} */ (prat)] ?? '—', () => choisir(I.pratique, [['loisir', I.pratiques.loisir], ['competition', I.pratiques.competition]], prat, x => sauver({ pratique: x })))]),
    section(`${o.cle}:urgence`, I.urgence, [urg.nom, urg.tel].filter(Boolean).join(' · '), () => [
      ligne(I.urgenceNom, urg.nom || '—', () => saisir(I.urgenceNom, urg.nom ?? '', x => sauver({ urgence: { ...urg, nom: x } })), o.pourCoach ? '' : I.urgenceAide),
      ligne(I.urgenceTel, urg.tel || '—', () => saisir(I.urgenceTel, urg.tel ?? '', x => sauver({ urgence: { ...urg, tel: x } }), { type: 'tel', max: 20 }))])
  ];
}
