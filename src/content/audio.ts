// Voix pré-générées (narrateur + personnages principaux, Google Cloud TTS Chirp3-HD),
// précachées par le service worker pour une lecture 100 % hors ligne en jeu.
import manifest from './voiceManifest.json';
import type { Chapter, Epilogue, Fin, Prologue, Question, TourItem } from './schema';

const base = () => import.meta.env.BASE_URL;
export const manifestKey = (who: string, text: string) => `${who}\u0000${text}`;

/** Voix dédiée aux questions d'exercice (distincte des personnages du récit). */
export const EXERCICE_WHO = 'exercice';

const isQuestion = (item: TourItem): item is Question => 'kind' in item;

/** Chemin du fichier audio pré-généré pour cette réplique, ou undefined si aucune voix n'a été générée pour elle. */
export function precomputedVoiceUrl(who: string, text: string): string | undefined {
  const hash = (manifest as Record<string, string>)[manifestKey(who, text)];
  return hash ? `${base()}audio/voix/${hash}.ogg` : undefined;
}

/**
 * Répliques effectivement lues à voix haute en jeu (voir Common.tsx `<Dialogue>` et
 * Session.tsx `case 'convergence'`) : ouverture/clôture de chaque jour, et les 3 variantes de
 * la décision de chapitre (scène + réplique). Doit rester synchronisé avec
 * scripts/generate-voices.mjs, qui extrait les mêmes répliques pour la génération.
 */
export function extractVoicedLines(chapter: Chapter): Array<{ who: string; text: string }> {
  const lines: Array<{ who: string; text: string }> = [];
  for (const day of chapter.days) {
    for (const l of day.opening) lines.push({ who: l.who, text: l.text });
    for (const l of day.closing) lines.push({ who: l.who, text: l.text });
  }
  if (chapter.decision) {
    for (const key of ['A', 'B', 'C'] as const) {
      const opt = chapter.decision.options[key];
      lines.push({ who: 'narrateur', text: opt.scene });
      lines.push({ who: opt.line.who, text: opt.line.text });
    }
  }
  return lines;
}

/**
 * Prompts des questions d'exercice rédigées à la main (voir QuestionView.tsx), lues par la voix
 * dédiée EXERCICE_WHO. Les questions générées procéduralement (`gen`) et les révisions
 * (`review`) sont hors périmètre : leur texte varie à chaque tirage, non pré-générable. Doit
 * rester synchronisé avec scripts/generate-voices.mjs (extractQuestionLines).
 */
export function extractVoicedLinesQuestions(chapter: Chapter): Array<{ who: string; text: string }> {
  const lines: Array<{ who: string; text: string }> = [];
  for (const day of chapter.days) {
    for (const manche of day.manches) {
      for (const items of Object.values(manche.tours)) {
        for (const item of items) {
          if (isQuestion(item)) lines.push({ who: EXERCICE_WHO, text: item.prompt });
        }
      }
    }
  }
  return lines;
}

/**
 * Répliques lues à voix haute pour une fin (jour 6 du chapitre 30, voir
 * src/ui/screens/Fin.tsx) : ouverture et clôture. Doit rester synchronisé avec
 * scripts/generate-voices.mjs (extractFinLines).
 */
export function extractVoicedLinesFin(fin: Fin): Array<{ who: string; text: string }> {
  return [...fin.opening, ...fin.closing].map((l) => ({ who: l.who, text: l.text }));
}

/**
 * Répliques lues à voix haute pour le prologue (récit d'« avant », voir
 * src/ui/screens/Prologue.tsx) : un seul récit plat, pas d'ouverture/clôture. Doit rester
 * synchronisé avec scripts/generate-voices.mjs (extractPrologueLines).
 */
export function extractVoicedLinesPrologue(prologue: Prologue): Array<{ who: string; text: string }> {
  return prologue.lines.map((l) => ({ who: l.who, text: l.text }));
}

/**
 * Répliques lues à voix haute pour l'épilogue de Pataplouf (voir src/ui/screens/Fin.tsx) : un
 * seul récit plat. Doit rester synchronisé avec scripts/generate-voices.mjs (extractEpilogueLines).
 */
export function extractVoicedLinesEpilogue(epilogue: Epilogue): Array<{ who: string; text: string }> {
  return epilogue.lines.map((l) => ({ who: l.who, text: l.text }));
}
