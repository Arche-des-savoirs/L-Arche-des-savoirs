// Animation d'ambiance sur les images (demande de Hasina du 05/12 : « animer juste les images »,
// puis ciblée sur les éléments brillants déjà présents dans l'illustration plutôt qu'un flash
// plein écran, puis étendue à de la brume/fumée en arrière-plan). Les deux manifestes sont générés
// une fois pour toutes par analyse de pixels (scripts/detect-glow.py, scripts/detect-fog.py), pas
// par un modèle d'IA : aucun coût de génération, aucun appel réseau, donc rien à précacher de plus
// que les deux fichiers JSON eux-mêmes (déjà dans le service worker via le motif **/*.json).
//
// Lecture TOLÉRANTE (contrairement aux manifestes voix/images de lignes) : une image sans entrée
// n'affiche simplement aucun effet, ce n'est pas une erreur — glow et brume sont décoratifs, jamais
// nécessaires à la compréhension d'une scène.
import glowManifest from './glowManifest.json';
import fogManifest from './fogManifest.json';

export interface GlowPoint {
  /** Centre en % de la largeur/hauteur de l'image source (pas du conteneur affiché). */
  x: number;
  y: number;
  /** Rayon en % de la largeur de l'image source. */
  r: number;
}

export interface FogZone {
  x: number;
  y: number;
  w: number;
  h: number;
}

const GLOW: Record<string, GlowPoint[]> = glowManifest;
const FOG: Record<string, FogZone> = fogManifest;

/** Les deux manifestes sont indexés par le hash de fichier (voir scripts/generate-images-lignes.mjs),
 * c'est-à-dire le nom de fichier sans extension — identique que l'image vienne de public/images/lignes
 * ou de public/images/chapitres. */
function hashFromUrl(url: string): string | undefined {
  const m = url.match(/\/([0-9a-zA-Z_-]+)\.webp(?:[?#].*)?$/);
  return m?.[1];
}

export function glowPoints(imageUrl: string): GlowPoint[] {
  const hash = hashFromUrl(imageUrl);
  return (hash && GLOW[hash]) || [];
}

export function fogZone(imageUrl: string): FogZone | undefined {
  const hash = hashFromUrl(imageUrl);
  return hash ? FOG[hash] : undefined;
}
