import { ValidatorFn, Validators } from '@angular/forms';

export const ALIAS_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{1,30}[A-Za-z0-9])?$/;
export const ALIAS_VALIDATORS: ValidatorFn[] = [
  Validators.minLength(3),
  Validators.maxLength(32),
  Validators.pattern(ALIAS_PATTERN),
];

const SUGGESTION_SUFFIXES = ['go', 'share', 'link'];

export function suggestAliases(alias: string): string[] {
  if (!ALIAS_PATTERN.test(alias)) return [];

  const canonical = alias.toLowerCase();
  return SUGGESTION_SUFFIXES.map((suffix) => {
    const maxBaseLength = 32 - suffix.length - 1;
    const base = alias.slice(0, maxBaseLength).replace(/-+$/, '');
    return `${base}-${suffix}`;
  }).filter(
    (suggestion, index, suggestions) =>
      ALIAS_PATTERN.test(suggestion) &&
      suggestion.toLowerCase() !== canonical &&
      suggestions.findIndex((candidate) => candidate.toLowerCase() === suggestion.toLowerCase()) ===
        index,
  );
}
