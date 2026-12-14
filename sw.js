// Écrit par outils/construire.mjs : ne pas modifier à la main.
// Garde l'app hors ligne. Aucune donnée personnelle ne passe ici : seulement les fichiers de l'app.
const CACHE = 'grimpred-0.6.5';
const FICHIERS = [
  "./",
  "./css/app.css",
  "./icone-180.png",
  "./icone-192.png",
  "./icone-512.png",
  "./index.html",
  "./js/adaptateurs/fichiers.js",
  "./js/adaptateurs/passkey.js",
  "./js/adaptateurs/theme.js",
  "./js/adaptateurs/vibrer.js",
  "./js/app.js",
  "./js/donnees/bibliotheque.js",
  "./js/ecrans/assistant.js",
  "./js/ecrans/bibliotheque.js",
  "./js/ecrans/bilan.js",
  "./js/ecrans/coach.js",
  "./js/ecrans/code.js",
  "./js/ecrans/dom.js",
  "./js/ecrans/journal.js",
  "./js/ecrans/objectif.js",
  "./js/ecrans/outils.js",
  "./js/ecrans/ouverture.js",
  "./js/ecrans/pave.js",
  "./js/ecrans/principal.js",
  "./js/ecrans/profil.js",
  "./js/ecrans/programme.js",
  "./js/ecrans/progres.js",
  "./js/ecrans/reglages.js",
  "./js/ecrans/salles.js",
  "./js/ecrans/sauvegarde.js",
  "./js/ecrans/seance.js",
  "./js/ecrans/seances.js",
  "./js/ecrans/secours.js",
  "./js/ecrans/tuile.js",
  "./js/ecrans/tuiles.js",
  "./js/ecrans/verrou.js",
  "./js/noyau/assistant.js",
  "./js/noyau/calculs.js",
  "./js/noyau/csv.js",
  "./js/noyau/echange.js",
  "./js/noyau/echelles.js",
  "./js/noyau/fusion.js",
  "./js/noyau/ids.js",
  "./js/noyau/liste-mots.js",
  "./js/noyau/modele.js",
  "./js/noyau/mots.js",
  "./js/noyau/partageSalle.js",
  "./js/noyau/plan.js",
  "./js/noyau/progres.js",
  "./js/noyau/sauvegarde.js",
  "./js/noyau/zip.js",
  "./js/session.js",
  "./js/stockage/base.js",
  "./js/stockage/coffre.js",
  "./js/stockage/crypto.js",
  "./js/textes.js",
  "./js/version.js",
  "./manifest.webmanifest",
  "./polices/bricolage-600.woff2",
  "./polices/bricolage-700.woff2",
  "./polices/bricolage-800.woff2",
  "./polices/inter-400.woff2",
  "./polices/inter-600.woff2",
  "./polices/inter-700.woff2",
  "./polices/inter-800.woff2"
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
