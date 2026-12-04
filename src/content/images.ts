// Illustrations des introductions de chapitre (générées par IA, compressées en WebP, précachées par le service worker).
import imageManifest from './imageManifest.json';

const pad = (n: number) => String(n).padStart(2, '0');
const base = () => import.meta.env.BASE_URL;

export const chapterImage = (chapter: number) => `${base()}images/chapitres/ch${pad(chapter)}.webp`;
export const epilogueImage = () => `${base()}images/chapitres/epilogue.webp`;
/** Noms des fichiers attendus dans public/images/chapitres (vérifiés par les tests). */
export const IMAGE_FILES = [...Array.from({ length: 30 }, (_, i) => `ch${pad(i + 1)}.webp`), 'epilogue.webp'];

/** Image par réplique (voir scripts/generate-images-lignes.mjs, même format de clé). Chantier en
 * cours chapitre par chapitre : repli sur l'illustration du chapitre tant qu'une ligne précise
 * n'a pas encore la sienne. */
function lineImageKey(chapter: number, dayN: number | string, part: string, index: number) {
  return `ch${chapter}\u0000j${dayN}\u0000${part}\u0000${index}`;
}

export function lineImages(chapter: number, dayN: number | string, part: string, count: number): string[] {
  const manifest: Record<string, string> = imageManifest;
  return Array.from({ length: count }, (_, i) => {
    const hash = manifest[lineImageKey(chapter, dayN, part, i)];
    return hash ? `${base()}images/lignes/${hash}.webp` : chapterImage(chapter);
  });
}

/** Image par réplique des 5 fins (voir scripts/generate-images-lignes.mjs --fin, 03/12), même
 * manifeste que lineImages mais clé sans jour (une fin n'a qu'une ouverture et une clôture, pas
 * plusieurs jours) : repli sur l'illustration unique de l'épilogue tant qu'une ligne précise n'a
 * pas encore la sienne. */
function finLineImageKey(finId: string, part: string, index: number) {
  return `fin${finId}\u0000${part}\u0000${index}`;
}

export function finLineImages(finId: string, part: string, count: number): string[] {
  const manifest: Record<string, string> = imageManifest;
  return Array.from({ length: count }, (_, i) => {
    const hash = manifest[finLineImageKey(finId, part, i)];
    return hash ? `${base()}images/lignes/${hash}.webp` : epilogueImage();
  });
}

/** Image par réplique du prologue (voir scripts/generate-images-lignes.mjs --prologue, 03/12),
 * même manifeste que lineImages/finLineImages mais clé sans chapitre ni jour (un seul récit plat) :
 * repli sur l'illustration du chapitre 1 tant qu'une ligne précise n'a pas encore la sienne. */
function prologueLineImageKey(index: number) {
  return `prologue\u0000${index}`;
}

export function prologueLineImages(count: number): string[] {
  const manifest: Record<string, string> = imageManifest;
  return Array.from({ length: count }, (_, i) => {
    const hash = manifest[prologueLineImageKey(i)];
    return hash ? `${base()}images/lignes/${hash}.webp` : chapterImage(1);
  });
}

/** Image par réplique de l'épilogue de Pataplouf (voir scripts/generate-images-lignes.mjs
 * --epilogue, 04/12), même manifeste mais clé sans chapitre ni jour (un seul récit plat) : repli
 * sur l'illustration unique de l'épilogue tant qu'une ligne précise n'a pas encore la sienne. */
function epilogueLineImageKey(index: number) {
  return `epilogue-pataplouf\u0000${index}`;
}

export function epilogueLineImages(count: number): string[] {
  const manifest: Record<string, string> = imageManifest;
  return Array.from({ length: count }, (_, i) => {
    const hash = manifest[epilogueLineImageKey(i)];
    return hash ? `${base()}images/lignes/${hash}.webp` : epilogueImage();
  });
}

/** Bustes d'avatar (générés par IA, voir docs/prompts-avatars-bustes.md), plusieurs variantes par sœur. */
export const bustImage = (player: string, bust: number) => `${base()}images/avatars/${player}-${bust}.webp`;
/** Portrait illustré du compagnon (généré par IA), voir COMPANION_IMAGE_READY dans profile.ts. */
export const companionImage = (player: string) => `${base()}images/avatars/companion-${player}.webp`;

/** Portraits de référence par personnage (voir scripts/generate-extras.mjs, 02/12), consultables
 * dans le Codex (src/ui/screens/Codex.tsx) et aussi lus par scripts/generate-images-lignes.mjs
 * comme ancrage de cohérence visuelle pour les futures régénérations. */
export const PORTRAIT_PEOPLE = ['axelle', 'maelle', 'rafaelle', 'plume', 'thessaly', 'cartea', 'chrono', 'alambic', 'architecte', 'solen'] as const;
export const portraitImage = (who: string) => `${base()}images/personnages/${who}.webp`;

/** Médaillons des 5 fins (chapitre 30), affichés dans src/ui/screens/Fin.tsx. */
export const finBadgeImage = (id: string) => `${base()}images/fins/${id}.webp`;

/** Carte illustrée du voyage (3 Actes), backdrop de src/ui/screens/Carte.tsx. */
export const carteImage = () => `${base()}images/carte.webp`;

/** Bannières d'ouverture d'Acte (1, 2 ou 3), voir scripts/generate-extras.mjs (02/12, après-midi)
 * et src/ui/screens/Session.tsx (ChapterIntro) / src/ui/screens/Carte.tsx. */
export const acteImage = (n: 1 | 2 | 3) => `${base()}images/actes/acte${n}.webp`;
