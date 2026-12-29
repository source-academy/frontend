import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';

/** A course's language configuration, as the backend stores it. */
export type LanguageConfig = {
  version: 1;
  languages: {
    id: string;
    name: string;
    textbook: boolean;
    evaluators: { id: string; name: string }[];
    tools: { plugin: string; name: string }[];
  }[];
  groups: { id: string; name: string; languages: string[] }[];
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
  return config.groups.flatMap(({ id, name, languages: ids }) => {
    const entries = ids.flatMap(languageId => offered.get(languageId) ?? []);
    // A group that would only repeat its one language is not worth a submenu.
    const isPlain = entries.length === 1 && entries[0].name === name;
    return entries.length > 0 ? [{ id, name, languages: entries, isPlain }] : [];
  });
}
