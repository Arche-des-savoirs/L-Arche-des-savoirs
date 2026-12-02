// Carte du voyage : repère visuel de progression à travers les 3 Actes (voir
// scripts/generate-extras.mjs, 02/12) — pure consultation, aucun impact sur la partie.
// Les bornes des Actes viennent du champ `act` de chaque chapitre (content/chapters/*.yaml),
// pas d'un découpage éditorial arbitraire.
import { useState } from 'preact/hooks';
import { carteImage, acteImage } from '../../content/images';
import { CHAPTERS, chapterOf } from '../../content/chapters';
import { route, save } from '../store';
import { Card, ImageAgrandie, roman } from '../parts/Common';

type ActeInfo = { n: 1 | 2 | 3; de: number; a: number; pos: number };

const ACTES: ActeInfo[] = ([1, 2, 3] as const).map((n) => {
  const chs = CHAPTERS.filter((c) => c.act === n).map((c) => c.number);
  const de = Math.min(...chs);
  const a = Math.max(...chs);
  const milieu = (de + a) / 2;
  // Position horizontale proportionnelle à l'avancement dans les 30 chapitres (10 % à 90 %).
  const pos = 10 + ((milieu - 1) / (CHAPTERS.length - 1)) * 80;
  return { n, de, a, pos };
});

function statutActe(acte: ActeInfo, chapitreActuel: number): 'fait' | 'en-cours' | 'a-venir' {
  if (chapitreActuel > acte.a) return 'fait';
  if (chapitreActuel >= acte.de) return 'en-cours';
  return 'a-venir';
}

export function Carte() {
  const chapitre = save.value.game.position.chapter;
  const ch = chapterOf(chapitre);
  const [agrandi, setAgrandi] = useState<1 | 2 | 3 | null>(null);
  return (
    <main class="ui-page ui-carte">
      <img class="ui-backdrop" src={carteImage()} alt="" aria-hidden="true" />
      <div class="ui-backdrop-shade" aria-hidden="true" />
      <header class="ui-session-bar">
        <button class="ui-btn ui-btn-small" onClick={() => (route.value = 'accueil')}>
          ⌂ Accueil
        </button>
        <span class="ui-carte-titre-ecran">Carte du voyage</span>
      </header>
      <div class="ui-carte-chemin">
        {ACTES.map((acte) => {
          const statut = statutActe(acte, chapitre);
          const debloque = statut !== 'a-venir';
          return (
            <div key={acte.n} class={`ui-carte-etape ui-carte-${statut}`} style={{ left: `${acte.pos}%` }}>
              {debloque ? (
                <button
                  class="ui-carte-vignette-btn"
                  onClick={() => setAgrandi(acte.n)}
                  aria-label={`Agrandir l'illustration de l'Acte ${roman(acte.n)}`}
                >
                  <img class="ui-carte-vignette" src={acteImage(acte.n)} alt="" aria-hidden="true" />
                </button>
              ) : (
                <div class="ui-carte-vignette ui-carte-vignette-inconnue" aria-hidden="true">
                  ?
                </div>
              )}
              <span class="ui-carte-label">
                Acte {roman(acte.n)}
                {statut === 'fait' && ' ✓'}
              </span>
            </div>
          );
        })}
      </div>
      <Card title={`Chapitre ${roman(chapitre)} sur ${roman(CHAPTERS.length)}`}>
        <p class="ui-line">{ch ? ch.title : 'Aventure à venir.'}</p>
      </Card>
      {agrandi !== null && (
        <ImageAgrandie
          src={acteImage(agrandi)}
          alt={`Illustration de l'Acte ${roman(agrandi)}`}
          onClose={() => setAgrandi(null)}
        />
      )}
    </main>
  );
}
