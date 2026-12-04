import { describe, expect, it, vi } from 'vitest';
import { checkForUpdateWith } from '../../src/pwa';

describe('checkForUpdateWith (bouton « Vérifier la mise à jour », demande de Hasina du 04/12)', () => {
  it("renvoie 'indisponible' sans registration (service worker absent)", async () => {
    expect(await checkForUpdateWith(undefined)).toBe('indisponible');
  });

  it("renvoie 'a-jour' quand update() ne trouve rien de nouveau", async () => {
    const reg = { update: vi.fn().mockResolvedValue(undefined), installing: null, waiting: null };
    expect(await checkForUpdateWith(reg)).toBe('a-jour');
    expect(reg.update).toHaveBeenCalledOnce();
  });

  it("renvoie 'mise-a-jour' quand un service worker est en cours d'installation après update()", async () => {
    const reg = { update: vi.fn().mockResolvedValue(undefined), installing: {} as ServiceWorker, waiting: null };
    expect(await checkForUpdateWith(reg)).toBe('mise-a-jour');
  });

  it("renvoie 'mise-a-jour' quand un service worker est en attente après update()", async () => {
    const reg = { update: vi.fn().mockResolvedValue(undefined), installing: null, waiting: {} as ServiceWorker };
    expect(await checkForUpdateWith(reg)).toBe('mise-a-jour');
  });
});
