// Effets d'ambiance visuels (lueur ciblée + brume + eau), src/content/effetsImage.ts. Lecture
// TOLÉRANTE par construction (décoratif, jamais obligatoire) : pas de test d'exhaustivité comme
// pour les manifestes voix/images de lignes, seulement la robustesse de la lecture et un
// échantillon réel.
import { describe, expect, it } from 'vitest';
import { fogZone, glowPoints, waterZone } from '../../src/content/effetsImage';
import glowManifest from '../../src/content/glowManifest.json';
import fogManifest from '../../src/content/fogManifest.json';
import waterManifest from '../../src/content/waterManifest.json';

const SOME_GLOW_KEY = Object.keys(glowManifest)[0]!;
const SOME_FOG_KEY = Object.keys(fogManifest)[0]!;
const SOME_WATER_KEY = Object.keys(waterManifest)[0]!;

describe('effetsImage — lecture tolérante des manifestes glow/brume/eau', () => {
  it('renvoie un tableau vide pour une image sans entrée (jamais une erreur)', () => {
    expect(glowPoints('/images/lignes/0000000000000000.webp')).toEqual([]);
  });
  it('renvoie undefined pour une brume ou une eau sans entrée', () => {
    expect(fogZone('/images/lignes/0000000000000000.webp')).toBeUndefined();
    expect(waterZone('/images/lignes/0000000000000000.webp')).toBeUndefined();
  });
  it('renvoie un tableau vide / undefined pour une URL qui ne ressemble pas à une image générée', () => {
    expect(glowPoints('')).toEqual([]);
    expect(fogZone('data:image/webp;base64,xx')).toBeUndefined();
    expect(waterZone('data:image/webp;base64,xx')).toBeUndefined();
  });
  it('retrouve les points lumineux à partir du hash de fichier, quel que soit le dossier', () => {
    const pts = glowManifest[SOME_GLOW_KEY as keyof typeof glowManifest] as { x: number; y: number; r: number }[];
    expect(glowPoints(`/images/lignes/${SOME_GLOW_KEY}.webp`)).toEqual(pts);
    expect(glowPoints(`https://example.test/images/chapitres/${SOME_GLOW_KEY}.webp`)).toEqual(pts);
  });
  it('retrouve la zone de brume à partir du hash de fichier', () => {
    const zone = fogManifest[SOME_FOG_KEY as keyof typeof fogManifest];
    expect(fogZone(`/images/lignes/${SOME_FOG_KEY}.webp`)).toEqual(zone);
  });
  it("retrouve la zone d'eau à partir du hash de fichier", () => {
    const zone = waterManifest[SOME_WATER_KEY as keyof typeof waterManifest];
    expect(waterZone(`/images/lignes/${SOME_WATER_KEY}.webp`)).toEqual(zone);
  });
  it("chaque zone d'eau est un rectangle valide en % de l'image (même forme que la brume)", () => {
    for (const zone of Object.values(waterManifest)) {
      expect(zone.x).toBeGreaterThanOrEqual(0);
      expect(zone.y).toBeGreaterThanOrEqual(0);
      expect(zone.x + zone.w).toBeLessThanOrEqual(100.01);
      expect(zone.y + zone.h).toBeLessThanOrEqual(100.01);
      expect(zone.w).toBeGreaterThan(0);
      expect(zone.h).toBeGreaterThan(0);
    }
  });
});
