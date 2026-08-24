import { FormControl } from '@angular/forms';

import { ALIAS_PATTERN, ALIAS_VALIDATORS, suggestAliases } from './alias-options';

describe('alias options', () => {
  it.each(['abc', 'A1-b', 'a'.repeat(32)])('accepts backend-valid alias %s', (alias) => {
    expect(new FormControl(alias, ALIAS_VALIDATORS).valid).toBe(true);
  });

  it.each(['ab', 'a'.repeat(33), '-abc', 'abc-', 'ab_cd', 'ábč'])(
    'rejects backend-invalid alias %s',
    (alias) => {
      expect(new FormControl(alias, ALIAS_VALIDATORS).invalid).toBe(true);
    },
  );

  it('builds unique compact suggestions that preserve the backend grammar', () => {
    const original = 'a'.repeat(32);
    const suggestions = suggestAliases(original);

    expect(suggestions.length).toBeGreaterThan(1);
    expect(new Set(suggestions.map((alias) => alias.toLowerCase())).size).toBe(suggestions.length);
    expect(
      suggestions.every(
        (alias) => alias.length >= 3 && alias.length <= 32 && ALIAS_PATTERN.test(alias),
      ),
    ).toBe(true);
    expect(original).toHaveLength(32);
    expect(suggestions).not.toContain(original);
  });
});
