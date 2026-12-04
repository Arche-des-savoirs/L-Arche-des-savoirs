// Jour 6 du chapitre 30 : vote final entre les portes ouvertes, puis récit de la fin obtenue,
// et pour la Fin 5 (rare), le choix du carrefour où revenir (voir src/engine/game.ts).
import { useEffect, useState } from 'preact/hooks';
import { dominantValues, openDoors, orvaneState, type OrvaneState } from '../../engine/counters';
import type { Ending, Value } from '../../engine/types';
import { finOf } from '../../content/fins';
import type { Fin as FinEntry } from '../../content/schema';
import { chapterOf } from '../../content/chapters';
import { epilogueImage, epilogueLineImages, finBadgeImage, finLineImages } from '../../content/images';
import { EPILOGUE } from '../../content/epilogue';
import { playSting } from '../../platform/audio';
import { startAmbiance, stopAmbiance } from '../../platform/ambiance';
import { dispatch, finishFinalSession, route, save } from '../store';
import { Card, Dialogue, roman } from '../parts/Common';
import { VoteFinal } from '../parts/VoteFinal';
import { MagicPage } from '../parts/MagicPage';

const MOT_DE_LA_FIN = "Fin de l'aventure. J'espère que vous avez aimé. Bisous mes chéries.";

type Phase = 'vote' | 'recit' | 'carrefour' | 'souvenir' | 'pataplouf-fin' | 'mot' | 'termine';

function initialPhase(): Phase {
  const g = save.value.game;
  if (!g.final) return 'vote';
  if (!g.session) return g.final.result === 'F5' ? 'carrefour' : 'termine';
  return 'recit';
}

/** Révélation d'ouverture d'une fin : badge en grand format, halo lumineux (CSS, respecte
 * prefers-reduced-motion — voir styles.css) et sting synthétisé, avant d'entrer dans le récit
 * ligne à ligne. Donne du poids à l'instant (demande de Hasina du 03/12 : apogée du récit). */
function FinReveal({ fin, onDone }: { fin: FinEntry; onDone: () => void }) {
  useEffect(() => {
    playSting();
  }, []);
  return (
    <main class="ui-fin-reveal">
      <img class="ui-backdrop ui-backdrop-dim" src={epilogueImage()} alt="" aria-hidden="true" />
      <div class="ui-fin-reveal-body">
        <img class="ui-fin-reveal-badge" src={finBadgeImage(fin.id)} alt="" aria-hidden="true" />
        <h2 class="ui-fin-reveal-title">{fin.title}</h2>
        <button class="ui-btn ui-btn-main" onClick={onDone}>
          Entrer
        </button>
      </div>
    </main>
  );
}

/** Récit d'une fin : révélation, puis ouverture et clôture (épilogue), à la suite l'une de l'autre. */
function Recit({ fin, onDone }: { fin: FinEntry; onDone: () => void }) {
  const [revealed, setRevealed] = useState(false);
  const [part, setPart] = useState<'opening' | 'closing'>('opening');

  if (!revealed) return <FinReveal fin={fin} onDone={() => setRevealed(true)} />;

  return (
    <main class="ui-session">
      <img class="ui-backdrop ui-backdrop-dim" src={epilogueImage()} alt="" aria-hidden="true" />
      <div class="ui-session-body">
        <Card wide fill>
          <Dialogue
            key={part}
            header={
              <div class="ui-fin-header">
                <img class="ui-fin-badge" src={finBadgeImage(fin.id)} alt="" aria-hidden="true" />
                <h2 class="ui-card-title">{fin.title}</h2>
              </div>
            }
            lines={part === 'opening' ? fin.opening : fin.closing}
            onDone={() => (part === 'opening' ? setPart('closing') : onDone())}
            images={finLineImages(fin.id, part, (part === 'opening' ? fin.opening : fin.closing).length)}
          />
        </Card>
      </div>
    </main>
  );
}

const VALUE_LABEL: Record<Value, string> = { L: 'le Lien', C: 'le Courage', M: 'la Mémoire' };
const ORVANE_LABEL: Record<OrvaneState, string> = {
  sauve: "Orvane est sauvé, pleinement.",
  incertain: 'Orvane tient, mais reste fragile.',
  perdu: 'Orvane a été perdu.'
};

/** Souvenir de fin de partie : bilan rapide (badge, état d'Orvane, valeur(s) dominante(s), date),
 * affiché une fois le récit terminé, pour les fins définitives (pas la Fin 5, qui rouvre
 * l'aventure plutôt que de la clore — voir phase 'carrefour'). */
function Souvenir({ fin, onDone }: { fin: FinEntry; onDone: () => void }) {
  const counters = save.value.game.counters;
  const date = save.value.history.at(-1)?.endedAt;
  const valeurs = dominantValues(counters)
    .map((v) => VALUE_LABEL[v])
    .join(' et ');
  return (
    <main class="ui-page">
      <Card title="Souvenir de l'aventure" wide>
        <div class="ui-souvenir-head">
          <img class="ui-souvenir-badge" src={finBadgeImage(fin.id)} alt="" aria-hidden="true" />
          <h2 class="ui-card-title">{fin.title}</h2>
        </div>
        <div class="ui-souvenir-stats">
          <div class="ui-souvenir-stat">
            <span>État d'Orvane</span>
            <strong>{ORVANE_LABEL[orvaneState(counters.O)]}</strong>
          </div>
          <div class="ui-souvenir-stat">
            <span>Valeur dominante</span>
            <strong>{valeurs}</strong>
          </div>
          {date && (
            <div class="ui-souvenir-stat">
              <span>Obtenue le</span>
              <strong>{new Date(date).toLocaleDateString('fr-FR')}</strong>
            </div>
          )}
        </div>
        <button class="ui-btn ui-btn-main" onClick={onDone}>
          Continuer
        </button>
      </Card>
    </main>
  );
}

/** Dernière intervention de Pataplouf (4e mur, voir content/epilogue.yaml), entre le bilan de fin
 * de partie et le mot personnel de Hasina (demande du 04/12 : remerciement, fierté de la montée
 * en connaissance des filles). Commune aux 4 vraies fins. */
function EpiloguePataplouf({ onDone }: { onDone: () => void }) {
  return (
    <main class="ui-session">
      <img class="ui-backdrop ui-backdrop-dim" src={epilogueImage()} alt="" aria-hidden="true" />
      <div class="ui-session-body">
        <Card wide fill>
          <Dialogue lines={EPILOGUE.lines} doneLabel="Continuer" onDone={onDone} images={epilogueLineImages(EPILOGUE.lines.length)} />
        </Card>
      </div>
    </main>
  );
}

export function Fin() {
  const [phase, setPhase] = useState<Phase>(initialPhase);

  // Fond sonore discret de la fin (voir content/fins.yaml, champ « ambiance » ; demande de Hasina du
  // 03/12). Démarre dès que le résultat du vote est connu (donc avant le récit lui-même), s'arrête à
  // la sortie de l'écran de fin.
  const finResult = save.value.game.final?.result;
  const finAmbiance = finResult ? finOf(finResult)?.ambiance : undefined;
  useEffect(() => {
    if (finAmbiance) startAmbiance(finAmbiance);
  }, [finAmbiance]);
  useEffect(() => stopAmbiance, []);

  if (phase === 'vote') {
    const doors = openDoors(save.value.game.counters);
    return <VoteFinal doors={doors} onDone={() => setPhase('recit')} />;
  }

  if (phase === 'recit') {
    const result = save.value.game.final!.result;
    const fin = finOf(result)!;
    return (
      <Recit
        fin={fin}
        onDone={() => {
          finishFinalSession();
          // Fin 5 (rare) : l'aventure continue, retour au carrefour, pas de souvenir de fin de
          // partie (ce n'est pas une clôture). Les autres fins sont définitives : bilan avant le
          // mot de la fin.
          setPhase(save.value.game.final!.result === 'F5' ? 'carrefour' : 'souvenir');
        }}
      />
    );
  }

  if (phase === 'carrefour') {
    const checkpoints = Object.keys(save.value.game.checkpoints)
      .map(Number)
      .sort((a, b) => a - b);
    return (
      <main class="ui-page">
        <Card title="Retourner à un carrefour" wide>
          <p class="ui-line">Le Veilleur désigne la clé, qui scintille à nouveau. Choisissez le chapitre où revenir, pour y décider autrement.</p>
          <div class="ui-vote-options">
            {checkpoints.map((c) => (
              <button
                key={c}
                class="ui-btn ui-vote-option"
                onClick={() => {
                  dispatch({ type: 'REVENIR_AU_CARREFOUR', chapter: c });
                  route.value = 'accueil';
                }}
              >
                Chapitre {roman(c)} — {chapterOf(c)?.title}
              </button>
            ))}
          </div>
        </Card>
      </main>
    );
  }

  if (phase === 'souvenir') {
    const fin = finOf(save.value.game.final!.result)!;
    return <Souvenir fin={fin} onDone={() => setPhase('pataplouf-fin')} />;
  }

  if (phase === 'pataplouf-fin') {
    return <EpiloguePataplouf onDone={() => setPhase('mot')} />;
  }

  if (phase === 'mot') {
    return <MagicPage text={MOT_DE_LA_FIN} onDone={() => (route.value = 'accueil')} />;
  }

  // phase === 'termine' : relecture de la fin déjà atteinte, le jeu est terminé (jamais la Fin 5,
  // voir initialPhase : elle ne devient jamais 'termine', toujours 'carrefour').
  const ending: Ending = save.value.game.final!.result;
  return <Recit fin={finOf(ending)!} onDone={() => setPhase('souvenir')} />;
}
