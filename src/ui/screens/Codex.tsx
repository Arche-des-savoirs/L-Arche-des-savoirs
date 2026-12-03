// Codex des personnages : galerie des portraits de référence (voir scripts/generate-extras.mjs,
// 02/12), accessible librement depuis l'accueil — pure consultation, aucun impact sur la partie.
import { useState } from 'preact/hooks';
import { NAMES } from '../../engine/profile';
import { PORTRAIT_PEOPLE, finBadgeImage, portraitImage } from '../../content/images';
import { FINS } from '../../content/fins';
import { route, save } from '../store';
import { Card, ImageAgrandie } from '../parts/Common';

const NOMS_AFFICHES: Record<string, string> = {
  axelle: NAMES.axelle,
  maelle: NAMES.maelle,
  rafaelle: NAMES.rafaelle,
  plume: 'Plume',
  thessaly: 'Thessaly',
  cartea: 'Dame Cartéa',
  chrono: "Chrono, l'Horloger",
  alambic: 'Dame Alambic',
  architecte: "L'Architecte",
  solen: 'Solen, le Barde'
};

// Chapitre de première apparition (voir `who:` dans content/chapters/*.yaml) ; les trois filles
// sont connues dès le départ. Tant que ce chapitre n'est pas atteint, le portrait reste masqué.
const PREMIERE_APPARITION: Record<string, number> = {
  axelle: 0,
  maelle: 0,
  rafaelle: 0,
  plume: 1,
  thessaly: 1,
  cartea: 10,
  chrono: 21,
  alambic: 27,
  architecte: 28,
  solen: 29
};

export function Codex() {
  const chapitre = save.value.game.position.chapter;
  const [agrandi, setAgrandi] = useState<string | null>(null);
  const [agrandiFin, setAgrandiFin] = useState<string | null>(null);
  return (
    <main class="ui-page">
      <header class="ui-session-bar">
        <button class="ui-btn ui-btn-small" onClick={() => (route.value = 'accueil')}>
          ⌂ Accueil
        </button>
        <span>Les personnages</span>
      </header>
      <Card title="Ceux et celles croisés en chemin" wide>
        <div class="ui-codex-grid">
          {PORTRAIT_PEOPLE.map((who) => {
            const decouvert = chapitre >= (PREMIERE_APPARITION[who] ?? 0);
            return (
              <figure class="ui-codex-card" key={who}>
                {decouvert ? (
                  <button
                    class="ui-codex-portrait-btn"
                    onClick={() => setAgrandi(who)}
                    aria-label={`Agrandir le portrait de ${NOMS_AFFICHES[who]}`}
                  >
                    <img src={portraitImage(who)} alt="" />
                  </button>
                ) : (
                  <div class="ui-codex-silhouette" aria-hidden="true">
                    ?
                  </div>
                )}
                <figcaption>{decouvert ? NOMS_AFFICHES[who] : '???'}</figcaption>
              </figure>
            );
          })}
        </div>
      </Card>
      <Card title="Les fins découvertes" wide>
        <p class="ui-muted">Il existe 5 fins possibles. Chaque partie n'en révèle qu'une — les titres des fins non encore découvertes restent secrets.</p>
        <div class="ui-codex-grid">
          {FINS.map((fin) => {
            const decouverte = save.value.game.endingsSeen.includes(fin.id);
            return (
              <figure class="ui-codex-card" key={fin.id}>
                {decouverte ? (
                  <button class="ui-codex-portrait-btn" onClick={() => setAgrandiFin(fin.id)} aria-label={`Agrandir le médaillon de « ${fin.title} »`}>
                    <img src={finBadgeImage(fin.id)} alt="" />
                  </button>
                ) : (
                  <div class="ui-codex-silhouette" aria-hidden="true">
                    ?
                  </div>
                )}
                <figcaption>{decouverte ? fin.title : '???'}</figcaption>
              </figure>
            );
          })}
        </div>
      </Card>
      {agrandi !== null && (
        <ImageAgrandie src={portraitImage(agrandi)} alt={NOMS_AFFICHES[agrandi]!} onClose={() => setAgrandi(null)} />
      )}
      {agrandiFin !== null && (
        <ImageAgrandie src={finBadgeImage(agrandiFin)} alt={FINS.find((f) => f.id === agrandiFin)!.title} onClose={() => setAgrandiFin(null)} />
      )}
    </main>
  );
}
