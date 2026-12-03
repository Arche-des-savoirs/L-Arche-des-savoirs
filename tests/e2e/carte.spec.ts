import { expect, test } from '@playwright/test';

// Régression : les tuiles de la carte du voyage (.ui-carte-chemin) et la Card du pied de page
// n'étaient pas positionnées en CSS, donc l'image de fond (.ui-backdrop, position: absolute)
// les recouvrait visuellement bien qu'elles soient présentes dans le DOM — un simple
// `toBeVisible()` ne l'aurait pas détecté. On vérifie ici que la vignette est réellement cliquable
// (Playwright échoue le clic si un autre élément intercepte le point de clic).
test('la carte du voyage affiche des vignettes cliquables, pas seulement le fond', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Carte du voyage' }).click();
  await expect(page.getByText('Carte du voyage')).toBeVisible();

  const vignette = page.getByRole('button', { name: "Agrandir l'illustration du chapitre 1" });
  await expect(vignette).toBeVisible();
  await vignette.click();
  await expect(page.getByRole('dialog', { name: /Illustration du chapitre 1/ })).toBeVisible();
  await page.getByRole('button', { name: 'Fermer' }).click();

  // Les chapitres non atteints restent en "?" — eux aussi doivent être visibles au-dessus du fond.
  await expect(page.getByText('?').first()).toBeVisible();

  await page.screenshot({ path: 'test-results/captures/carte-du-voyage.png', fullPage: true });
});
