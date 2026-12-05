import { describe, expect, it } from 'vitest';
import { CHAPTERS, chapterOf } from '../../src/content/chapters';
import {
  finChapitreGlowPoints,
  finChapitreImage,
  finChapitreTechniqueOf,
  lastDayOf,
} from '../../src/content/finChapitre';
import { LAST_CHAPTER } from '../../src/engine/game';

const TECHNIQUES = ['dissipation', 'embrasement', 'zoom', 'particules', 'balayage', 'patine', 'vignette'];

describe('finChapitre — image et lueur de fin de chapitre', () => {
  it('résout une image de clôture pour chaque chapitre 1 à 29 (image déjà vue dans la séance)', () => {
    for (let n = 1; n < LAST_CHAPTER; n++) {
      const image = finChapitreImage(n);
      expect(image, `chapitre ${n}`).toBeTruthy();
    }
  });

  it('a au moins un point lumineux détecté pour chaque chapitre 1 à 29 (embrasement ciblé)', () => {
    for (let n = 1; n < LAST_CHAPTER; n++) {
      const glow = finChapitreGlowPoints(n);
      expect(glow.length, `chapitre ${n}`).toBeGreaterThan(0);
      for (const g of glow) {
        expect(g.x).toBeGreaterThanOrEqual(0);
        expect(g.x).toBeLessThanOrEqual(100);
        expect(g.y).toBeGreaterThanOrEqual(0);
        expect(g.y).toBeLessThanOrEqual(100);
        expect(g.r).toBeGreaterThan(0);
      }
    }
  });

  it("n'a pas d'entrée de lueur pour le chapitre 30 (pas de « chapitre suivant », fin du récit)", () => {
    expect(finChapitreGlowPoints(LAST_CHAPTER)).toEqual([]);
  });

  it('renvoie un tableau vide pour un chapitre inexistant, jamais une erreur', () => {
    expect(finChapitreGlowPoints(999)).toEqual([]);
    expect(finChapitreImage(999)).toBeUndefined();
  });

  it('lastDayOf renvoie le jour de plus grand numéro du chapitre', () => {
    for (const chapter of CHAPTERS) {
      const day = lastDayOf(chapter);
      expect(day.n).toBe(Math.max(...chapter.days.map((d) => d.n)));
    }
  });

  it('chapterOf(30) existe bien (sert de témoin pour daysIn/FINAL_DAY)', () => {
    expect(chapterOf(LAST_CHAPTER)).toBeTruthy();
  });

  it('choisit une technique connue (parmi les 7) pour chaque chapitre 1 à 29', () => {
    for (let n = 1; n < LAST_CHAPTER; n++) {
      expect(TECHNIQUES, `chapitre ${n}`).toContain(finChapitreTechniqueOf(n));
    }
  });

  it('les techniques qui recentrent sur un point (zoom/particules/vignette) ont bien un point lumineux disponible', () => {
    for (let n = 1; n < LAST_CHAPTER; n++) {
      const t = finChapitreTechniqueOf(n);
      if (t === 'zoom' || t === 'particules' || t === 'vignette') {
        expect(finChapitreGlowPoints(n).length, `chapitre ${n} (${t})`).toBeGreaterThan(0);
      }
    }
  });

  it("retombe sur 'dissipation' pour un chapitre non couvert par finChapitreTechnique.json, jamais une erreur", () => {
    expect(finChapitreTechniqueOf(999)).toBe('dissipation');
    expect(finChapitreTechniqueOf(LAST_CHAPTER)).toBe('dissipation');
  });
});
