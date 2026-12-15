// Petit outil pour fabriquer des éléments HTML sans bibliothèque.
// Le texte passe toujours par textContent (jamais innerHTML) : aucun risque
// d'injection, même avec un nom de salle bizarre.

/**
 * @typedef {Record<string, unknown> & {class?: string, style?: string, on?: Record<string, (e: any) => void>}} Attributs
 * @typedef {Node|string|number|null|undefined|false} Enfant
 */

/**
 * @param {string} balise  ex. 'button.btn.principal'
 * @param {Attributs|Enfant|Enfant[]} [attrs]
 * @param {...(Enfant|Enfant[])} enfants
 * @returns {HTMLElement}
 */
export function h(balise, attrs, ...enfants) {
  const [nom, ...classes] = balise.split('.');
  const el = document.createElement(nom || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs && typeof attrs === 'object' && !(attrs instanceof Node) && !Array.isArray(attrs)) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'on') for (const [ev, f] of Object.entries(/** @type {Record<string, any>} */ (v))) el.addEventListener(ev, f);
      else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k in el && typeof v !== 'string') /** @type {any} */ (el)[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  } else if (attrs !== undefined) {
    enfants.unshift(/** @type {Enfant} */ (attrs));
  }
  ajouter(el, enfants);
  return el;
}

/**
 * @param {Node} parent
 * @param {Array<Enfant|Enfant[]>} enfants
 */
function ajouter(parent, enfants) {
  for (const e of enfants) {
    if (Array.isArray(e)) ajouter(parent, e);
    else if (e === null || e === undefined || e === false) continue;
    else parent.appendChild(e instanceof Node ? e : document.createTextNode(String(e)));
  }
}

/** Dessin SVG à partir d'un chemin (pictogrammes). */
const SVG = 'http://www.w3.org/2000/svg';
/**
 * @param {string} chemin
 * @param {{taille?: number, trait?: number, plein?: boolean, classe?: string}} [o]
 */
export function picto(chemin, o = {}) {
  const t = o.taille ?? 20;
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('width', String(t)); s.setAttribute('height', String(t));
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.setAttribute('fill', o.plein ? 'currentColor' : 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', String(o.trait ?? 2));
  s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  if (o.classe) s.setAttribute('class', o.classe);
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', chemin);
  s.appendChild(p);
  return s;
}

export const PICTOS = {
  bloc: 'M4 19l3-9 5-4 6 3 2 10z',
  voie: 'M8 21c4-3-4-6 0-9s-4-6 0-9M16 4v17',
  maison: 'M3 11l9-7 9 7M5 10v10h14V10',
  course: 'M5 20l4-6 3 2 3-5 4 3M14 5a1.5 1.5 0 1 0 0 .1',
  journal: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM9 8h6M9 12h6',
  salles: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6',
  aujourdhui: 'M3 11l9-7 9 7M5 10v10h14V10',
  alerte: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  cadenas: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  faceid: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M9 9v1.5M15 9v1.5M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0',
  douleur: 'M13 2L5 14h6l-1 8 8-12h-6z',
  sauvegarde: 'M12 3v12M7 10l5 5 5-5M4 19h16',
  progres: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  seances: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
  exercices: 'M4 4h5v16H4zM10 4h5v16h-5zM16 5l4 1-3 14-4-1z',
  lancer: 'M8 5l11 7-11 7z'
};

/**
 * Remplace le contenu de l'écran.
 * @param {HTMLElement} racine
 * @param {...Enfant} contenu
 */
export function afficher(racine, ...contenu) {
  racine.replaceChildren();
  ajouter(racine, contenu);
  window.scrollTo(0, 0);   // R5 : un écran neuf s'ouvre en haut
  // retour de Red (14/12) : un écran sur fond nuit le garde jusque sous l'heure et la batterie (H8)
  const nuit = !!racine.querySelector('.ecran.nuit');
  document.documentElement.classList.toggle('fond-nuit', nuit);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nuit ? '#261F30' : getComputedStyle(document.documentElement).getPropertyValue('--fond').trim() || '#EDE3D3');
  const titre = racine.querySelector('h1, [data-titre]');
  if (titre instanceof HTMLElement) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); }
}

/**
 * Petit message en bas de l'écran (3 s ; 5 s avec « Annuler » ; jamais après un passage en séance).
 * F2 (audit 0.7) : il se replace au-dessus de la barre du bas à chaque changement d'écran,
 * pour ne jamais couvrir un bouton.
 * @param {string} texte
 * @param {{annuler?: () => void|Promise<void>}} [o]
 */
export function message(texte, o = {}) {
  document.querySelector('.message')?.remove();
  const m = h('div.message', { role: 'status' }, h('span', texte),
    o.annuler && h('button.annuler-message', { on: { click: async () => { fin(); await o.annuler?.(); } } }, 'Annuler'));
  const placer = () => {
    const bas = [...document.querySelectorAll('.bas, .onglets, .panneau')].filter(e => e instanceof HTMLElement && e.offsetParent !== null && !m.contains(e));
    const haut = Math.min(window.innerHeight, ...bas.map(e => e.getBoundingClientRect().top));
    m.style.bottom = `${Math.max(16, window.innerHeight - haut + 10)}px`;
  };
  const suivi = new MutationObserver(() => requestAnimationFrame(placer));
  const fin = () => { suivi.disconnect(); clearTimeout(minuteur); m.remove(); };
  document.body.appendChild(m);
  placer();
  suivi.observe(document.body, { childList: true, subtree: true });
  const minuteur = setTimeout(fin, o.annuler ? 5000 : 3000);
}

/**
 * Panneau flottant par-dessus l'écran (avec voile). Renvoie de quoi le fermer.
 * @param {string} titre
 * @param {(fermer: () => void) => Enfant[]} contenu
 */
export function panneau(titre, contenu) {
  const voile = h('div.voile', { on: { click: (/** @type {Event} */ e) => { if (e.target === voile) fermer(); } } });
  const fermer = () => { voile.remove(); boite.remove(); document.removeEventListener('keydown', echap); };
  const echap = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') fermer(); };
  const boite = h('section.panneau', { role: 'dialog', 'aria-modal': 'true', 'aria-label': titre },
    h('div.tete-panneau', h('b', titre), h('button.btn.petit-btn', { style: 'border-width:1px;border-color:var(--trait)', on: { click: () => fermer() } }, 'Fermer')),
    ...contenu(fermer));
  document.body.append(voile, boite);
  document.addEventListener('keydown', echap);
  /** @type {HTMLElement|null} */ (boite.querySelector('button, input, select'))?.focus();
  return fermer;
}

/**
 * Règle du 14/12 : ce qu'on déplie vient en haut de l'écran (sous l'en-tête) ;
 * s'il est plus long que l'écran, on fait défiler pour voir la suite.
 * @param {Element} el
 */
export function amenerEnHaut(el) {
  const tete = document.querySelector('.ecran > header.entete');
  const h = tete ? tete.getBoundingClientRect().height : 0;
  window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - h - 8));
}

// F6 (audit 0.7) : un message d'erreur (« Choisis où et combien. ») disparaît dès qu'on
// corrige quelque chose dans le même écran ou panneau ; il revient seulement si l'on réessaie.
if (typeof document !== 'undefined') {
  const effacerErreurs = (/** @type {Event} */ e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const zone = t.closest('.panneau, .ecran, section, main');
    zone?.querySelectorAll('.erreur').forEach(x => { if (x.textContent) x.textContent = ''; });
  };
  document.addEventListener('input', effacerErreurs, true);
  document.addEventListener('click', effacerErreurs, true);
}

// F4 (0.6.7) : une PWA installée sur iPhone n'a pas de geste de retour. Glisser depuis le bord
// gauche fait comme « ‹ » (le premier bouton ‹ de l'en-tête). Rien quand un panneau est ouvert
// (notation d'une tuile, choix) : on le ferme d'abord.
if (typeof document !== 'undefined') {
  /** @type {{x: number, y: number, t: number}|null} */
  let depart = null;
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    depart = t && e.touches.length === 1 && t.clientX < 24 && !document.querySelector('.panneau, .voile') ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!depart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - depart.x, dy = Math.abs(t.clientY - depart.y);
    const rapide = Date.now() - depart.t < 800;
    depart = null;
    if (dx < 70 || dy > 60 || !rapide) return;
    const retour = [...document.querySelectorAll('.ecran > header.entete button.icone')].find(b => b.textContent?.trim() === '‹');
    if (retour instanceof HTMLElement) retour.click();
  }, { passive: true });
}
