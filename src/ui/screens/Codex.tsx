// Codex des personnages : galerie des portraits de référence (voir scripts/generate-extras.mjs,
// 02/12), accessible librement depuis l'accueil — pure consultation, aucun impact sur la partie.
import { NAMES } from '../../engine/profile';
import { PORTRAIT_PEOPLE, portraitImage } from '../../content/images';
import { route } from '../store';
import { Card } from '../parts/Common';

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

export function Codex() {
  return (
    <main class="ui-page">
      <header class="ui-session-bar">
        <button class="ui-btn ui-btn-small" onClick={() => (route.value = 'accueil')}>
          ⌂ Accueil
        </button>
        <span>Codex des personnages</span>
      </header>
      <Card title="Ceux et celles croisés en chemin" wide>
        <div class="ui-codex-grid">
          {PORTRAIT_PEOPLE.map((who) => (
            <figure class="ui-codex-card" key={who}>
              <img src={portraitImage(who)} alt="" />
              <figcaption>{NOMS_AFFICHES[who]}</figcaption>
            </figure>
          ))}
        </div>
      </Card>
    </main>
  );
}
