import { describe, expect, it } from 'vitest';
import { prNumberFromCommitMessage } from '../../scripts/version';

describe('prNumberFromCommitMessage (numéro de version affiché, demande de Hasina du 04/12)', () => {
  it("extrait le numéro de PR d'un message de commit de merge", () => {
    expect(prNumberFromCommitMessage('Corrige le repli vers la voix système hors ligne (voix par défaut robotique) (#72)')).toBe('72');
  });

  it('tolère un espace avant la fin de ligne', () => {
    expect(prNumberFromCommitMessage('Fix quelque chose (#5) \n')).toBe('5');
  });

  it("renvoie null pour un commit sans numéro de PR (commit direct, pas de merge)", () => {
    expect(prNumberFromCommitMessage('Corrige une typo')).toBeNull();
  });

  it("ne confond pas un numéro ailleurs dans le message avec le suffixe de PR", () => {
    expect(prNumberFromCommitMessage('Voir la question #3 du chapitre 2')).toBeNull();
  });
});
