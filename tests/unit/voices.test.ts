import { describe, expect, it } from 'vitest';
import { forSpeech, frenchVoices, loadFrenchVoices, loadVoices, speak } from '../../src/platform/voices';

const v = (name: string, lang: string, localService: boolean) => ({ name, lang, localService }) as SpeechSynthesisVoice;
const all = [
  v('Microsoft Denise Online (Natural) - French (France)', 'fr-FR', false),
  v('Microsoft Paul - French (France)', 'fr-FR', true),
  v('Microsoft David - English (United States)', 'en-US', true),
  v('Microsoft Hortense - French (France)', 'fr-FR', true),
  v('Microsoft Julie - French (France)', 'fr-FR', true)
];

describe('voix françaises', () => {
  it('garde le français et met les voix hors ligne en premier', () => {
    const names = frenchVoices(all).map((x) => x.name);
    expect(names).toEqual([
      'Microsoft Hortense - French (France)',
      'Microsoft Julie - French (France)',
      'Microsoft Paul - French (France)',
      'Microsoft Denise Online (Natural) - French (France)'
    ]);
  });

  it('attend voiceschanged quand la liste arrive en retard', async () => {
    let ready = false;
    let cb: (() => void) | undefined;
    const synth = {
      getVoices: () => (ready ? all : []),
      addEventListener: (_: 'voiceschanged', f: () => void) => (cb = f)
    };
    const p = loadFrenchVoices(synth);
    ready = true;
    cb?.();
    const res = await p;
    expect(res).toHaveLength(4);
    expect(res[0]).toEqual({ name: 'Microsoft Hortense - French (France)', lang: 'fr-FR', local: true });
  });

  it('renvoie une liste vide sans synthèse vocale', async () => {
    expect(await loadFrenchVoices(undefined)).toEqual([]);
  });
});

describe('chargement tardif des voix', () => {
  it("trouve les voix par interrogation même sans voiceschanged", async () => {
    let ready = false;
    const synth = { getVoices: () => (ready ? all : []) };
    setTimeout(() => (ready = true), 300);
    const res = await loadVoices(synth, 3000);
    expect(res).toHaveLength(5);
    expect(res.filter((x) => x.lang.startsWith('fr'))).toHaveLength(4);
  });

  it('abandonne proprement après le délai', async () => {
    const res = await loadVoices({ getVoices: () => [] }, 300);
    expect(res).toEqual([]);
  });
});

describe('préférence fr-FR', () => {
  it('met le français de France avant le Canada, même écrit fr_FR', () => {
    const list = [v('français Canada', 'fr_CA', true), v('français France', 'fr_FR', true)];
    expect(frenchVoices(list).map((x) => x.name)).toEqual(['français France', 'français Canada']);
  });
});

describe('speak() — repli hors ligne (bug signalé par Hasina le 04/12 : « voix par défaut » robotique entendue par intermittence)', () => {
  const online = v('Microsoft Denise Online (Natural) - French (France)', 'fr-FR', false);
  const localFr = v('Microsoft Hortense - French (France)', 'fr-FR', true);
  const setup = (isOnline: boolean) => {
    const spoken: SpeechSynthesisUtterance[] = [];
    (globalThis as any).SpeechSynthesisUtterance = class {
      lang = '';
      voice: SpeechSynthesisVoice | null = null;
      rate = 1;
      constructor(public text: string) {}
    };
    (globalThis as any).speechSynthesis = {
      getVoices: () => [online, localFr],
      cancel: () => undefined,
      speak: (u: SpeechSynthesisUtterance) => spoken.push(u)
    };
    Object.defineProperty(globalThis.navigator, 'onLine', { value: isOnline, configurable: true });
    return spoken;
  };

  it('utilise la voix en ligne demandée quand le réseau est là', () => {
    const spoken = setup(true);
    speak('bonjour', online.name);
    expect(spoken[0]?.voice?.name).toBe(online.name);
  });

  it("ignore la voix en ligne demandée quand on est hors ligne, et prend une voix locale au lieu du repli système", () => {
    const spoken = setup(false);
    speak('bonjour', online.name);
    expect(spoken[0]?.voice?.name).toBe(localFr.name);
  });
});

describe('forSpeech (apostrophe typographique pour la synthèse)', () => {
  // Vérifié le 03/12 par transcription Whisper en aveugle sur la voix Chirp3-HD/Despina : souder le
  // préfixe élidé au mot suivant (ancienne approche) casse la prononciation dès que la soudure forme
  // une syllabe identique au nom d'une lettre de l'alphabet (t'échappe -> "téchappe" lu "T, E accent,
  // chappe"), alors que l'apostrophe d'origine est lue correctement. On ne la retire donc plus.
  it("garde l'apostrophe (convertie en apostrophe typographique)", () => {
    expect(forSpeech("d'étagères")).toBe('d’étagères');
    expect(forSpeech("n'était")).toBe('n’était');
    expect(forSpeech("t'échappe")).toBe('t’échappe');
    expect(forSpeech("qu'est-ce")).toBe('qu’est-ce');
    expect(forSpeech("aujourd'hui")).toBe('aujourd’hui');
  });

  it("ne touche pas à l'apostrophe déjà typographique (’)", () => {
    expect(forSpeech('n’était')).toBe('n’était');
  });

  it("ne touche pas à la casse (ex. début de phrase)", () => {
    expect(forSpeech("L'Arche")).toBe('L’Arche');
  });

  it('ne touche pas au texte sans apostrophe', () => {
    expect(forSpeech('Bonjour tout le monde.')).toBe('Bonjour tout le monde.');
  });

  it('gère plusieurs élisions dans la même phrase', () => {
    expect(forSpeech("C'est l'histoire qu'il m'a racontée")).toBe('C’est l’histoire qu’il m’a racontée');
  });
});
