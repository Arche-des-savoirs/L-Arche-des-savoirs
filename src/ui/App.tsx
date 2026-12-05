import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { createWakeLock, type WakeLockState } from '../platform/wakeLock';
import { Home } from './Home';
import { Diagnostic } from './Diagnostic';
import { init, route } from './store';
import { Session } from './screens/Session';
import { Prologue } from './screens/Prologue';
import { Avatars } from './screens/Avatars';
import { Dedicace } from './screens/Dedicace';
import { ADemain, Bientot } from './screens/ADemain';
import { FinChapitre } from './screens/FinChapitre';
import { Fin } from './screens/Fin';
import { Codex } from './screens/Codex';
import { Carte } from './screens/Carte';

export const wakeLockState = signal<WakeLockState>('released');

const wakeLock = createWakeLock();
wakeLock.subscribe((s) => (wakeLockState.value = s));

/** Mode parent chargé à la demande (appui long + code) : jamais nécessaire en jeu, pas de poids sur le chargement initial. */
function ParentLazy() {
  const [Comp, setComp] = useState<ComponentType | null>(null);
  useEffect(() => {
    void import('./screens/Parent').then((m) => setComp(() => m.Parent));
  }, []);
  return Comp ? <Comp /> : <main class="ui-page" aria-busy="true" />;
}

export function App() {
  useEffect(() => {
    wakeLockState.value = wakeLock.state;
    void wakeLock.acquire();
    void init();
  }, []);
  switch (route.value) {
    case 'chargement':
      return <main class="ui-page" aria-busy="true" />;
    case 'diagnostic':
      return <Diagnostic onBack={() => (route.value = 'accueil')} />;
    case 'prologue':
      return <Prologue />;
    case 'avatars':
      return <Avatars />;
    case 'dedicace':
      return <Dedicace />;
    case 'seance':
      return <Session />;
    case 'fin':
      return <Fin />;
    case 'codex':
      return <Codex />;
    case 'carte':
      return <Carte />;
    case 'a-demain':
      return <ADemain />;
    case 'fin-chapitre':
      return <FinChapitre />;
    case 'parent':
      return <ParentLazy />;
    case 'bientot':
      return <Bientot />;
    default:
      return <Home />;
  }
}
