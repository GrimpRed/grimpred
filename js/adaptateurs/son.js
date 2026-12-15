// Son court à la fin du repos (Q148) : Safari ne fait pas vibrer l'iPhone. Web Audio, sans fichier.
// Le son n'est permis qu'après un geste : preparerSon() est appelé au toucher de « Repos ».

/** @type {AudioContext|null} */
let ctx = null;

/** Le son de fin de repos est-il voulu ? (réglage du téléphone, oui par défaut) */
export function sonVoulu() { return localStorage.getItem('grimpred-son-repos') !== 'non'; }
/** @param {boolean} oui */
export function fixerSon(oui) { localStorage.setItem('grimpred-son-repos', oui ? 'oui' : 'non'); }

export function preparerSon() {
  try {
    const A = window.AudioContext ?? /** @type {any} */ (window).webkitAudioContext;
    if (!A) return;
    ctx = ctx ?? new A();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
}

/** Deux bips courts. */
export function bip() {
  if (!ctx || !sonVoulu()) return;
  try {
    for (const debut of [0, 0.25]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; g.gain.setValueAtTime(0.0001, ctx.currentTime + debut);
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + debut + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + debut + 0.18);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + debut); o.stop(ctx.currentTime + debut + 0.2);
    }
  } catch { /* pas de son */ }
}
