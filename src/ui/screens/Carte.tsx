// Carte du voyage : repère visuel de progression à travers les 3 Actes (voir
// scripts/generate-extras.mjs, 02/12) — pure consultation, aucun impact sur la partie.
// Découpage éditorial des Actes (pas de champ dédié dans le contenu) : Acte I = chapitres 1-9
// (cf. l'en-tête de content/chapters/ch10.yaml : « Ouverture de l'Acte II »), Acte II = 10-20,
// Acte III = 21-30.
import { carteImage } from '../../content/images';
import { chapterOf } from '../../content/chapters';
import { route, save } from '../store';
import { Card, roman } from '../parts/Common';

const ACTES = [
  { n: 1, label: 'Acte I', de: 1, a: 9, pos: '15%' },
  { n: 2, label: 'Acte II', de: 10, a: 20, pos: '50%' },
  { n: 3, label: 'Acte III', de: 21, a: 30, pos: '85%' }
];

function statutActe(acte: (typeof ACTES)[number], chapitreActuel: number): 'fait' | 'en-cours' | 'a-venir' {
  if (chapitreActuel > acte.a) return 'fait';
  if (chapitreActuel >= acte.de) return 'en-cours';
  return 'a-venir';
}

export function Carte() {
  const chapitre = save.value.game.position.chapter;
  const ch = chapterOf(chapitre);
  return (
    <main class="ui-page ui-carte">
      <img class="ui-backdrop" src={carteImage()} alt="" aria-hidden="true" />
      <div class="ui-backdrop-shade" aria-hidden="true" />
      <header class="ui-session-bar">
        <button class="ui-btn ui-btn-small" onClick={() => (route.value = 'accueil')}>
          ⌂ Accueil
        </button>
        <span>Carte du voyage</span>
      </header>
      <div class="ui-carte-chemin">
        {ACTES.map((acte) => {
          const statut = statutActe(acte, chapitre);
          return (
            <div key={acte.n} class={`ui-carte-etape ui-carte-${statut}`} style={{ left: acte.pos }}>
              <span class="ui-carte-point" aria-hidden="true" />
              <span class="ui-carte-label">{acte.label}</span>
            </div>
          );
        })}
      </div>
      <Card title={`Chapitre ${roman(chapitre)} sur ${roman(30)}`}>
        <p class="ui-line">{ch ? ch.title : 'Aventure à venir.'}</p>
      </Card>
    </main>
  );
}
