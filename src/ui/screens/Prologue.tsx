// Prologue — récit d'« avant », montré une seule fois avant la création des avatars (voir
// src/ui/store.ts startOrResume(), drapeau prologueSeen). Demande de Hasina du 03/12 : poser le
// contexte de l'Arche intacte avant le Brouillard d'Oubli, pour que les filles ne découvrent pas
// le jour 1 du chapitre 1 sans repères.
import { useEffect } from 'preact/hooks';
import { PROLOGUE } from '../../content/prologue';
import { chapterImage, prologueLineImages } from '../../content/images';
import { startAmbiance, stopAmbiance } from '../../platform/ambiance';
import { route } from '../store';
import { Card, Dialogue } from '../parts/Common';

export function Prologue() {
  useEffect(() => {
    startAmbiance(PROLOGUE.ambiance);
    return stopAmbiance;
  }, []);

  return (
    <main class="ui-session">
      <img class="ui-backdrop ui-backdrop-dim" src={chapterImage(1)} alt="" aria-hidden="true" />
      <div class="ui-session-body">
        <Card wide fill>
          <Dialogue
            header={
              <header class="ui-grimoire-head">
                <p class="ui-grimoire-kicker">
                  <span aria-hidden="true">✦ ─── </span>Avant<span aria-hidden="true"> ─── ✦</span>
                </p>
                <h2 class="ui-grimoire-title">L'Arche des Savoirs</h2>
              </header>
            }
            lines={PROLOGUE.lines}
            doneLabel="Continuer"
            onDone={() => (route.value = 'avatars')}
            images={prologueLineImages(PROLOGUE.lines.length)}
          />
        </Card>
      </div>
    </main>
  );
}
