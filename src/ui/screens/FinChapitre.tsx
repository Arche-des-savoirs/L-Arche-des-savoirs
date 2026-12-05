// Écran dédié de fin de chapitre, avant « À demain » (demande de Hasina du 05/12 : une scène
// adaptée à la fin de CE chapitre, pas un mécanisme générique répété). La scène est la dernière
// image de clôture du chapitre qui vient de se jouer (src/content/finChapitre.ts) : la même image
// déjà vue dans la séance, jamais une image à part.
//
// 7 techniques (voir démo artifacts validées par Hasina le 05/12, 1re et 2e vague, et le choix
// déterministe par pixels dans src/content/finChapitre.ts / scripts/detect-fin-technique.py) :
// dissipation, embrasement, zoom, particules, balayage, patine, vignette. zoom/particules/vignette
// recentrent sur le point lumineux principal (le premier de finChapitreGlowPoints, trié par
// luminosité × aire) via les variables CSS --fc-gx/--fc-gy (pourcentages, pas de pixels).
import { useEffect, useState } from 'preact/hooks';
import { chapterOf } from '../../content/chapters';
import {
  finChapitreGlowPoints,
  finChapitreImage,
  finChapitreTechniqueOf,
  type GlowPoint,
} from '../../content/finChapitre';
import { route, save } from '../store';
import { Card } from '../parts/Common';

/** Décalages des étincelles autour du point d'ancrage (générique, pas par image : seul le point
 * d'ancrage varie d'un chapitre à l'autre). En % de la largeur/hauteur de la scène. */
const SPARKS = [
  { dx: -7, dy: 1, delay: 0, driftX: -16, driftY: -22 },
  { dx: -2, dy: -2, delay: 0.25, driftX: 8, driftY: -26 },
  { dx: 3, dy: 2, delay: 0.5, driftX: -10, driftY: -20 },
  { dx: -5, dy: -3, delay: 0.75, driftX: 14, driftY: -24 },
  { dx: 1, dy: 3, delay: 1.0, driftX: -4, driftY: -18 },
];

export function FinChapitre() {
  // Le chapitre qui vient de se terminer : `progress` n'a pas encore été remplacé (il ne l'est
  // qu'au prochain DEMARRER_SESSION), donc il pointe encore sur le dernier jour joué — même
  // principe que dans ADemain.tsx.
  const finished = save.value.progress?.chapter;
  const chapter = finished ? chapterOf(finished) : undefined;
  const image = finished ? finChapitreImage(finished) : undefined;
  const glow = finished ? finChapitreGlowPoints(finished) : [];
  const technique = finished ? finChapitreTechniqueOf(finished) : 'dissipation';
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

  // Point d'ancrage pour zoom/particules/vignette : le point principal (le plus brillant), ou le
  // centre de l'image si jamais aucun n'a été détecté pour ce chapitre (repli, ne devrait pas
  // arriver pour ces 3 techniques — voir detect-fin-technique.py).
  const anchor: GlowPoint = glow[0] ?? { x: 50, y: 50, r: 3 };
  const anchorStyle = { '--fc-gx': `${anchor.x}%`, '--fc-gy': `${anchor.y}%` } as Record<string, string>;

  return (
    <main class="ui-page ui-fin-chapitre">
      <div class={`fc-stage fc-${technique}${playing ? ' fc-play' : ''}`} style={anchorStyle}>
        <img class="fc-scene" src={image} alt="" />
        {technique === 'embrasement' &&
          glow.map((g, i) => (
            // Position/rayon en % de l'image (indépendant de la résolution d'écran), comme
            // l'ambiance de effetsImage.ts : left/top/width calés sur le centre, translate(-50%) pour
            // le recentrage exact.
            <div key={i} class="fc-glow" style={{ left: `${g.x}%`, top: `${g.y}%`, width: `${g.r * 2}%` }} />
          ))}
        {technique === 'dissipation' && <div class="fc-fog" />}
        {technique === 'zoom' && <div class="fc-vign" />}
        {technique === 'particules' &&
          SPARKS.map((s, i) => (
            <div
              key={i}
              class="fc-spark"
              style={{
                left: `calc(${anchor.x}% + ${s.dx}%)`,
                top: `calc(${anchor.y}% + ${s.dy}%)`,
                '--fc-dx': `${s.driftX}%`,
                '--fc-dy': `${s.driftY}%`,
                animationDelay: `${s.delay}s`,
              }}
            />
          ))}
        {technique === 'balayage' && (
          <>
            <div class="fc-band" />
            <div class="fc-dim" />
          </>
        )}
        {technique === 'patine' && <div class="fc-grain" />}
        {technique === 'vignette' && (
          <>
            <div class="fc-vshade" />
            <div class="fc-medal" />
          </>
        )}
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
