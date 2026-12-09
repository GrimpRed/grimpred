// Réglages v0.1 (0.1.1 : apparence, ouverture, effacer ; le profil complet arrive en 0.1.2).

import { h, afficher, panneau } from './dom.js';
import { T } from '../textes.js';
import * as theme from '../adaptateurs/theme.js';
import * as coffre from '../stockage/coffre.js';
import { lire } from '../noyau/modele.js';
import { VERSION } from '../version.js';
import { changer, proprietaire } from '../session.js';
import { estCoach, ecranGrimpeurs, ecranMonCoach, recevoir } from './coach.js';
import { COMMUNE } from '../noyau/echelles.js';
import { etat as etatSauv, sauvegarder, fixerRappel, panneauCsv, ouvrirSauvegarde, ecranResume, integrer, chargerEtat } from './sauvegarde.js';
import { revoirCle, creerCle } from './secours.js';
import { changerCode, activerFaceId } from './code.js';
import { ecranSalles, ficheSalle, disciplinesDe } from './salles.js';
import { message } from './dom.js';

/**
 * @param {HTMLElement} racine
 * @param {{retour: () => void, effacer: () => Promise<void>}} o
 */
export async function afficherReglages(racine, o) {
  const t = await theme.lire();
  const m = await coffre.meta();
  const profil = coffre.liste('profil').find(p => p.carnet === proprietaire());
  const prenom = profil ? lire(profil, 'prenom', '') : '';

  const disc = profil ? String(lire(profil, 'discipline', 'bloc')) : 'bloc';
  const salles = coffre.liste('salle');
  const salleDefaut = profil ? String(lire(profil, 'salle', '')) : '';
  const nomSalle = salles.find(x => x.id === salleDefaut) ? String(lire(/** @type {any} */ (salles.find(x => x.id === salleDefaut)), 'nom', '')) : '';
  /** @type {Record<string, string>} */
  const dep = profil ? lire(profil, 'niveauDepart', {}) : {};
  const niveaux = [dep.bloc && `Bloc ${dep.bloc}`, dep.voie && `Voie ${dep.voie}`].filter(Boolean).join(' · ');
  const ici = () => afficherReglages(racine, o);
  await chargerEtat();
  const secours = await coffre.metaSecours();
  const R = T.reglages;
  const jourCourt = (/** @type {number} */ t) => new Date(t).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'short' });
  const ouvrirUne = () => ouvrirSauvegarde(racine, {
    titre: T.restaurer.titreReglages, retour: ici,
    ouvert: async (c, entropie) => {
      afficher(racine, h('section.ecran', h('div.verrou', h('p.aide', { role: 'status' }, T.restaurer.attente))));
      await integrer(c, entropie, { neuf: false });
      ecranResume(racine, c, { titre: T.restaurer.ouverte, texte: T.restaurer.ajoute, bouton: T.restaurer.terminer, suite: ici });
    }
  });
  /** @param {Record<string, unknown>} v */
  const sauver = async (v) => { if (profil) await changer(profil, v); ici(); };
  /** @param {string} lib @param {string} val @param {() => void} f @param {string} [aide] */
  const ligne = (lib, val, f, aide) => h('button.ligne', { on: { click: f } }, h('span.lib', lib, aide && h('span.petit', aide)), h('span.val', (val ? val + ' ' : '') + '›'));
  /** @param {string} titre @param {string} val @param {(v: string) => Record<string, unknown>} f */
  const texte = (titre, val, f) => panneau(titre, fermer => {
    const c = /** @type {HTMLInputElement} */ (h('input', { type: 'text', maxlength: 40, value: val }));
    return [h('label.champ', titre, c), h('button.btn.principal', { on: { click: async () => { fermer(); await sauver(f(c.value.trim())); } } }, T.enregistrer)];
  });
  /** @param {string} titre @param {Array<[string, string]>} opts @param {string} val @param {(v: string) => Record<string, unknown>} f */
  const choix = (titre, opts, val, f) => panneau(titre, fermer => opts.map(([v, lib]) =>
    h('button.boite', { 'aria-pressed': String(v === val), style: 'min-height:48px;font-size:15px', on: { click: async () => { fermer(); await sauver(f(v)); } } }, lib)));
  const niveauDepart = () => panneau(T.reglages.niveauDepart, fermer => {
    /** @param {'bloc'|'voie'} d */
    const sel = (d) => /** @type {HTMLSelectElement} */ (h('select.choix-liste', { 'aria-label': d === 'bloc' ? 'Bloc' : 'Voie' }, h('option', { value: '' }, T.reglages.jeNeSaisPas), ...COMMUNE[d].map(c => h('option', { value: c, selected: dep[d] === c }, c))));
    const sb = sel('bloc'), sv = sel('voie');
    return [h('p.aide', T.reglages.niveauDepartAide), h('label.champ', 'Bloc (Fontainebleau)', sb), h('label.champ', 'Voie (française)', sv),
      h('button.btn.principal', { on: { click: async () => { fermer(); await sauver({ niveauDepart: { bloc: sb.value, voie: sv.value } }); } } }, T.enregistrer)];
  });

  /** @param {import('../adaptateurs/theme.js').Theme} v @param {string} lib */
  const seg = (v, lib) => h('button', { 'aria-pressed': String(t === v), on: { click: async () => { await theme.choisir(v); afficherReglages(racine, o); } } }, lib);

  const confirmer = () => {
    const voile = h('div.voile', { role: 'dialog', 'aria-modal': 'true', 'aria-label': T.reglages.effacer },
      h('div.bas',
        h('p', { style: 'margin:0;font-weight:600' }, T.reglages.effacerConfirmer),
        h('button.btn.danger', { on: { click: async () => { voile.remove(); await o.effacer(); } } }, T.reglages.effacerOui),
        h('button.btn.moyen', { on: { click: () => voile.remove() } }, T.reglages.annuler)));
    document.body.appendChild(voile);
    /** @type {HTMLElement|null} */ (voile.querySelector('button.moyen'))?.focus();
  };

  afficher(racine, h('section.ecran',
    h('header.entete', h('button.icone', { 'aria-label': T.retour, on: { click: o.retour } }, '‹'), h('h1', T.reglages.titre)),
    h('div.contenu',
      h('div.groupe', h('span.titre', T.coach.suivi),
        h('div.lignes',
          h('button.ligne', { role: 'switch', 'aria-checked': String(estCoach()), on: { click: async () => { if (profil) await changer(profil, { coach: !estCoach() }); ici(); } } },
            h('span.lib', T.coach.jeSuisCoach, h('span.petit', T.coach.jeSuisCoachAide)), h('span.interrupteur', { 'aria-hidden': 'true', 'aria-checked': String(estCoach()) })),
          estCoach() && ligne(T.coach.mesGrimpeurs, '', () => ecranGrimpeurs(racine, ici)),
          ligne(T.coach.monCoach, '', () => ecranMonCoach(racine, ici)),
          ligne(T.coach.recevoir, '', () => recevoir(racine, ici)))),
      h('div.groupe', h('span.titre', R.mesSalles),
        h('div.lignes',
          ...salles.sort((a, b) => String(lire(a, 'nom', '')).localeCompare(String(lire(b, 'nom', '')), 'fr')).map(x =>
            ligne(String(lire(x, 'nom', '')), '', () => ficheSalle(racine, x.id, ici), disciplinesDe(x).map(d => d === 'bloc' ? 'Bloc' : 'Voie').join(' · '))),
          ligne(salles.length ? R.gererSalles : R.ajouterSalle, '', () => ecranSalles(racine, ici), R.gererSallesAide))),
      h('div.groupe', h('span.titre', T.reglages.profil),
        h('div.lignes',
          ligne(T.reglages.prenom, prenom || '—', () => texte(T.reglages.prenom, prenom, v => ({ prenom: v }))),
          ligne(T.reglages.discipline, disc === 'voie' ? 'Voie' : 'Bloc', () => choix(T.reglages.discipline, [['bloc', 'Bloc'], ['voie', 'Voie']], disc, v => ({ discipline: v }))),
          ligne(T.reglages.salleDefaut, nomSalle || '—', () => choix(T.reglages.salleDefaut, [['', '—'], ...salles.map(x => /** @type {[string, string]} */ ([x.id, String(lire(x, 'nom', ''))]))], salleDefaut, v => ({ salle: v })), R.salleDefautAide),
          ligne(T.reglages.niveauDepart, niveaux || '—', () => niveauDepart(), T.reglages.niveauDepartAide))),
      h('div.groupe', h('span.titre', `${T.reglages.apparence} · ${T.reglages.autoAide}`),
        h('div.segments', { role: 'group', 'aria-label': T.reglages.apparence }, seg('auto', T.reglages.auto), seg('clair', T.reglages.clair), seg('sombre', T.reglages.sombre))),
      h('div.groupe', h('span.titre', T.reglages.securite),
        h('div.lignes',
          h('div.ligne', h('span.lib', T.reglages.ouvrirAvec), h('span.val', m ? T.reglages.modes[m.mode] : '—')),
          m?.mode !== 'sans' && ligne(R.changerCode, '', () => changerCode(racine, ici)),
          m?.mode === 'code' && ligne(R.activerFaceId, '', () => activerFaceId(racine, ici), R.activerFaceIdAide),
          m?.mode === 'faceid' && ligne(R.retirerFaceId, '', async () => { await coffre.retirerFaceId(); message(T.code.faceIdRetire); ici(); }),
          m?.mode !== 'sans' && h('div.ligne', h('span.lib', T.reglages.reverrouiller, h('span.petit', T.reglages.reverrouillerAide)), h('span.val', T.reglages.minutes(5))))),
      h('div.groupe', h('span.titre', R.sauvegarde),
        h('div.lignes',
          ligne(R.sauverMaintenant, '', () => sauvegarder(racine, ici), etatSauv.derniere ? R.derniere(jourCourt(etatSauv.derniere)) : R.jamais),
          ligne(R.rappel, R.frequences[String(etatSauv.rappel)] ?? R.frequences['7'], () => panneau(R.rappel, fermer => Object.entries(R.frequences).sort((a, b) => (Number(a[0]) || 999) - (Number(b[0]) || 999)).map(([v, lib]) =>
            h('button.boite', { 'aria-pressed': String(Number(v) === etatSauv.rappel), style: 'min-height:48px;font-size:15px', on: { click: async () => { fermer(); await fixerRappel(Number(v)); ici(); } } }, lib))), R.rappelAide),
          ligne(R.cle, secours ? R.revoir : R.creer, () => secours ? revoirCle(racine, ici) : creerCle(racine, { retour: ici, fini: ici }),
            secours ? (secours.verifiee ? R.cleVerifiee(new Date(secours.verifiee).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })) : '') : R.cleACreer),
          ligne(R.ouvrirSauvegarde, '', ouvrirUne, R.ouvrirSauvegardeAide))),
      h('div.groupe', h('span.titre', R.enClair),
        h('div.lignes', ligne(R.exporter, '', panneauCsv, R.exporterAide))),
      h('div.groupe', h('span.titre', T.reglages.donnees),
        h('div.carte', h('p.aide', T.reglages.donneesAide), h('button.btn.danger', { on: { click: confirmer } }, T.reglages.effacer))),
      h('p.petit', { style: 'text-align:center' }, T.reglages.version(VERSION)))));
}
