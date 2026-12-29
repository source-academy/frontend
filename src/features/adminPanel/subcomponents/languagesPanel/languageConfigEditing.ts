import type {
  ILanguageDefinition,
  IPluginDefinition,
} from '@sourceacademy/language-directory/dist/types';
import { isToolEvaluator } from 'src/features/conductor/toolEvaluators';
import { type LanguageConfig, resolveLanguageMenu } from 'src/features/directory/languageMenu';

export type ConfiguredLanguage = LanguageConfig['languages'][number];
export type ConfiguredGroup = LanguageConfig['groups'][number];
export type NewGroupId = () => string;

export const newGroupId: NewGroupId = () => `g_${Math.random().toString(36).slice(2, 10)}`;

/** The evaluators that a learner can select to run programs. */
export function runEvaluatorsOf(language: ILanguageDefinition) {
  return language.evaluators.filter(evaluator => !isToolEvaluator(evaluator));
}

export function pluginIdsOf(language: ILanguageDefinition): string[] {
  return [...new Set(language.evaluators.flatMap(evaluator => evaluator.plugin ?? []))];
}

export function toolName(plugins: Record<string, IPluginDefinition>, pluginId: string): string {
  return plugins[pluginId]?.tab?.label ?? plugins[pluginId]?.name ?? pluginId;
}

function newLanguage(language: ILanguageDefinition): ConfiguredLanguage {
  return {
    id: language.id,
    name: language.name,
    textbook: language.textbook !== undefined,
    evaluators: runEvaluatorsOf(language)
      .slice(0, 1)
      .map(({ id, name }) => ({ id, name })),
    tools: [],
  };
}

/** What a course without a configuration offers, written out so that it can be edited. */
export function configOfEverything(
  directory: readonly ILanguageDefinition[],
  plugins: Record<string, IPluginDefinition>,
  groupId: NewGroupId = newGroupId,
): LanguageConfig {
  return {
    version: 1,
    languages: directory.map(language => ({
      ...newLanguage(language),
      evaluators: runEvaluatorsOf(language).map(({ id, name }) => ({ id, name })),
      tools: pluginIdsOf(language).map(plugin => ({ plugin, name: toolName(plugins, plugin) })),
    })),
    groups: resolveLanguageMenu(directory).map(group => ({
      id: groupId(),
      name: group.name,
      languages: group.languages.map(language => language.id),
    })),
  };
}

/** Offers a language, in the group named after the first word of its name. */
export function addLanguage(
  config: LanguageConfig,
  language: ILanguageDefinition,
  groupId: NewGroupId = newGroupId,
): LanguageConfig {
  const family = language.name.split(' ')[0];
  const existing = config.groups.find(group => group.name === family);
  return {
    ...config,
    languages: [...config.languages, newLanguage(language)],
    groups: existing
      ? config.groups.map(group =>
          group === existing ? { ...group, languages: [...group.languages, language.id] } : group,
        )
      : [...config.groups, { id: groupId(), name: family, languages: [language.id] }],
  };
}

export function removeLanguage(config: LanguageConfig, languageId: string): LanguageConfig {
  return {
    ...config,
    languages: config.languages.filter(language => language.id !== languageId),
    groups: config.groups.map(group => ({
      ...group,
      languages: group.languages.filter(id => id !== languageId),
    })),
  };
}

export function updateLanguage(
  config: LanguageConfig,
  languageId: string,
  change: Partial<Omit<ConfiguredLanguage, 'id'>>,
): LanguageConfig {
  return {
    ...config,
    languages: config.languages.map(language =>
      language.id === languageId ? { ...language, ...change } : language,
    ),
  };
}

export function updateGroup(
  config: LanguageConfig,
  groupId: string,
  change: Partial<Omit<ConfiguredGroup, 'id'>>,
): LanguageConfig {
  return {
    ...config,
    groups: config.groups.map(group => (group.id === groupId ? { ...group, ...change } : group)),
  };
}

/** The list with the item at `index` moved by `offset`, or unchanged if that leaves the list. */
export function move<T>(list: T[], index: number, offset: -1 | 1): T[] {
  const target = index + offset;
  if (target < 0 || target >= list.length) {
    return list;
  }
  const result = [...list];
  [result[index], result[target]] = [result[target], result[index]];
  return result;
}

/** Why the backend would reject the configuration, in words for the admin. */
export function configProblems(config: LanguageConfig): string[] {
  const grouped = new Set(config.groups.flatMap(group => group.languages));
  const names = [
    ...config.groups,
    ...config.languages,
    ...config.languages.flatMap(language => [...language.evaluators, ...language.tools]),
  ].map(entry => entry.name);

  return [
    ...config.languages
      .filter(language => !grouped.has(language.id))
      .map(language => `${language.name} is in no menu group.`),
    ...config.languages
      .filter(language => language.evaluators.length === 0)
      .map(language => `${language.name} has no evaluator.`),
    ...config.groups
      .filter(group => group.languages.length === 0)
      .map(group => `The menu group ${group.name} is empty.`),
    ...(names.some(name => name.trim() === '' || name.length > 100)
      ? ['Every name needs 1 to 100 characters.']
      : []),
  ];
}
