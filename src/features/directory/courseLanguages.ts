import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';

import { isToolEvaluator } from '../conductor/toolEvaluators';
import type { LanguageConfig, LanguageMenuGroup } from './languageMenu';
import { programKey } from './programKey';
import type { ToolTab } from './toolTabs';

// What a course's configuration lets a user choose. It never limits what can run: an assessment or
// a share link may name a language, evaluator or tool that the course does not offer.

type Config = LanguageConfig | null | undefined;

const offered = (languageId: string | null | undefined, config: Config) =>
  config?.languages.find(language => language.id === languageId);

export const offersNoLanguage = (config: Config): boolean => config?.languages.length === 0;

export const offersLanguage = (languageId: string, config: Config): boolean =>
  !config || offered(languageId, config) !== undefined;

export const offersTextbook = (languageId: string, config: Config): boolean =>
  !config || offered(languageId, config)?.textbook === true;

/** Whether any language that the course offers comes with the textbook at `route`. */
export function offersTextbookAt(
  route: string,
  languages: readonly ILanguageDefinition[],
  config: Config,
): boolean {
  return (
    !config ||
    languages.some(
      language => language.textbook?.route === route && offersTextbook(language.id, config),
    )
  );
}

/** The evaluators to choose from, in the course's order and under its names. */
export function offeredEvaluators(
  language: ILanguageDefinition,
  config: Config,
): { id: string; name: string }[] {
  const selectable = language.evaluators.filter(evaluator => !isToolEvaluator(evaluator));
  const entry = offered(language.id, config);
  if (!entry) {
    return selectable;
  }
  const chosen = entry.evaluators.flatMap(({ id, name }) =>
    selectable.some(evaluator => evaluator.id === id) ? [{ id, name }] : [],
  );
  return chosen.length > 0 ? chosen : selectable;
}

/** The evaluator that the course starts a language with, if it says. */
export function courseEvaluatorId(
  languageId: string,
  languages: readonly ILanguageDefinition[],
  config: Config,
): string | undefined {
  const language = languages.find(({ id }) => id === languageId);
  return language && offered(languageId, config)
    ? offeredEvaluators(language, config)[0]?.id
    : undefined;
}

/** The tool tabs of a language that the course offers, in its order and under its names. */
export function offeredToolTabs(
  toolTabs: readonly ToolTab[],
  language: ILanguageDefinition | undefined,
  config: Config,
): ToolTab[] {
  const entry = offered(language?.id, config);
  if (!entry) {
    return [...toolTabs];
  }
  return entry.tools.flatMap(({ plugin, name }) =>
    toolTabs
      .filter(({ evaluatorId }) =>
        language?.evaluators.some(e => e.id === evaluatorId && e.plugin === plugin),
      )
      .map(({ tab, evaluatorId }) => ({ tab: { ...tab, label: name }, evaluatorId })),
  );
}

/**
 * A live tab as the course has it: left out if the course withdrew the tool, and under the course's
 * name if it gave one. Tabs that are not of the language's tools pass through.
 */
export function courseToolTab<T extends { id?: string; label: string }>(
  live: T,
  all: readonly ToolTab[],
  offered: readonly ToolTab[],
): T | undefined {
  const tool = all.find(({ tab }) => tab.id === live.id);
  if (!tool) {
    return live;
  }
  const chosen = offered.find(({ tab }) => tab.id === live.id);
  if (!chosen) {
    return undefined;
  }
  return chosen.tab.label === tool.tab.label ? live : { ...live, label: chosen.tab.label };
}

/**
 * What the language button says: the language, preceded by its group where the name does not give
 * it away, since each group keeps a program of its own.
 */
export function languageButtonName(
  groups: readonly LanguageMenuGroup[],
  chosenGroupId: string | null,
  languageId: string,
): string | undefined {
  const key = programKey(groups, chosenGroupId, languageId);
  const group = groups.find(({ id }) => id === key);
  const name = group?.languages.find(language => language.id === languageId)?.name;
  if (!group || name === undefined) {
    return undefined;
  }
  const isObvious = group.isPlain || groups.length === 1 || name.startsWith(group.name);
  return isObvious ? name : `${group.name} · ${name}`;
}
