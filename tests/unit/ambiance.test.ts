// Moteur de fond sonore synthétisé (src/platform/ambiance.ts). Sans AudioContext réel (jsdom), ces
// tests vérifient surtout la résilience : aucune fonction ne doit lancer d'exception en l'absence
// d'API Web Audio, et le contenu (chapitres + fins) doit couvrir le même jeu de types d'ambiance que
// le moteur sait jouer.
import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../src/content/chapters';
import { FINS } from '../../src/content/fins';
import { ambiance as ambianceSchema } from '../../src/content/schema';
import { startAmbiance, stopAmbiance } from '../../src/platform/ambiance';

const TYPES = ambianceSchema.options;

describe('fond sonore synthétisé (ambiance)', () => {
  it("ne lance aucune exception sans AudioContext (environnement de test), pour chaque type", () => {
    for (const type of TYPES) expect(() => startAmbiance(type)).not.toThrow();
    expect(() => stopAmbiance()).not.toThrow();
  });

  it('accepte un démarrage répété du même type (idempotent) puis un arrêt', () => {
    expect(() => {
      startAmbiance('mer');
      startAmbiance('mer');
      stopAmbiance();
      stopAmbiance();
    }).not.toThrow();
  });

  it('chaque jour de chaque chapitre porte une ambiance reconnue par le moteur', () => {
    for (const ch of CHAPTERS) for (const d of ch.days) expect(TYPES).toContain(d.ambiance);
  });

  it('chaque fin porte une ambiance reconnue par le moteur', () => {
    for (const f of FINS) expect(TYPES).toContain(f.ambiance);
  });
});
