import type { LanguageMenuGroup } from './languageMenu';

/**
 * Where the Playground program of a selection is kept: under the group that the user chose, if the
 * language is in it, else under the first group with the language. A language in no group has a
 * place of its own.
 */
export function programKey(
  groups: readonly LanguageMenuGroup[],
  chosenGroupId: string | null,
  languageId: string,
): string {
  const containing = groups.filter(group =>
    group.languages.some(language => language.id === languageId),
  );
  const group = containing.find(({ id }) => id === chosenGroupId) ?? containing[0];
  return group?.id ?? `language:${languageId}`;
}
