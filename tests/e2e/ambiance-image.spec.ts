// Les 4 effets d'ambiance sur les images de dialogue (lueur, brume, eau, soleil ; voir
// src/content/effetsImage.ts) n'avaient jusqu'ici que des tests unitaires sur leurs manifestes
// (fichier → coordonnées), jamais de vérification que l'overlay s'affiche RÉELLEMENT à l'écran.
// Un bug de ce type est passé inaperçu le 05/12 : un conteneur à `width:0` faisait que les
// tailles en % de ses enfants se résolvaient à 0 — l'effet soleil était invisible, mais
// typecheck/test/test:e2e passaient tous les trois sans rien détecter. Ce test ferme cette
// lacune en vérifiant, pour chaque effet, qu'un élément avec une taille réelle (> 0) apparaît
// bien dans le cadre de l'image — pas seulement que le manifeste contient une entrée.
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 120_000 });

const cap = (page: Page, name: string) => page.screenshot({ path: `test-results/captures/${name}.png` });

/** Écrit directement dans la sauvegarde IndexedDB (clé → valeur de la table meta), puis recharge
 * — même motif que tests/e2e/seance.spec.ts et fin.spec.ts. */
async function seed(page: Page, patch: (data: Record<string, any>) => void) {
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).toBeVisible();
  await page.evaluate(
    (src) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('arche-des-savoirs');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          if (!open.result.objectStoreNames.contains('meta')) return reject(new Error('Base pas encore créée'));
          const tx = open.result.transaction('meta', 'readwrite');
          const store = tx.objectStore('meta');
          const all = store.getAll();
          all.onsuccess = () => {
            const data: Record<string, any> = Object.fromEntries(all.result.map((r: { key: string; value: unknown }) => [r.key, r.value]));
            new Function('data', src)(data);
            for (const [key, value] of Object.entries(data)) store.put({ key, value });
          };
          tx.onerror = () => reject(tx.error);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    `(${patch.toString()})(data)`
  );
  await page.reload();
}

/** Place la partie au jour donné d'un chapitre, avatars déjà créés (companionConfirmed) pour
 * sauter la création d'avatar et aller droit à la séance.
 *
 * Important : cette fonction est reconstituée dans la page via `patch.toString()` puis
 * `new Function('data', src)` (voir `seed()`) — `toString()` ne sérialise que le TEXTE source,
 * jamais les valeurs capturées par closure. Une closure sur `chapter`/`dayN` ne lève donc pas une
 * erreur visible : `chapter`/`dayN` deviennent des variables libres non définies dans la page,
 * la ReferenceError est levée dans le handler `onsuccess` de la transaction IndexedDB, ce qui
 * l'avorte silencieusement (pas de handler `onabort`) sans jamais déclencher `oncomplete` —
 * le test bloque alors indéfiniment dans `seed()`, jusqu'au timeout. D'où l'injection des
 * littéraux directement dans le texte source ci-dessous, au lieu d'une closure JS. */
function seedDay(chapter: number, dayN: number): (data: Record<string, any>) => void {
  const src = `
    const prof = (hair, cape, accessory) => ({ hair, cape, accessory, companionConfirmed: true });
    data.profiles = { axelle: prof('laches', 'or', 'etoile'), maelle: prof('tresse', 'argent', 'noeud'), rafaelle: prof('queue', 'rose', 'fleur') };
    data.game = {
      version: 1,
      position: { chapter: ${chapter}, day: ${dayN} },
      sessionsPlayed: ${dayN === 1 ? 0 : 3},
      counters: { L: 0, C: 0, M: 0, O: 0 },
      flags: [],
      choices: [],
      checkpoints: {},
      calendar: { extraGranted: [], extraUsed: [] },
      session: null,
      endingsSeen: []
    };
    data.progress = null;
  `;
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  return new Function('data', src) as (data: Record<string, any>) => void;
}

/** Amène la partie jusqu'au premier écran de dialogue (ouverture) du jour seedé : passe l'intro
 * de chapitre si on est au jour 1 (seule situation où elle apparaît, voir src/engine/session.ts). */
async function goToOpening(page: Page, dayTitle: string, isDay1: boolean) {
  await page.getByRole('button', { name: /Commencer l'aventure|Séance du jour/ }).click();
  if (isDay1) {
    await expect(page.getByRole('button', { name: 'Ouvrir le chapitre' })).toBeVisible();
    await page.getByRole('button', { name: 'Ouvrir le chapitre' }).click();
  }
  await expect(page.locator('.ui-grimoire-day')).toContainText(dayTitle);
}

/** Vérifie qu'un overlay a une taille réelle à l'écran (pas juste présent dans le DOM) — c'est
 * exactement ce qu'un conteneur à width:0 aurait fait échouer. */
async function expectVisibleOverlay(page: Page, selector: string) {
  const el = page.locator(selector).first();
  await expect(el).toBeVisible();
  const box = await el.boundingBox();
  expect(box, `${selector} devrait avoir une boîte englobante`).not.toBeNull();
  expect(box!.width, `${selector} : largeur réelle`).toBeGreaterThan(0);
  expect(box!.height, `${selector} : hauteur réelle`).toBeGreaterThan(0);
}

test('effet lueur : un point lumineux de taille réelle sur ch14 jour 1', async ({ page }) => {
  await page.goto('./');
  await seed(page, seedDay(14, 1));
  await goToOpening(page, 'Le seuil de la montagne', true);
  await expectVisibleOverlay(page, '.ui-glow');
  await cap(page, 'effet-lueur');
});

test('effet brume : une zone de taille réelle sur ch03 jour 1', async ({ page }) => {
  await page.goto('./');
  await seed(page, seedDay(3, 1));
  await goToOpening(page, 'Les remparts', true);
  await expectVisibleOverlay(page, '.ui-fog');
  await cap(page, 'effet-brume');
});

test('effet eau : une zone de taille réelle sur ch03 jour 4', async ({ page }) => {
  await page.goto('./');
  await seed(page, seedDay(3, 4));
  await goToOpening(page, 'La Tour de Garde', false);
  await expectVisibleOverlay(page, '.ui-water');
  await cap(page, 'effet-eau');
});

test('effet soleil : rayons et point lumineux de taille réelle sur ch05 jour 4', async ({ page }) => {
  await page.goto('./');
  await seed(page, seedDay(5, 4));
  await goToOpening(page, "L'émetteur", false);
  await expectVisibleOverlay(page, '.ui-sun-rays');
  await expectVisibleOverlay(page, '.ui-sun-glint');
  await cap(page, 'effet-soleil');
});
