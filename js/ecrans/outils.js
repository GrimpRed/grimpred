// Outils (D12 modifiée, Q41, Q108 à Q110) : grandes tuiles 2 × 2 —
// Bibliothèque d'exercices · Sauvegarde · Ouvrir un fichier · Mes données · Réglages.
// « Ouvrir un fichier » reconnaît tout seul ce qu'il reçoit (Q108).

import { h, afficher, message } from './dom.js';
import { T } from '../textes.js';
import * as fichiers from '../adaptateurs/fichiers.js';
import { FICHES } from '../donnees/bibliotheque.js';
import { grandeTuile, ICO } from './tuiles.js';
import { ecranBibliotheque, etatFiche } from './bibliotheque.js';
import { etat as etatSauv, changementsDepuis, rappelDu } from './sauvegarde.js';
import { lireEntete } from '../noyau/sauvegarde.js';
import { afficherReglages } from './reglages.js';
import { ecranAide } from './aide.js';
import { ouvrirSauvegarde, integrer, ecranResume } from './sauvegarde.js';
import { importerSalle } from './salles.js';
import { recevoir } from './coach.js';
import { FORMAT_SALLE } from '../noyau/partageSalle.js';
import { lireGrimpe } from '../noyau/importGrimpe.js';
import { ecranReprise } from './reprise.js';

const O = T.outils;

/**
 * « Ouvrir un fichier » : sauvegarde, salle partagée, fiche de lien, envoi, ou export de Grimpe (v0.7).
 * @param {HTMLElement} racine @param {() => void} retour
 */
export async function ouvrirUnFichier(racine, retour) {
  const f = await fichiers.choisirFichier();
  if (!f) return;
  if (lireEntete(f.texte).ok) {
    await ouvrirSauvegarde(racine, {
      titre: T.restaurer.titreReglages, retour,
      ouvert: async (c, entropie) => {
        afficher(racine, h('section.ecran', h('div.verrou', h('p.aide', { role: 'status' }, T.restaurer.attente))));
        await integrer(c, entropie, { neuf: false });
        ecranResume(racine, c, { titre: T.restaurer.ouverte, texte: T.restaurer.ajoute, bouton: T.restaurer.terminer, suite: retour });
      }
    }, f);
    return;
  }
  const grimpe = lireGrimpe(f.texte);
  if (grimpe) { ecranReprise(racine, retour, grimpe); return; }
  if (f.texte.includes(`"${FORMAT_SALLE}"`)) { if (await importerSalle(f.texte)) retour(); return; }
  try { await recevoir(racine, retour, f); } catch { message(T.coach.pasUnFichier); }
}

/**
 * Contenu de l'onglet Outils.
 * @param {HTMLElement} racine
 * @param {{revenir: () => void, effacer: () => Promise<void>}} nav
 * @returns {HTMLElement[]}
 */
export function ongletOutils(racine, nav) {
  const maitrisees = FICHES.filter(f => etatFiche(f.nom) === 'maitrise').length;
  const jours = etatSauv.derniere ? Math.floor((Date.now() - etatSauv.derniere) / 86_400_000) : -1;
  const due = rappelDu();
  const n = changementsDepuis();
  const o = { retour: nav.revenir, effacer: nav.effacer };
  return [
    h('header.entete', h('h1.grand', O.titre)),
    h('div.contenu',
      h('div.grille-tuiles',
        grandeTuile({ teinte: 'var(--rubrique)', ico: ICO.livres, titre: O.exercices, grand: O.nFiches(FICHES.length), sous: O.exercicesSous(maitrisees), onclick: () => ecranBibliotheque(racine, nav.revenir), nom: 'biblio' }),
        grandeTuile({ teinte: 'var(--orange)', alerte: due || jours < 0, ico: ICO.sauve, titre: O.sauvegarde, grand: jours < 0 ? O.jamaisFaite : T.sauvegarde.ilYa(jours), sous: (due || jours < 0) && n > 0 ? O.aFaire(n) : O.sauvegardeSous, onclick: () => afficherReglages(racine, o, 'sauvegarde'), nom: 'sauvegarde' }),
        grandeTuile({ teinte: 'var(--rubrique)', ico: ICO.recoit, titre: O.ouvrirCourt, grand: O.unFichier, sous: O.ouvrirSous, onclick: () => ouvrirUnFichier(racine, nav.revenir), nom: 'ouvrir' }),
        grandeTuile({ teinte: 'var(--rubrique)', ico: ICO.donnees, titre: O.donneesCourt, grand: O.exportCsv, sous: O.donneesSous, onclick: () => afficherReglages(racine, o, 'donnees'), nom: 'donnees' }),
        grandeTuile({ teinte: 'var(--rubrique)', ico: ICO.reglages, titre: O.reglages, grand: O.reglagesGrand, sous: O.reglagesSous, onclick: () => afficherReglages(racine, o, 'reglages'), nom: 'reglages' }),
        // Q163 : la tuile Aide (mode d'emploi, lexique)
        grandeTuile({ teinte: 'var(--rubrique)', ico: ICO.aide, titre: T.aide.tuile, grand: O.modeEmploi, sous: T.aide.tuileSous, onclick: () => ecranAide(racine, nav.revenir), nom: 'aide' })))
  ];
}
