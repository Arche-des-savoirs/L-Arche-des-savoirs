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

/** Même logique que scripts/generate-voices.mjs (forSpeech). Historique : on avait cru les voix
 * Chirp3-HD incapables de lier correctement les contractions françaises (d'étagères, n'était,
 * qu'est-ce, t'échappe…), et on les « soudait » en un seul mot sans apostrophe. Vérification
 * poussée le 03/12 (transcription Whisper en aveugle, plusieurs échantillons, voix Chirp3-HD/
 * Despina) : c'est en réalité cette soudure qui casse la prononciation — notamment pour un préfixe
 * qui, une fois soudé, forme une syllabe identique au nom d'une lettre de l'alphabet (« t'échappe »
 * → « téchappe » lu lettre par lettre, « T, E accent, chappe », car « té » est aussi le nom de la
 * lettre T) — alors que le texte original, apostrophe comprise, est lu correctement. On se contente
 * donc d'une apostrophe typographique (’), qui ne change rien à l'oral mais evite au moins les
 * ambiguïtés de rendu de l'apostrophe droite (') sur certains moteurs. */
export const forSpeech = (text: string) => text.replace(/'/g, '’');

/**
 * Lit un texte. Hors ligne, seule une voix locale fonctionne : on la préfère.
 *
 * Bug corrigé le 04/12 (signalé par Hasina : « voix par défaut » robotique entendue par
 * intermittence sur les questions d'exercice) : la voix demandée (`voiceName`, par défaut
 * « Google français (en ligne) », voir preferredVoiceName ci-dessus) était cherchée dans `all`
 * (TOUTES les voix vues par le navigateur), sans tenir compte du filtre hors-ligne — alors que le
 * repli (si aucune correspondance) cherchait bien dans `usable`. Résultat : hors ligne, ou réseau
 * instable, la voix en ligne était quand même sélectionnée, échouait à se synthétiser, et Windows
 * basculait sur sa voix système par défaut (pas forcément fr-FR, pas forcément la meilleure) — un
 * repli invisible, différent du repli assumé de sayLine() (voir src/ui/voice.ts) qui lui choisit
 * explicitement say(). Fix : chercher la voix demandée dans `usable` également, pas dans `all`.
 */
export function speak(text: string, voiceName?: string, rate = 0.95): boolean {
  const synth = globalThis.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
  const all = synth.getVoices();
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const usable = frenchVoices(all).filter((v) => online || v.localService);
  const voice = usable.find((v) => v.name === voiceName) ?? usable[0];
  synth.cancel();
  const u = new SpeechSynthesisUtterance(forSpeech(text));
  u.lang = voice?.lang ?? 'fr-FR';
  if (voice) u.voice = voice;
  u.rate = rate;
  synth.speak(u);
  return true;
}
