// Animation d'ambiance sur les images (demande de Hasina du 05/12 : « animer juste les images »,
// puis ciblée sur les éléments brillants déjà présents dans l'illustration plutôt qu'un flash
// plein écran, puis étendue à de la brume/fumée en arrière-plan, puis à de l'eau qui scintille,
// puis à des rayons de soleil sur les scènes de lever/coucher).
// Glow/brume/eau sont générés une fois pour toutes par analyse de pixels SUR TOUT LE CORPUS
// (scripts/detect-glow.py, scripts/detect-fog.py, scripts/detect-water.py) : aucun coût de
// génération, aucun appel réseau, donc rien à précacher de plus que les fichiers JSON eux-mêmes
// (déjà dans le service worker via le motif **/*.json).
//
// L'eau est volontairement très conservatrice (6 images sur ~2270, voir le docstring de
// detect-water.py) : dans ce style d'illustration, la coque peinte des barques a la même
// signature couleur/position que l'eau elle-même — resserrer encore le seuil ferait tomber la
// détection à zéro, l'élargir multiplierait les faux positifs sur les coques. Accepté tel quel
// (décision de Hasina du 05/12) plutôt que de la désactiver ou de revenir à un pointage manuel.
//
// Le soleil suit une logique différente (voir scripts/detect-sun-anchor.py) : la demande initiale
// portait sur pluie/neige/soleil, mais un scan mots-clés sur le texte narratif des 30 chapitres
// (en écartant QCM d'espagnol, répliques absurdes et options de décision) montre que PLUIE et
// NEIGE n'apparaissent jamais que dans des comparaisons figurées (« comme une neige qui fond »,
// « une pluie de sable ») — aucune scène de précipitation n'est jamais réellement illustrée.
// SOLEIL, en revanche, correspond à 4 vraies scènes de lever/coucher (ch02 j4, ch05 j4, ch18 j2,
// ch19 j3), où un disque solaire est effectivement peint dans l'image. La sélection des scènes
// est donc narrative (décision de Hasina du 05/12), et seule l'ancre (x, y du disque) est
// calculée par détection pixel, comme pour les points de lueur.
//
// Lecture TOLÉRANTE (contrairement aux manifestes voix/images de lignes) : une image sans entrée
// n'affiche simplement aucun effet, ce n'est pas une erreur — glow, brume, eau et soleil sont
// décoratifs, jamais nécessaires à la compréhension d'une scène.
import glowManifest from './glowManifest.json';
import fogManifest from './fogManifest.json';
import waterManifest from './waterManifest.json';
import sunManifest from './sunManifest.json';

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

/** Même forme que FogZone (rectangle en % de l'image) : voir scripts/detect-water.py. */
export type WaterZone = FogZone;

/** Centre du disque solaire, en % de l'image source : voir scripts/detect-sun-anchor.py. */
export interface SunPoint {
  x: number;
  y: number;
}

const GLOW: Record<string, GlowPoint[]> = glowManifest;
const FOG: Record<string, FogZone> = fogManifest;
const WATER: Record<string, WaterZone> = waterManifest;
const SUN: Record<string, SunPoint> = sunManifest;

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

export function waterZone(imageUrl: string): WaterZone | undefined {
  const hash = hashFromUrl(imageUrl);
  return hash ? WATER[hash] : undefined;
}

export function sunPoint(imageUrl: string): SunPoint | undefined {
  const hash = hashFromUrl(imageUrl);
  return hash ? SUN[hash] : undefined;
}
