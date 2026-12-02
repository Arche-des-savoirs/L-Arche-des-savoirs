// Carte du voyage : repère visuel de progression chapitre par chapitre, groupé par Acte (voir
// scripts/generate-extras.mjs, 02/12) — pure consultation, aucun impact sur la partie. Chaque
// chapitre déjà atteint affiche l'illustration de son intro (src/content/images.ts:chapterImage),
// un chapitre pas encore atteint reste en « ? » pour donner envie d'avancer. Les bornes des
// Actes viennent du champ `act` de chaque chapitre (content/chapters/*.yaml), pas d'un
// découpage éditorial arbitraire.
import { useState } from 'preact/hooks';
import { carteImage, chapterImage } from '../../content/images';
import { CHAPTERS, chapterOf } from '../../content/chapters';
import { route, save } from '../store';
import { Card, ImageAgrandie, roman } from '../parts/Common';

function statutChapitre(numero: number, chapitreActuel: number): 'fait' | 'en-cours' | 'a-venir' {
  if (chapitreActuel > numero) return 'fait';
  if (chapitreActuel === numero) return 'en-cours';
  return 'a-venir';
}

export function Carte() {
  const chapitre = save.value.game.position.chapter;
  const ch = chapterOf(chapitre);
  const [agrandi, setAgrandi] = useState<number | null>(null);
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
        {([1, 2, 3] as const).map((acteN) => (
          <section class="ui-carte-acte" key={acteN}>
            <h3 class="ui-carte-acte-titre">Acte {roman(acteN)}</h3>
            <div class="ui-carte-chapitres">
              {CHAPTERS.filter((c) => c.act === acteN).map((c) => {
                const statut = statutChapitre(c.number, chapitre);
                const debloque = statut !== 'a-venir';
                return (
                  <div key={c.number} class={`ui-carte-etape ui-carte-${statut}`}>
                    {debloque ? (
                      <button
                        class="ui-carte-vignette-btn"
                        onClick={() => setAgrandi(c.number)}
                        aria-label={`Agrandir l'illustration du chapitre ${c.number}`}
                      >
                        <img class="ui-carte-vignette" src={chapterImage(c.number)} alt="" aria-hidden="true" />
                      </button>
                    ) : (
                      <div class="ui-carte-vignette ui-carte-vignette-inconnue" aria-hidden="true">
                        ?
                      </div>
                    )}
                    <span class="ui-carte-label">{c.number}</span>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <Card title={`Chapitre ${roman(chapitre)} sur ${roman(CHAPTERS.length)}`}>
        <p class="ui-line">{ch ? ch.title : 'Aventure à venir.'}</p>
      </Card>
      {agrandi !== null && (
        <ImageAgrandie
          src={chapterImage(agrandi)}
          alt={`Illustration du chapitre ${agrandi}`}
          onClose={() => setAgrandi(null)}
        />
      )}
    </main>
  );
}
