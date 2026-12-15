// Réglages v0.1 (0.1.1 : apparence, ouverture, effacer ; le profil complet arrive en 0.1.2).

import { h, afficher, panneau } from './dom.js';
import { T } from '../textes.js';
import * as theme from '../adaptateurs/theme.js';
import * as coffre from '../stockage/coffre.js';
import { lire } from '../noyau/modele.js';
import { lignesJours } from './profil.js';
import { VERSION } from '../version.js';
import { changer, proprietaire } from '../session.js';
import { COMMUNE } from '../noyau/echelles.js';
import { etat as etatSauv, sauvegarder, fixerRappel, panneauCsv, chargerEtat } from './sauvegarde.js';
import { revoirCle, creerCle } from './secours.js';
import { changerCode, activerFaceId } from './code.js';
import { message } from './dom.js';
import { ecranAllumeVoulu, fixerEcranAllume } from '../adaptateurs/eveil.js';
import { sonVoulu, fixerSon } from '../adaptateurs/son.js';
import { reposParDefaut } from './seance.js';
import { derniereErreur, panneauErreur } from './aide.js';
import { roue } from './roue.js';
import { section } from './tuiles.js';
import { sectionsInfos } from './infos.js';

/** @typedef {'infos'|'sauvegarde'|'donnees'|'reglages'} Partie */

/**
 * Les pages de réglages (0.6.2) : Mes infos (Mon profil), Sauvegarde, Mes données et Réglages (Outils).
 * @param {HTMLElement} racine
 * @param {{retour: () => void, effacer: () => Promise<void>}} o
 * @param {Partie} [partie]
 */
export async function afficherReglages(racine, o, partie = 'reglages') {
  const t = await theme.lire();
  const m = await coffre.meta();
  const profil = coffre.liste('profil').find(p => p.carnet === proprietaire());

  const disc = profil ? String(lire(profil, 'discipline', 'bloc')) : 'bloc';
  /** @type {Record<string, string>} */
  const dep = profil ? lire(profil, 'niveauDepart', {}) : {};
  const niveaux = [dep.bloc && `Bloc ${dep.bloc}`, dep.voie && `Voie ${dep.voie}`].filter(Boolean).join(' · ');
  const ici = () => afficherReglages(racine, o, partie);
  await chargerEtat();
  const secours = await coffre.metaSecours();
  const R = T.reglages;
  const jourCourt = (/** @type {number} */ t) => new Date(t).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'short' });
  /** @param {Record<string, unknown>} v */
  const sauver = async (v) => { if (profil) await changer(profil, v); ici(); };
  /** @param {string} lib @param {string} val @param {() => void} f @param {string} [aide] */
  const ligne = (lib, val, f, aide) => h('button.ligne', { on: { click: f } }, h('span.lib', lib, aide && h('span.petit', aide)), h('span.val', (val ? val + ' ' : '') + '›'));
  /** @param {string} titre @param {Array<[string, string]>} opts @param {string} val @param {(v: string) => Record<string, unknown>} f */
  const choix = (titre, opts, val, f) => panneau(titre, fermer => opts.map(([v, lib]) =>
    h('button.boite', { 'aria-pressed': String(v === val), style: 'min-height:48px;font-size:15px', on: { click: async () => { fermer(); await sauver(f(v)); } } }, lib)));
  const niveauDepart = () => {
    const col = (/** @type {'bloc'|'voie'} */ d) => ({ valeurs: [{ v: '', t: T.reglages.jeNeSaisPas }, ...COMMUNE[d].map(c => ({ v: c, t: `${d === 'bloc' ? 'Bloc' : 'Voie'} ${c}` }))], choix: dep[d] ?? '' });
    roue(T.reglages.niveauDepart, [col('bloc'), col('voie')], ([b, vo]) => sauver({ niveauDepart: { bloc: String(b), voie: String(vo) } }));
  };


  /** @param {import('../adaptateurs/theme.js').Theme} v @param {string} lib */
  const seg = (v, lib) => h('button', { 'aria-pressed': String(t === v), on: { click: async () => { await theme.choisir(v); ici(); } } }, lib);

  const confirmer = () => {
    const voile = h('div.voile', { role: 'dialog', 'aria-modal': 'true', 'aria-label': T.reglages.effacer },
      h('div.bas',
        h('p', { style: 'margin:0;font-weight:600' }, T.reglages.effacerConfirmer),
        h('button.btn.danger', { on: { click: async () => { voile.remove(); await o.effacer(); } } }, T.reglages.effacerOui),
        h('button.btn.moyen', { on: { click: () => voile.remove() } }, T.reglages.annuler)));
    document.body.appendChild(voile);
    /** @type {HTMLElement|null} */ (voile.querySelector('button.moyen'))?.focus();
  };

  const titres = { infos: T.infos.titre, sauvegarde: R.sauvegarde, donnees: R.enClair, reglages: R.titre };
  const disciplines = /** @type {Array<[string, string]>} */ ([['bloc', 'Bloc'], ['voie', 'Voie'], ['deux', T.profil.lesDeux]]);
  const groupes = {
    // Infos (0.7.1, G1, Q175) : sections repliables Moi · Escalade · Mes jours · En cas d'urgence · Coach
    infos: () => {
      const v = (/** @type {string} */ k, /** @type {any} */ d = '') => profil ? lire(profil, k, d) : d;
      // Le niveau donné par le coach : modifiable par toi seulement si tu n'as pas de coach
      const aUnCoach = coffre.liste('lien').some(l => l.carnet === proprietaire() && String(lire(l, 'role', '')) === 'coach' && !lire(l, 'fin', false));
      const coachOn = !!v('coach', false);
      const [moi, escalade, urgence] = sectionsInfos({ cle: 'infos', v, sauver, niveauModifiable: !aUnCoach, escaladePlus: () => [
        ligne(T.reglages.discipline, (disciplines.find(d => d[0] === disc) ?? disciplines[0])[1], () => choix(T.reglages.discipline, disciplines, disc, x => ({ discipline: x }))),
        ligne(T.reglages.niveauDepart, niveaux || '—', () => niveauDepart(), T.reglages.niveauDepartAide)] });
      return [moi,
        escalade,
        section('infos:jours', T.profil.mesJours, '', () => lignesJours(ici)),
        urgence,
        section('infos:coach', T.infos.coach, coachOn ? T.coach.jeSuisCoach : '', () => [
          h('button.ligne', { role: 'switch', 'aria-checked': String(coachOn), on: { click: async () => { if (profil) await changer(profil, { coach: !coachOn }); ici(); } } },
            h('span.lib', T.coach.jeSuisCoach, h('span.petit', T.coach.jeSuisCoachAide)), h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(coachOn) }))])];
    },
    reglages: () => [
      h('div.groupe', h('span.titre', `${T.reglages.apparence} · ${T.reglages.autoAide}`),
        h('div.segments', { role: 'group', 'aria-label': T.reglages.apparence }, seg('auto', T.reglages.auto), seg('clair', T.reglages.clair), seg('sombre', T.reglages.sombre))),
      // Q148 : pendant une séance (réglages de ce téléphone)
      h('div.groupe', h('span.titre', T.reglages.seance),
        h('div.lignes',
          interr(T.reglages.ecranAllume, ecranAllumeVoulu(), v => fixerEcranAllume(v), T.reglages.ecranAllumeAide),
          ligne(T.reglages.reposBloc, T.reglages.minutes(reposParDefaut('bloc')), () => dureeRepos('bloc'), T.reglages.reposAide),
          ligne(T.reglages.reposVoie, T.reglages.minutes(reposParDefaut('voie')), () => dureeRepos('voie')),
          interr(T.reglages.sonRepos, sonVoulu(), v => fixerSon(v)))),
      h('div.groupe', h('span.titre', T.reglages.securite),
        h('div.lignes',
          h('div.ligne', h('span.lib', T.reglages.ouvrirAvec), h('span.val', m ? T.reglages.modes[m.mode] : '—')),
          m?.mode !== 'sans' && ligne(R.changerCode, '', () => changerCode(racine, ici)),
          m?.mode === 'code' && ligne(R.activerFaceId, '', () => activerFaceId(racine, ici), R.activerFaceIdAide),
          m?.mode === 'faceid' && ligne(R.retirerFaceId, '', async () => { await coffre.retirerFaceId(); message(T.code.faceIdRetire); ici(); }),
          m?.mode !== 'sans' && ligne(T.reglages.reverrouiller, T.reglages.minutes(Number(localStorage.getItem('grimpred-reverrouillage')) || 5), () => roue(T.reglages.reverrouiller, [{ valeurs: [1, 5, 15, 30].map(n => ({ v: n, t: T.reglages.minutes(n) })), choix: Number(localStorage.getItem('grimpred-reverrouillage')) || 5 }], ([n]) => { localStorage.setItem('grimpred-reverrouillage', String(n)); ici(); }), T.reglages.reverrouillerAide))),
      // Q163 : la dernière erreur de l'app, à envoyer pendant les tests
      h('div.lignes', ligne(T.aide.derniereErreur, derniereErreur() ? new Date(/** @type {any} */ (derniereErreur()).t).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' }) : '—', () => panneauErreur(ici), T.aide.derniereErreurAide)),
      h('p.petit', { style: 'text-align:center' }, T.reglages.version(VERSION))],
    sauvegarde: () => [
      h('section.carte.etat-sauvegarde', h('b', etatSauv.derniere ? R.derniere(jourCourt(etatSauv.derniere)) : R.jamais)),
      h('button.btn.principal', { on: { click: () => sauvegarder(racine, ici) } }, R.sauverMaintenant),
      h('div.lignes',
        ligne(R.rappel, R.frequences[String(etatSauv.rappel)] ?? R.frequences['7'], () => panneau(R.rappel, fermer => Object.entries(R.frequences).sort((a, b) => (Number(a[0]) || 999) - (Number(b[0]) || 999)).map(([v, lib]) =>
          h('button.boite', { 'aria-pressed': String(Number(v) === etatSauv.rappel), style: 'min-height:48px;font-size:15px', on: { click: async () => { fermer(); await fixerRappel(Number(v)); ici(); } } }, lib))), R.rappelAide),
        ligne(R.cle, secours ? R.revoir : R.creer, () => secours ? revoirCle(racine, ici) : creerCle(racine, { retour: ici, fini: ici }),
          secours ? (secours.verifiee ? R.cleVerifiee(new Date(secours.verifiee).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })) : '') : R.cleACreer))],
    donnees: () => [
      h('div.lignes', ligne(R.exporter, '', panneauCsv, R.exporterAide)),
      h('div.carte', h('p.aide', T.reglages.donneesAide), h('button.btn.danger', { on: { click: confirmer } }, T.reglages.effacer))]
  };

  /** Interrupteur sur une ligne. @param {string} lib @param {boolean} on @param {(v: boolean) => void} fixer @param {string} [aide] */
  const interr = (lib, on, fixer, aide) => h('button.ligne', { role: 'switch', 'aria-checked': String(on), on: { click: () => { fixer(!on); ici(); } } },
    h('span.lib', lib, aide ? h('span.petit', aide) : null), h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(on) }));
  const dureeRepos = (/** @type {string} */ act) => roue(act === 'voie' ? T.reglages.reposVoie : T.reglages.reposBloc, [{ valeurs: [1, 2, 3, 4, 5, 6, 8, 10].map(n => ({ v: n, t: T.reglages.minutes(n) })), choix: reposParDefaut(act) }],
    ([n]) => { localStorage.setItem('grimpred-repos-' + act, String(n)); ici(); });
  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: o.retour } }, '‹'), h('h1', titres[partie])),
    h('div.contenu', ...groupes[partie]())));
}
