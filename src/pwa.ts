// Enregistrement du service worker : met l'app en cache pour le hors ligne.
import { signal } from '@preact/signals';
import { registerSW } from 'virtual:pwa-register';

export const offlineReady = signal(false);
export const swStatus = signal<'absent' | 'en cours' | 'actif'>('absent');
/** true pendant une vérification manuelle de mise à jour (bouton Réglages > Mise à jour). */
export const checkingUpdate = signal(false);

let swRegistration: ServiceWorkerRegistration | undefined;

export function setupPWA(): void {
  if (!('serviceWorker' in navigator)) return;
  swStatus.value = 'en cours';
  registerSW({
    immediate: true,
    onOfflineReady() {
      offlineReady.value = true;
    },
    onRegisteredSW(_url, reg) {
      swRegistration = reg;
      if (reg?.active) swStatus.value = 'actif';
      navigator.serviceWorker.ready.then(() => {
        swStatus.value = 'actif';
        offlineReady.value = true;
      });
    }
  });
}

export type UpdateCheckResult = 'indisponible' | 'a-jour' | 'mise-a-jour';

/**
 * Cœur testable de la vérification de mise à jour, injecté avec la registration à vérifier (voir
 * src/platform/wakeLock.ts pour le même principe d'injection). Sépare de registration.update() :
 * en registerType 'autoUpdate' (vite.config.ts), le sw.js généré s'active tout seul (self.
 * skipWaiting()) et recharge la page automatiquement une fois l'installation terminée — on se
 * contente ici de déclencher la vérification et de rapporter ce qui a été trouvé.
 */
export async function checkForUpdateWith(registration: Pick<ServiceWorkerRegistration, 'update' | 'installing' | 'waiting'> | undefined): Promise<UpdateCheckResult> {
  if (!registration) return 'indisponible';
  await registration.update();
  return registration.installing || registration.waiting ? 'mise-a-jour' : 'a-jour';
}

/**
 * Vérifie immédiatement s'il existe une nouvelle version, sans attendre le prochain passage au
 * premier plan de l'app (seul déclencheur automatique de workbox-window). Demande de Hasina du
 * 04/12 : bouton « Vérifier la mise à jour » dans Réglages, pour confirmer que la tablette a bien
 * la dernière version (voir le numéro PR#N affiché à côté, scripts/version.ts) sans avoir à fermer
 * et rouvrir l'app en espérant que la mise à jour soit passée entre-temps.
 */
export async function checkForUpdate(): Promise<UpdateCheckResult> {
  checkingUpdate.value = true;
  try {
    return await checkForUpdateWith(swRegistration);
  } finally {
    checkingUpdate.value = false;
  }
}
