// Séance du jour : aiguille vers l'écran de l'étape courante. Chaque étape terminée est sauvegardée.
import { useEffect, useState } from 'preact/hooks';
import { NAMES } from '../../engine/profile';
import { chapterImage, lineImages } from '../../content/images';
import { startAmbiance, stopAmbiance } from '../../platform/ambiance';
import { chapter, currentStep, day, finishSession, nextStep, plan, prevStep, route, save, testMode } from '../store';
import { Card, ChapterHeading, Dialogue, roman } from '../parts/Common';
import { Tour } from '../parts/Tour';
import { Vote } from '../parts/Vote';
import { Concert } from '../parts/Concert';

function Pause({ text }: { text: string }) {
  const [left, setLeft] = useState(60);
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <Card title="⚡ Pause Éclair">
      <p class="ui-line">{text}</p>
      <p class="ui-timer" aria-live="polite">{left > 0 ? `${left} s` : 'Prêtes ?'}</p>
      <button class="ui-btn ui-btn-main" onClick={nextStep}>
        On reprend !
      </button>
    </Card>
  );
}

export function Session() {
  const ch = chapter.value;
  const d = day.value;
  const step = currentStep.value;
  const progress = save.value.progress;

  // Fond sonore discret derrière la narration, propre au décor du jour (voir content/chapters/*.yaml,
  // champ « ambiance » ; demande de Hasina du 03/12). Démarre/change à chaque jour, s'arrête à la
  // sortie de la séance (reprise d'un autre écran, pause entre chapitres...).
  useEffect(() => {
    if (d) startAmbiance(d.ambiance);
  }, [d?.ambiance]);
  useEffect(() => stopAmbiance, []);

  if (!ch || !d || !step || !progress) return null;
  const key = `${progress.step}`;
  const choice = save.value.game.choices.findLast((c) => c.chapter === ch.number);
  const phrase = ch.espagnol[(d.n - 1) % Math.max(1, ch.espagnol.length)];

  let body;
  switch (step.kind) {
    case 'intro':
      return <ChapterIntro key={key} />;
    case 'ouverture':
      body = (
        <Card wide fill>
          <Dialogue
            header={
              <>
                <ChapterHeading chapter={ch.number} title={ch.title} day={d.n} dayTitle={d.title} />
                <p class="ui-decor">{d.decor}</p>
              </>
            }
            lines={d.opening}
            onDone={nextStep}
            images={lineImages(ch.number, d.n, 'opening', d.opening.length)}
          />
        </Card>
      );
      break;
    case 'espagnol':
      body = <Spanish key={key} es={phrase!.es} fr={phrase!.fr} />;
      break;
    case 'conseil':
      body = <Vote key={key} />;
      break;
    case 'convergence': {
      const opt = choice && ch.decision ? ch.decision.options[choice.result] : null;
      body = opt ? (
        <Card wide fill>
          <Dialogue
            header={<h2 class="ui-card-title">Convergence : {opt.label}</h2>}
            lines={[{ who: 'narrateur', text: opt.scene }, { who: opt.line.who, text: opt.line.text }]}
            onDone={nextStep}
            images={lineImages(ch.number, 'decision', `decision-${choice!.result}`, 2)}
          />
        </Card>
      ) : null;
      if (!opt) queueMicrotask(nextStep);
      break;
    }
    case 'manche': {
      const m = d.manches[step.manche]!;
      const opt = d.n === 5 && choice && ch.decision ? ch.decision.options[choice.result] : null;
      body = (
        <Card title={`Manche ${step.manche + 1} — ${m.title}`} wide>
          {m.intro && <p class="ui-line">{m.intro}</p>}
          {opt && <p class="ui-hint">Variante « {opt.label} » : {opt.habillage}</p>}
          <p class="ui-muted">Ordre de passage : {save.value.game.session!.turnOrder.map((p) => NAMES[p]).join(', ')}.</p>
          <button class="ui-btn ui-btn-main" onClick={nextStep}>
            Commencer la manche
          </button>
        </Card>
      );
      break;
    }
    case 'tour':
      body = <Tour key={key} mancheIndex={step.manche} player={step.player} />;
      break;
    case 'pause':
      body = <Pause key={key} text={d.pause} />;
      break;
    case 'concert':
      body = <Concert key={key} />;
      break;
    case 'cloture':
      body = (
        <Card wide fill>
          <Dialogue
            header={<ChapterHeading chapter={ch.number} title={ch.title} day={d.n} dayTitle="la nuit tombe" />}
            lines={d.closing}
            onDone={finishSession}
            doneLabel="Terminer la séance"
            images={lineImages(ch.number, d.n, 'closing', d.closing.length)}
            footer={d.reward ? <p class="ui-reward">🏅 Récompense : {d.reward}</p> : undefined}
          />
        </Card>
      );
      break;
  }

  return (
    <main class="ui-session">
      <img class="ui-backdrop ui-backdrop-dim" src={chapterImage(ch.number)} alt="" aria-hidden="true" />
      <header class="ui-session-bar">
        <button class="ui-btn ui-btn-small" onClick={() => (route.value = 'accueil')}>
          ⌂ Accueil
        </button>
        <span>
          Chapitre {roman(ch.number)} · Jour {roman(d.n)}
        </span>
        {testMode() && (
          <span class="ui-test-bar" role="toolbar" aria-label="Mode test, étapes">
            <span>Mode test</span>
            <button class="ui-btn ui-btn-small" onClick={prevStep} disabled={progress.step === 0}>
              ⏮ Étape
            </button>
            <button class="ui-btn ui-btn-small" onClick={nextStep}>
              Étape ⏭
            </button>
          </span>
        )}
        <progress max={plan.value.length} value={progress.step + 1} aria-label="Avancement de la séance" />
      </header>
      <div class="ui-session-body">{body}</div>
    </main>
  );
}

/** Ouverture d'un chapitre : son illustration en plein écran, sans recadrage. */
function ChapterIntro() {
  const ch = chapter.value!;
  const src = chapterImage(ch.number);
  return (
    <main class="ui-intro">
      <img class="ui-intro-blur" src={src} alt="" aria-hidden="true" />
      <img class="ui-intro-image" src={src} alt={`Illustration du chapitre ${ch.number} : ${ch.title}`} />
      <div class="ui-intro-caption">
        <div class="ui-intro-text">
          <p class="ui-grimoire-kicker">
            Acte {roman(ch.act)} · Chapitre {roman(ch.number)}
          </p>
          <h1 class="ui-intro-title">{ch.title}</h1>
        </div>
        <button class="ui-btn ui-btn-main" onClick={nextStep}>
          Ouvrir le chapitre
        </button>
      </div>
      <button class="ui-btn ui-btn-small ui-intro-home" onClick={() => (route.value = 'accueil')}>
        ⌂ Accueil
      </button>
    </main>
  );
}

function Spanish({ es, fr }: { es: string; fr: string }) {
  const [shown, setShown] = useState(false);
  return (
    <Card title="La phrase de Rafaelle 🇪🇸">
      <p class="ui-muted">Rafaelle, l'Archiviste, lit la phrase des anciens à voix haute.</p>
      <p class="ui-spanish" lang="es">
        {es}
      </p>
      {shown ? <p class="ui-line">« {fr} »</p> : <p class="ui-muted">Ses sœurs devinent ce que ça veut dire !</p>}
      <div class="ui-row">
        {!shown && (
          <button class="ui-btn" onClick={() => setShown(true)}>
            Voir la traduction
          </button>
        )}
        <button class="ui-btn ui-btn-main" onClick={nextStep}>
          Continuer
        </button>
      </div>
    </Card>
  );
}
