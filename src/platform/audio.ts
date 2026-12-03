// Petits sons synthétisés (aucun fichier, aucun réseau) : jouer une mesure au métronome, ou un
// sting d'accord (voir playSting).
let ctx: AudioContext | null = null;
const audio = () => (ctx ??= typeof AudioContext !== 'undefined' ? new AudioContext() : null);

/** Joue une suite de durées (en temps) ; renvoie la durée totale en ms. */
export function playRhythm(durations: number[], bpm = 76, pitch = 660): number {
  const c = audio();
  const beat = 60 / bpm;
  if (!c) return durations.reduce((a, d) => a + d, 0) * beat * 1000;
  void c.resume();
  let t = c.currentTime + 0.05;
  for (const d of durations) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.value = pitch;
    const len = Math.min(d * beat * 0.9, 1.2);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + len + 0.05);
    t += d * beat;
  }
  return durations.reduce((a, d) => a + d, 0) * beat * 1000;
}

/** Sting synthétisé (aucun fichier, hors-ligne) : un accord arpégé qui monte, joué à un instant
 * marquant (verdict du vote final, entrée dans le récit d'une fin — voir src/ui/parts/VoteFinal.tsx
 * et src/ui/screens/Fin.tsx, demande de Hasina du 03/12 : donner plus de poigne à l'apogée du récit
 * sans dépendre d'un fichier audio). Renvoie la durée totale en ms. */
export function playSting(): number {
  const c = audio();
  const notes = [523.25, 659.25, 783.99, 1046.5]; // Do5, Mi5, Sol5, Do6 — accord majeur montant
  const gapS = 0.13;
  const noteLenS = 1.1;
  if (!c) return (notes.length - 1) * gapS * 1000 + noteLenS * 1000;
  void c.resume();
  let t = c.currentTime + 0.05;
  for (const freq of notes) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.32, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + noteLenS);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + noteLenS + 0.05);
    t += gapS;
  }
  return (notes.length - 1) * gapS * 1000 + noteLenS * 1000;
}
