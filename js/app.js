// Démarrage : thème, service worker, puis ouverture (premier lancement),
// déverrouillage ou écran principal. Reverrouille après 5 min hors de l'app,
// jamais pendant une séance (D2).

import './ecrans/aide.js';   // Q163 : la dernière erreur est notée dès le lancement
import * as coffre from './stockage/coffre.js';
import { demanderPersistance, ecrireMeta } from './stockage/base.js';
import * as theme from './adaptateurs/theme.js';
import { chargerSession, fixerCarnet, ajouter, changer, seanceEnCours } from './session.js';
import { finAutomatique } from './noyau/calculs.js';
import { passagesDe } from './ecrans/seance.js';
import { nouvelId } from './noyau/ids.js';
import { demarrer } from './ecrans/ouverture.js';
import { afficherVerrou } from './ecrans/verrou.js';
import { afficherPrincipal } from './ecrans/principal.js';
import { chargerEtat, integrer } from './ecrans/sauvegarde.js';
import { creerCle } from './ecrans/secours.js';

/** Q126 : délai de reverrouillage réglable (1, 5, 15 ou 30 min ; 5 par défaut). Réglage sans donnée personnelle. */
const delaiReverrouillage = () => (Number(localStorage.getItem('grimpred-reverrouillage')) || 5) * 60 * 1000;
const racine = /** @type {HTMLElement} */ (document.getElementById('app'));

const actions = {
  verrouiller: () => { coffre.fermer(); lancer(); },
  effacer: async () => { await coffre.toutEffacer(); lancer(); }
};

async function principal() {
  await chargerSession();
  await chargerEtat();
  // Séance oubliée : arrêtée d'office 3 h après le dernier passage, à l'heure de ce passage (8/12/2026).
  const s = seanceEnCours();
  const fin = s ? finAutomatique(s, passagesDe(s.id)) : null;
  if (s && fin !== null) await changer(s, { fin, finAuto: true });
  afficherPrincipal(racine, 'programme', actions);
}

async function lancer() {
  theme.appliquer(await theme.lire());
  if (await coffre.etat() === 'neuf') {
    await demarrer(racine, async (prenom, restaure, choixProfil) => {
      await demanderPersistance();
      if (restaure) {
        // nouveau téléphone : la sauvegarde ouverte devient le carnet (Q16)
        fixerCarnet('');
        await integrer(restaure.contenu, restaure.entropie, { neuf: true });
        principal();
        return;
      }
      const carnet = nouvelId();
      await ecrireMeta('carnet', carnet);
      fixerCarnet(carnet);
      await ajouter('profil', { prenom, role: 'grimpeur', discipline: choixProfil?.discipline ?? 'bloc', coach: choixProfil?.coach ?? false });
      // clé de secours proposée tout de suite, jamais bloquante (rappel sur Aujourd'hui sinon)
      creerCle(racine, { retour: principal, fini: principal, plusTard: principal });
    });
    return;
  }
  const m = await coffre.meta();
  if (m?.mode === 'sans' && await coffre.ouvrirSans()) { principal(); return; }
  await afficherVerrou(racine, principal);
}

let cacheDepuis = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { cacheDepuis = Date.now(); return; }
  const m = await coffre.meta();
  if (!coffre.estOuvert() || !m || m.mode === 'sans') return;
  // A4 (audit 0.7) : une séance oubliée s'arrête d'office (3 h après le dernier passage) avant de
  // décider du verrou ; sinon elle empêcherait pour toujours de reverrouiller.
  const s = seanceEnCours();
  const fin = s ? finAutomatique(s, passagesDe(s.id)) : null;
  if (s && fin !== null) await changer(s, { fin, finAuto: true });
  if (!seanceEnCours() && Date.now() - cacheDepuis > delaiReverrouillage()) {
    actions.verrouiller();
  }
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', async () => theme.appliquer(await theme.lire()));

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

lancer();
