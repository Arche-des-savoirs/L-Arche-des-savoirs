// Numéro de version affiché à l'accueil et sur l'écran Diagnostic (demande de Hasina du 04/12 :
// pouvoir vérifier d'un coup d'œil que la version installée sur la tablette est bien la dernière
// publiée). Dérivé automatiquement du dernier commit : chaque PR est mergée avec gh api ... -f
// commit_title="... (#N)" (voir CLAUDE.md : une PR = un sujet), donc le message du commit HEAD sur
// main se termine toujours par « (#N) » — pas de numéro de version à faire avancer à la main.
//
// Fonctionne même avec un clone superficiel (actions/checkout@v4 par défaut, profondeur 1) : on ne
// lit que le message du commit HEAD lui-même, jamais l'historique qui précède.
import { execSync } from 'node:child_process';

/** Extrait le numéro de PR d'un message de commit de merge (« ... (#72) » en fin de message). */
export function prNumberFromCommitMessage(message: string): string | null {
  const m = message.trim().match(/\(#(\d+)\)\s*$/);
  return m?.[1] ?? null;
}

/** Version à afficher : « PR#N » si le commit HEAD vient d'un merge de PR, sinon le hash court du
 * commit (dev local, ou commit direct sans PR), sinon « dev » si git est indisponible. */
export function computeAppVersion(): string {
  try {
    const subject = execSync('git log -1 --format=%s', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const pr = prNumberFromCommitMessage(subject);
    if (pr) return `PR#${pr}`;
    const hash = execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return hash ? `dev-${hash}` : 'dev';
  } catch {
    return 'dev';
  }
}
