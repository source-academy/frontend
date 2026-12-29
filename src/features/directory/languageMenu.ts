import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';

/** A course's language configuration, as the backend stores it. */
export type LanguageConfig = {
  readonly version: 1;
  readonly languages: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly textbook: boolean;
    readonly evaluators: ReadonlyArray<{ readonly id: string; readonly name: string }>;
    readonly tools: ReadonlyArray<{ readonly plugin: string; readonly name: string }>;
  }>;
  readonly groups: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly languages: readonly string[];
  }>;
};

export type LanguageMenuEntry = { readonly id: string; readonly name: string };

export type LanguageMenuGroup = {
  readonly id: string;
  readonly name: string;
  readonly languages: readonly LanguageMenuEntry[];
  /** Whether the group's only language stands in the menu by itself, without the group. */
  readonly isPlain: boolean;
};

/** Groups the directory's languages by the first word of their names. */
function defaultGroups(languages: readonly ILanguageDefinition[]): LanguageMenuGroup[] {
  const groups = new Map<string, LanguageMenuEntry[]>();
  for (const { id, name } of languages) {
    const family = name.split(' ')[0];
    groups.set(family, [...(groups.get(family) ?? []), { id, name }]);
  }
  return [...groups].map(([name, entries]) => ({
    id: `default:${name}`,
    name,
    languages: entries,
    isPlain: entries.length === 1,
  }));
}

/**
 * The groups of the language menu, in order. Without a configuration, every language of the
 * directory is offered. With one, ids that the directory does not have are left out.
 */
export function resolveLanguageMenu(
  languages: readonly ILanguageDefinition[],
  config?: LanguageConfig | null,
): LanguageMenuGroup[] {
  if (!config) {
    return defaultGroups(languages);
  }

  const inDirectory = new Set(languages.map(language => language.id));
  const offered = new Map(
    config.languages
      .filter(language => inDirectory.has(language.id))
      .map(({ id, name }) => [id, { id, name }]),
  );
  return config.groups
    .map(({ id, name, languages: ids }) => ({
      id,
      name,
      languages: ids.flatMap(languageId => offered.get(languageId) ?? []),
      isPlain: false,
    }))
    .filter(group => group.languages.length > 0);
}
