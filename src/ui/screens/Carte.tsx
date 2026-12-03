// Carte du voyage : vraie carte (pas une grille) — les 30 chapitres sont posés comme des pastilles
// le long du chemin doré déjà dessiné dans l'illustration public/images/carte.webp (village ->
// canyon -> sommet), via les positions figées de src/content/cartePositions.ts. Pure consultation,
// aucun impact sur la partie. Chaque chapitre déjà atteint affiche l'illustration de son intro
// (src/content/images.ts:chapterImage) dans une pastille ronde, un chapitre pas encore atteint
// reste en « ? » pour donner envie d'avancer. Les bornes des Actes viennent du champ `act` de
// chaque chapitre (content/chapters/*.yaml) : Acte I (village), Acte II (canyon), Acte III (le
// sommet, un seul chapitre : la fin).
import { useState } from 'preact/hooks';
import { carteImage, chapterImage } from '../../content/images';
import { CARTE_POSITIONS } from '../../content/cartePositions';
import { CHAPTERS, chapterOf } from '../../content/chapters';
import { route, save } from '../store';
import { ImageAgrandie, roman } from '../parts/Common';

function statutChapitre(numero: number, chapitreActuel: number): 'fait' | 'en-cours' | 'a-venir' {
  if (chapitreActuel > numero) return 'fait';
  if (chapitreActuel === numero) return 'en-cours';
  return 'a-venir';
}

// Premier chapitre de chaque Acte, pour placer l'étiquette « Acte N » près du départ de son
// tronçon de chemin plutôt qu'au-dessus de chaque pastille.
const PREMIER_CHAPITRE_ACTE: Record<number, number> = {};
for (const c of CHAPTERS) if (!(c.act in PREMIER_CHAPITRE_ACTE)) PREMIER_CHAPITRE_ACTE[c.act] = c.number;

export function Carte() {
  const chapitre = save.value.game.position.chapter;
  const ch = chapterOf(chapitre);
  const [agrandi, setAgrandi] = useState<number | null>(null);
  return (
    <main class="ui-page ui-carte">
      <header class="ui-session-bar">
        <button class="ui-btn ui-btn-small" onClick={() => (route.value = 'accueil')}>
          ⌂ Accueil
        </button>
        <span class="ui-carte-titre-ecran">
          Carte du voyage — Chapitre {roman(chapitre)} sur {roman(CHAPTERS.length)}
          {ch ? ` · ${ch.title}` : ''}
        </span>
      </header>
      <div class="ui-carte-chemin">
        <div class="ui-carte-art">
          <img class="ui-carte-fond" src={carteImage()} alt="" aria-hidden="true" />
          {CHAPTERS.map((c) => {
            const statut = statutChapitre(c.number, chapitre);
            const debloque = statut !== 'a-venir';
            const pos = CARTE_POSITIONS[c.number];
            const style = pos ? { left: `${pos.x}%`, top: `${pos.y}%` } : undefined;
            return (
              <div key={c.number} class={`ui-carte-pastille-zone ui-carte-${statut}`} style={style}>
                {PREMIER_CHAPITRE_ACTE[c.act] === c.number && <span class="ui-carte-acte-etiquette">Acte {roman(c.act)}</span>}
                {debloque ? (
                  <button
                    class="ui-carte-pastille-btn"
                    onClick={() => setAgrandi(c.number)}
                    aria-label={`Agrandir l'illustration du chapitre ${c.number}`}
                  >
                    <img class="ui-carte-pastille" src={chapterImage(c.number)} alt="" aria-hidden="true" />
                  </button>
                ) : (
                  <div class="ui-carte-pastille ui-carte-pastille-inconnue" aria-hidden="true">
                    ?
                  </div>
                )}
                <span class="ui-carte-label">{c.number}</span>
              </div>
            );
          })}
        </div>
      </div>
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
