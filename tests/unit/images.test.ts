import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IMAGE_FILES, PORTRAIT_PEOPLE, acteImage, chapterImage } from '../../src/content/images';
import { CHAPTERS } from '../../src/content/chapters';
import { FINS } from '../../src/content/fins';
import { PROLOGUE } from '../../src/content/prologue';
import imageManifest from '../../src/content/imageManifest.json';

describe('illustrations des chapitres', () => {
  it('les 31 images existent en WebP, chacune sous 500 Ko', () => {
    expect(IMAGE_FILES).toHaveLength(31);
    for (const f of IMAGE_FILES) {
      const path = `public/images/chapitres/${f}`;
      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size).toBeLessThan(500_000);
    }
  });
  it('chaque chapitre écrit pointe vers son image', () => {
    for (const ch of CHAPTERS) expect(chapterImage(ch.number)).toMatch(new RegExp(`ch${String(ch.number).padStart(2, '0')}\\.webp$`));
  });
});

describe('illustrations bonus (portraits, fins, carte — 02/12)', () => {
  it('un portrait de référence existe pour chaque personnage du Codex, sous 500 Ko', () => {
    for (const who of PORTRAIT_PEOPLE) {
      const path = `public/images/personnages/${who}.webp`;
      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size).toBeLessThan(500_000);
    }
  });
  it('un médaillon existe pour chacune des 5 fins, sous 500 Ko', () => {
    for (const fin of FINS) {
      const path = `public/images/fins/${fin.id}.webp`;
      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size).toBeLessThan(500_000);
    }
  });
  it('chaque réplique des 5 fins a sa propre illustration (pas de repli sur epilogue.webp), sous 500 Ko', () => {
    const manifest: Record<string, string> = imageManifest;
    for (const fin of FINS) {
      for (const [part, lines] of [
        ['opening', fin.opening],
        ['closing', fin.closing]
      ] as const) {
        lines.forEach((_, i) => {
          const key = `fin${fin.id}\u0000${part}\u0000${i}`;
          const hash = manifest[key];
          expect(hash, `clé manquante : ${key}`).toBeTruthy();
          const path = `public/images/lignes/${hash}.webp`;
          expect(existsSync(path), path).toBe(true);
          expect(statSync(path).size).toBeLessThan(500_000);
        });
      }
    }
  });
  it('chaque réplique du prologue a sa propre illustration (pas de repli sur ch01.webp), sous 500 Ko', () => {
    const manifest: Record<string, string> = imageManifest;
    PROLOGUE.lines.forEach((_, i) => {
      const key = `prologue\u0000${i}`;
      const hash = manifest[key];
      expect(hash, `clé manquante : ${key}`).toBeTruthy();
      const path = `public/images/lignes/${hash}.webp`;
      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size).toBeLessThan(500_000);
    });
  });
  it('la carte du voyage existe en WebP, sous 500 Ko', () => {
    expect(existsSync('public/images/carte.webp')).toBe(true);
    expect(statSync('public/images/carte.webp').size).toBeLessThan(500_000);
  });
  it('une bannière existe pour chacun des 3 Actes, sous 500 Ko', () => {
    for (const n of [1, 2, 3] as const) {
      const path = `public/images/actes/acte${n}.webp`;
      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size).toBeLessThan(500_000);
      expect(acteImage(n)).toMatch(new RegExp(`acte${n}\\.webp$`));
    }
  });
  it("l'icône de l'app existe dans les 3 tailles attendues du manifeste PWA", () => {
    for (const f of ['icon-192.png', 'icon-512.png', 'icon-512-maskable.png']) {
      expect(existsSync(`public/icons/${f}`), f).toBe(true);
    }
  });
});
