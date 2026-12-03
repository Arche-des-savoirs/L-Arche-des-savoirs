// Fond sonore discret derrière la narration (voir content/chapters/*.yaml et content/fins.yaml,
// champ « ambiance », et src/content/schema.ts — demande de Hasina du 03/12 : un peu de vie sonore
// derrière la voix — vagues, vent, bois qui craque... — sans aucun fichier audio, donc compatible
// hors-ligne par construction). Sept recettes synthétisées à partir de bruit filtré ; une seule
// boucle active à la fois, avec fondu enchaîné à chaque changement. Suit le même principe de
// résilience que src/platform/audio.ts : audio() renvoie null hors navigateur (tests), et toute
// fonction ici devient alors un no-op silencieux.
import type { Ambiance } from '../content/schema';

let ctx: AudioContext | null = null;
const audio = () => (ctx ??= typeof AudioContext !== 'undefined' ? new AudioContext() : null);

/** Volume général du fond sonore : délibérément bas, pour rester « discret » sous la voix et la
 * musique d'ambiance éventuelle. */
const NIVEAU = 0.07;
const FONDU_S = 1.6;

type Nettoyeur = (atS: number) => void;

type Handle = {
  type: Ambiance;
  master: GainNode;
  nettoyeurs: Nettoyeur[];
  minuteries: ReturnType<typeof setTimeout>[];
};

let courant: Handle | null = null;

function bruitBuffer(c: AudioContext, secondes = 4): AudioBuffer {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * secondes), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Bruit blanc filtré, bouclé, connecté à `dest`. Renvoie le nœud de gain (pour moduler le volume)
 * et le filtre (pour moduler la fréquence de coupure), plus un nettoyeur pour l'arrêt. */
function coucheBruit(
  c: AudioContext,
  dest: AudioNode,
  opts: { type?: BiquadFilterType; freq?: number; q?: number; gain?: number } = {}
) {
  const { type = 'lowpass', freq = 500, q = 0.7, gain = 1 } = opts;
  const source = c.createBufferSource();
  source.buffer = bruitBuffer(c);
  source.loop = true;
  const filtre = c.createBiquadFilter();
  filtre.type = type;
  filtre.frequency.value = freq;
  filtre.Q.value = q;
  const g = c.createGain();
  g.gain.value = gain;
  source.connect(filtre).connect(g).connect(dest);
  source.start();
  const nettoyeur: Nettoyeur = (atS) => {
    try {
      source.stop(atS);
    } catch {
      /* déjà arrêté */
    }
  };
  return { source, filtre, gain: g, nettoyeur };
}

/** LFO (oscillateur lent) branché sur un AudioParam pour faire varier une fréquence ou un gain dans
 * le temps (rafales de vent, houle...). */
function lfo(c: AudioContext, cible: AudioParam, { freq = 0.1, depth = 100 }: { freq?: number; depth?: number }) {
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = depth;
  osc.connect(g).connect(cible);
  osc.start();
  const nettoyeur: Nettoyeur = (atS) => {
    try {
      osc.stop(atS);
    } catch {
      /* déjà arrêté */
    }
  };
  return { osc, nettoyeur };
}

/** Un bref « blip » sinusoïdal (goutte d'eau, craquement) déclenché immédiatement. */
function transitoire(c: AudioContext, dest: AudioNode, { freq, duree, niveau }: { freq: number; duree: number; niveau: number }) {
  const t = c.currentTime + 0.02;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.6, t + duree);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(niveau, t + duree * 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  osc.connect(g).connect(dest);
  osc.start(t);
  osc.stop(t + duree + 0.05);
}

/** Une rafale de bruit filtré, brève (craquement de bois, crépitement). */
function rafaleBruit(c: AudioContext, dest: AudioNode, { freq, q, duree, niveau }: { freq: number; q: number; duree: number; niveau: number }) {
  const t = c.currentTime + 0.02;
  const source = c.createBufferSource();
  source.buffer = bruitBuffer(c, duree + 0.2);
  const filtre = c.createBiquadFilter();
  filtre.type = 'bandpass';
  filtre.frequency.value = freq;
  filtre.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(niveau, t + duree * 0.2);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  source.connect(filtre).connect(g).connect(dest);
  source.start(t);
  source.stop(t + duree + 0.05);
}

/** Planifie une fonction à intervalle aléatoire (min–max secondes), tant que `actif.v` est vrai ;
 * la minuterie est enregistrée dans `minuteries` pour pouvoir tout annuler à l'arrêt. */
function planifierAleatoire(
  minSec: number,
  maxSec: number,
  action: () => void,
  actif: { v: boolean },
  minuteries: ReturnType<typeof setTimeout>[]
) {
  const delaiMs = (minSec + Math.random() * (maxSec - minSec)) * 1000;
  const id = setTimeout(() => {
    if (!actif.v) return;
    action();
    planifierAleatoire(minSec, maxSec, action, actif, minuteries);
  }, delaiMs);
  minuteries.push(id);
}

type Recette = (c: AudioContext, master: GainNode, minuteries: ReturnType<typeof setTimeout>[]) => Nettoyeur[];

const RECETTES: Record<Ambiance, Recette> = {
  // Vagues : bruit grave, houle lente (gonfle/retombe).
  mer(c, master) {
    const { gain, nettoyeur } = coucheBruit(c, master, { type: 'lowpass', freq: 450, q: 0.6, gain: 0.5 });
    gain.gain.value = 0.35;
    const houle = lfo(c, gain.gain, { freq: 0.09, depth: 0.3 });
    return [nettoyeur, houle.nettoyeur];
  },

  // Vent : bruit médium, fréquence de coupure et volume modulés (rafales irrégulières).
  vent(c, master) {
    const { filtre, gain, nettoyeur } = coucheBruit(c, master, { type: 'lowpass', freq: 600, q: 0.5, gain: 0.4 });
    gain.gain.value = 0.3;
    const rafaleFreq = lfo(c, filtre.frequency, { freq: 0.07, depth: 350 });
    const rafaleGain = lfo(c, gain.gain, { freq: 0.11, depth: 0.18 });
    return [nettoyeur, rafaleFreq.nettoyeur, rafaleGain.nettoyeur];
  },

  // Bois : quasi-silence de fond, ponctué de craquements isolés et imprévisibles.
  bois(c, master, minuteries) {
    const { gain, nettoyeur } = coucheBruit(c, master, { type: 'lowpass', freq: 250, q: 0.4, gain: 0.12 });
    gain.gain.value = 0.1;
    const actif = { v: true };
    planifierAleatoire(
      5,
      14,
      () => rafaleBruit(c, master, { freq: 900 + Math.random() * 1400, q: 6, duree: 0.18, niveau: 0.9 }),
      actif,
      minuteries
    );
    return [nettoyeur, () => (actif.v = false)];
  },

  // Feu : ronflement grave + crépitement par battements de deux LFO rapides et désaccordés.
  feu(c, master) {
    const base = coucheBruit(c, master, { type: 'lowpass', freq: 220, q: 0.5, gain: 0.3 });
    base.gain.gain.value = 0.22;
    const crepitement = coucheBruit(c, master, { type: 'bandpass', freq: 2800, q: 1.2, gain: 0.0 });
    const flutter1 = lfo(c, crepitement.gain.gain, { freq: 6.3, depth: 0.1 });
    const flutter2 = lfo(c, crepitement.gain.gain, { freq: 11.7, depth: 0.08 });
    crepitement.gain.gain.value = 0.1;
    return [base.nettoyeur, crepitement.nettoyeur, flutter1.nettoyeur, flutter2.nettoyeur];
  },

  // Souterrain : grondement très grave et stable, gouttes d'eau lointaines et espacées.
  souterrain(c, master, minuteries) {
    const { gain, nettoyeur } = coucheBruit(c, master, { type: 'lowpass', freq: 160, q: 0.4, gain: 0.3 });
    gain.gain.value = 0.22;
    const actif = { v: true };
    planifierAleatoire(8, 20, () => transitoire(c, master, { freq: 1800 + Math.random() * 600, duree: 0.5, niveau: 0.5 }), actif, minuteries);
    return [nettoyeur, () => (actif.v = false)];
  },

  // Marché : murmure indistinct — bruit médium, plusieurs houles lentes superposées, jamais de
  // parole intelligible (pour ne pas concurrencer la narration).
  marche(c, master) {
    const { gain, nettoyeur } = coucheBruit(c, master, { type: 'bandpass', freq: 750, q: 0.9, gain: 0.4 });
    gain.gain.value = 0.28;
    const houle1 = lfo(c, gain.gain, { freq: 0.37, depth: 0.08 });
    const houle2 = lfo(c, gain.gain, { freq: 0.53, depth: 0.06 });
    return [nettoyeur, houle1.nettoyeur, houle2.nettoyeur];
  },

  // Calme : filet de sécurité neutre — simple présence de salle, stable et très discrète.
  calme(c, master) {
    const { gain, nettoyeur } = coucheBruit(c, master, { type: 'lowpass', freq: 300, q: 0.3, gain: 0.15 });
    gain.gain.value = 0.12;
    return [nettoyeur];
  }
};

function arreterCourant() {
  if (!courant) return;
  const c = audio();
  const { master, nettoyeurs, minuteries } = courant;
  for (const id of minuteries) clearTimeout(id);
  if (c) {
    const t = c.currentTime + FONDU_S;
    master.gain.cancelScheduledValues(c.currentTime);
    master.gain.setValueAtTime(master.gain.value, c.currentTime);
    master.gain.linearRampToValueAtTime(0.0001, t);
    for (const n of nettoyeurs) n(t + 0.05);
  } else {
    for (const n of nettoyeurs) n(0);
  }
  courant = null;
}

/** Démarre (ou change vers) le fond sonore d'un type d'ambiance, avec fondu enchaîné depuis le
 * précédent. Sans effet si le type demandé est déjà en cours. No-op silencieux hors navigateur. */
export function startAmbiance(type: Ambiance) {
  if (courant?.type === type) return;
  const c = audio();
  arreterCourant();
  if (!c) return;

  const master = c.createGain();
  master.gain.value = 0.0001;
  master.connect(c.destination);

  const minuteries: ReturnType<typeof setTimeout>[] = [];
  const nettoyeurs = RECETTES[type](c, master, minuteries);

  master.gain.linearRampToValueAtTime(NIVEAU, c.currentTime + FONDU_S);

  courant = { type, master, nettoyeurs, minuteries };
}

/** Arrête le fond sonore en cours (fondu de sortie). No-op si rien n'est en cours. */
export function stopAmbiance() {
  arreterCourant();
}
