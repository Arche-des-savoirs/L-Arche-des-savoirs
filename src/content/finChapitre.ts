// Transition de fin de chapitre (demande de Hasina du 05/12 : un écran dédié avant « À demain »,
// avec une animation adaptée à la scène qui vient de se jouer — pas un mécanisme générique répété à
// chaque fois). La scène prise est la toute dernière image de clôture du dernier jour du chapitre :
// c'est l'image que les filles viennent de voir, donc toujours « adaptée à l'image de la fin du
// chapitre » par construction, jamais une image choisie à part.
//
// 7 techniques possibles (démo artifacts validées par Hasina le 05/12, 1re et 2e vague) :
// dissipation, embrasement, zoom, particules, balayage, patine, vignette — voir src/styles.css pour
// les animations et FinChapitre.tsx pour le rendu de chacune.
//
// La technique n'est PAS choisie à la main chapitre par chapitre (30 configurations à maintenir),
// ni au hasard (ne serait plus « adapté à l'image ») : scripts/detect-fin-technique.py calcule, par
// analyse de pixels sur l'image de clôture réelle de chaque chapitre (nombre de points lumineux
// déjà détectés dans finChapitreGlow.json, leur dispersion, leur taille, leur distance au centre,
// la saturation globale), un arbre de décision déterministe — voir le docstring du script pour le
// détail des règles. Résultat sur les 29 chapitres actuels : zoom ×11, balayage ×6, vignette ×6,
// particules ×4, embrasement ×2 ; dissipation et patine ne sont déclenchées par aucun des 29
// actuels (aucun n'a 0 point détecté ni une saturation très faible) mais restent des replis pour un
// futur chapitre dont l'image de clôture s'y prêterait.
//
// Lecture TOLÉRANTE comme effetsImage.ts : un chapitre absent de finChapitreTechnique.json retombe
// sur 'dissipation' (voir ci-dessous) plutôt qu'une erreur.
//
// Le chapitre 30 n'a pas de « chapitre suivant » (sa fin est le dénouement du récit, voir
// src/ui/screens/Fin.tsx) : pas d'entrée pour lui dans aucun des deux manifestes.
import finChapitreGlow from './finChapitreGlow.json';
import finChapitreTechnique from './finChapitreTechnique.json';
import { chapterOf } from './chapters';
import { lineImages } from './images';
import type { Chapter, Day } from './schema';

export interface GlowPoint {
  x: number;
  y: number;
  r: number;
}

export type FinChapitreTechnique =
  | 'dissipation'
  | 'embrasement'
  | 'zoom'
  | 'particules'
  | 'balayage'
  | 'patine'
  | 'vignette';

const GLOW: Record<string, GlowPoint[]> = finChapitreGlow;
const TECHNIQUE: Record<string, FinChapitreTechnique> = finChapitreTechnique as Record<
  string,
  FinChapitreTechnique
>;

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

/** Technique retenue pour ce chapitre (voir scripts/detect-fin-technique.py). Repli 'dissipation'
 * pour un chapitre non couvert — jamais d'erreur. */
export function finChapitreTechniqueOf(chapterNumber: number): FinChapitreTechnique {
  return TECHNIQUE[String(chapterNumber)] ?? 'dissipation';
}
