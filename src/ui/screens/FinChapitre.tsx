// Écran dédié de fin de chapitre, avant « À demain » (demande de Hasina du 05/12 : une scène
// adaptée à la fin de CE chapitre, pas un mécanisme générique répété — voir la démo artifact
// « Transitions fin de chapitre » et son retour : Dissipation et Embrasement ciblé retenus, Ouverture/
// Fermeture écartées, Éloignement jugé moyen). La scène est la dernière image de clôture du chapitre
// qui vient de se jouer (src/content/finChapitre.ts) : la même image déjà vue dans la séance, jamais
// une image à part.
import { useEffect, useState } from 'preact/hooks';
import { chapterOf } from '../../content/chapters';
import { finChapitreGlowPoints, finChapitreImage } from '../../content/finChapitre';
import { route, save } from '../store';
import { Card } from '../parts/Common';

export function FinChapitre() {
  // Le chapitre qui vient de se terminer : `progress` n'a pas encore été remplacé (il ne l'est
  // qu'au prochain DEMARRER_SESSION), donc il pointe encore sur le dernier jour joué — même
  // principe que dans ADemain.tsx.
  const finished = save.value.progress?.chapter;
  const chapter = finished ? chapterOf(finished) : undefined;
  const image = finished ? finChapitreImage(finished) : undefined;
  const glow = finished ? finChapitreGlowPoints(finished) : [];
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    // Lance l'animation au montage ; un court délai laisse le temps au premier rendu (image
    // chargée) avant de déclencher le keyframe, sinon certains navigateurs le sautent.
    const t = setTimeout(() => setPlaying(true), 60);
    return () => clearTimeout(t);
  }, [finished]);

  if (!chapter || !image) {
    // Filet de sécurité (ne devrait pas arriver en jeu normal) : pas d'image à animer, on ne bloque
    // pas la progression.
    return (
      <main class="ui-page">
        <Card title="Chapitre terminé">
          <button class="ui-btn ui-btn-main" onClick={() => (route.value = 'a-demain')}>
            Continuer
          </button>
        </Card>
      </main>
    );
  }

  const technique = glow.length > 0 ? 'embrasement' : 'dissipation';

  return (
    <main class="ui-page ui-fin-chapitre">
      <div class={`fc-stage fc-${technique}${playing ? ' fc-play' : ''}`}>
        <img class="fc-scene" src={image} alt="" />
        {technique === 'embrasement'
          ? glow.map((g, i) => (
              // Position/rayon en % de l'image (indépendant de la résolution d'écran), comme
              // l'ambiance de effetsImage.ts : left/top/width calés sur le centre, translate(-50%) pour
              // le recentrage exact.
              <div key={i} class="fc-glow" style={{ left: `${g.x}%`, top: `${g.y}%`, width: `${g.r * 2}%` }} />
            ))
          : <div class="fc-fog" />}
        <div class="fc-caption">
          <strong>Fin du chapitre {chapter.number}</strong>
          <span>{chapter.title}</span>
        </div>
      </div>
      <button class="ui-btn ui-btn-main fc-continue" onClick={() => (route.value = 'a-demain')}>
        Continuer
      </button>
    </main>
  );
}
