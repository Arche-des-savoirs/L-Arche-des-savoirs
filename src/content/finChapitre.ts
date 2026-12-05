// Transition de fin de chapitre (demande de Hasina du 05/12 : un écran dédié avant « À demain »,
// avec une animation adaptée à la scène qui vient de se jouer — pas un mécanisme générique répété à
// chaque fois). La scène prise est la toute dernière image de clôture du dernier jour du chapitre :
// c'est l'image que les filles viennent de voir, donc toujours « adaptée à l'image de la fin du
// chapitre » par construction, jamais une image choisie à part.
//
// Technique : embrasement ciblé sur le ou les éléments brillants déjà présents dans cette image
// précise (même traitement que la pulsation d'ambiance, retenu par Hasina sur la démo), calculé une
// fois pour toutes par analyse de pixels (même algorithme que glowManifest — voir la branche
// ambiance-glow-brume) sur les 29 images de fin de chapitre 1 à 29 : chacune a au moins un point
// lumineux détecté, d'où FIN_CHAPITRE_GLOW ci-dessous. Le chapitre 30 n'a pas de « chapitre suivant »
// (sa fin est le dénouement du récit, voir src/ui/screens/Fin.tsx) : pas d'entrée pour lui ici.
//
// Lecture TOLÉRANTE comme effetsImage.ts : un chapitre sans point lumineux retomberait sur une
// dissipation simple (voir FinChapitre.tsx) plutôt qu'une erreur, pour couvrir un futur chapitre
// dont l'image de clôture n'aurait pas d'élément brillant détecté.
import finChapitreGlow from './finChapitreGlow.json';
import { chapterOf } from './chapters';
import { lineImages } from './images';
import type { Chapter, Day } from './schema';

export interface GlowPoint {
  x: number;
  y: number;
  r: number;
}

const GLOW: Record<string, GlowPoint[]> = finChapitreGlow;

/** Dernier jour authored du chapitre (5, ou 6 pour le chapitre 30 — voir src/engine/game.ts daysIn()). */
export function lastDayOf(chapter: Chapter): Day {
  return chapter.days.reduce((max, d) => (d.n > max.n ? d : max), chapter.days[0]!);
}

/** Image de clôture du chapitre : la toute dernière réplique du dernier jour. */
export function finChapitreImage(chapterNumber: number): string | undefined {
  const chapter = chapterOf(chapterNumber);
  if (!chapter) return undefined;
  const day = lastDayOf(chapter);
  const images = lineImages(chapterNumber, day.n, 'closing', day.closing.length);
  return images[images.length - 1];
}

export function finChapitreGlowPoints(chapterNumber: number): GlowPoint[] {
  return GLOW[String(chapterNumber)] ?? [];
}
