// Voix françaises de la synthèse vocale (Web Speech API).
// Sur la Surface, Edge expose les voix Windows installées (Hortense, Julie, Paul),
// qui marchent hors ligne, et des voix « Natural » qui demandent le réseau.

export interface VoiceInfo {
  name: string;
  lang: string;
  local: boolean;
}

interface SynthLike {
  getVoices(): SpeechSynthesisVoice[];
  addEventListener?(type: 'voiceschanged', cb: () => void): void;
}

const toInfo = (v: SpeechSynthesisVoice): VoiceInfo => ({ name: v.name, lang: v.lang, local: v.localService });

/** Français de France d'abord (Edge écrit parfois « fr_FR » au lieu de « fr-FR »). */
const isFrFR = (lang: string) => /^fr[-_]fr$/i.test(lang);
const byPreference = (a: SpeechSynthesisVoice, b: SpeechSynthesisVoice) =>
  Number(b.localService) - Number(a.localService) || Number(isFrFR(b.lang)) - Number(isFrFR(a.lang)) || a.name.localeCompare(b.name);

/** Voix fr-*, voix locales (hors ligne) en premier. */
export function frenchVoices(all: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return all
    .filter((v) => v.lang.toLowerCase().startsWith('fr'))
    .sort(byPreference);
}

/**
 * Toutes les voix vues par le navigateur. Edge remplit parfois la liste tard,
 * et `voiceschanged` peut partir avant qu'on l'écoute : on interroge aussi
 * la liste toutes les 250 ms, jusqu'à `timeoutMs`.
 */
export function loadVoices(synth: SynthLike | undefined = globalThis.speechSynthesis, timeoutMs = 10000): Promise<VoiceInfo[]> {
  if (!synth) return Promise.resolve([]);
  const read = () =>
    [...synth.getVoices()].sort(byPreference).map(toInfo);
  const now = read();
  if (now.length > 0) return Promise.resolve(now);
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(poll);
      clearTimeout(timer);
      resolve(read());
    };
    const poll = setInterval(() => {
      if (synth.getVoices().length > 0) finish();
    }, 250);
    const timer = setTimeout(finish, timeoutMs);
    synth.addEventListener?.('voiceschanged', () => {
      if (synth.getVoices().length > 0) finish();
    });
  });
}

/** Voix françaises seulement, voix hors ligne en premier. */
export async function loadFrenchVoices(synth: SynthLike | undefined = globalThis.speechSynthesis, timeoutMs = 10000): Promise<VoiceInfo[]> {
  return (await loadVoices(synth, timeoutMs)).filter((v) => v.lang.toLowerCase().startsWith('fr'));
}

/** Voix par défaut choisie par Hasina : « Google français (en ligne) » quand l'appareil l'expose, sinon la première voix de la liste (déjà triée, hors ligne en premier). */
const isGoogleFrancais = (name: string) => /^google fran[çc]ais$/i.test(name);
export function preferredVoiceName(voices: VoiceInfo[]): string | undefined {
  return voices.find((v) => isGoogleFrancais(v.name))?.name ?? voices[0]?.name;
}

/** Même logique que scripts/generate-voices.mjs (forSpeech) : certaines voix (dont les Chirp3-HD
 * de Google, et parfois Google français en synthèse navigateur) élident mal les contractions
 * françaises (d'étagères, n'était, qu'est-ce…) — elles lisent la lettre avant l'apostrophe comme
 * un mot à part, puis le mot suivant, au lieu de lier les deux. La simple substitution par une
 * apostrophe typographique (’) ne suffisait pas (bug confirmé persistant). On « soude » donc le
 * préfixe élidé directement au mot suivant (sans apostrophe), uniquement pour la synthèse — le
 * texte affiché à l'écran garde toujours l'apostrophe d'origine. */
export const forSpeech = (text: string) => text.replace(/(\p{L}+)['’](\p{L})/gu, (_m, prefix: string, nextLetter: string) => prefix.toLowerCase() + nextLetter);

/** Lit un texte. Hors ligne, seule une voix locale fonctionne : on la préfère. */
export function speak(text: string, voiceName?: string, rate = 0.95): boolean {
  const synth = globalThis.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
  const all = synth.getVoices();
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const usable = frenchVoices(all).filter((v) => online || v.localService);
  const voice = all.find((v) => v.name === voiceName) ?? usable[0];
  synth.cancel();
  const u = new SpeechSynthesisUtterance(forSpeech(text));
  u.lang = voice?.lang ?? 'fr-FR';
  if (voice) u.voice = voice;
  u.rate = rate;
  synth.speak(u);
  return true;
}
