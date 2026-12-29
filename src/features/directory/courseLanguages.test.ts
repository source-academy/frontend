import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import { describe, expect, it } from 'vitest';

import {
  courseEvaluatorId,
  courseToolTab,
  languageButtonName,
  offeredEvaluators,
  offeredToolTabs,
  offersTextbook,
  offersTextbookAt,
} from './courseLanguages';
import { type LanguageConfig, resolveLanguageMenu } from './languageMenu';

const python4 = {
  id: 'python4',
  name: 'Python §4',
  textbook: { route: '/sicpy', name: 'SICPy' },
  evaluators: [
    { id: 'py2js', name: 'py2js' },
    { id: 'wasm', name: 'WASM' },
    { id: 'cse', name: 'CSE', plugin: 'cse-machine' },
    { id: 'step', name: 'Step', plugin: 'stepper' },
  ],
} as unknown as ILanguageDefinition;

const config: LanguageConfig = {
  version: 1,
  languages: [
    {
      id: 'python4',
      name: 'Python',
      textbook: false,
      evaluators: [
        { id: 'wasm', name: 'Fast' },
        { id: 'gone', name: 'Removed from the directory' },
      ],
      tools: [{ plugin: 'stepper', name: 'Steps' }],
    },
  ],
  groups: [
    { id: 'g_typed', name: 'Typed', languages: ['python4'] },
    { id: 'g_py', name: 'Python', languages: ['python4'] },
  ],
};

const toolTabs = ['cse', 'step'].map(evaluatorId => ({
  evaluatorId,
  tab: { id: evaluatorId, label: evaluatorId } as any,
}));

describe('courseLanguages', () => {
  it('offers the chosen evaluators under their names, and all of them otherwise', () => {
    expect(offeredEvaluators(python4, config)).toEqual([{ id: 'wasm', name: 'Fast' }]);
    expect(offeredEvaluators(python4, null).map(e => e.id)).toEqual(['py2js', 'wasm']);
    expect(courseEvaluatorId('python4', [python4], config)).toBe('wasm');
    expect(courseEvaluatorId('python4', [python4], null)).toBeUndefined();
  });

  it('offers the chosen tools under their names', () => {
    expect(offeredToolTabs(toolTabs, python4, config).map(t => t.tab.label)).toEqual(['Steps']);
    expect(offeredToolTabs(toolTabs, python4, undefined)).toEqual(toolTabs);
  });

  it('applies the choice of tools to live tabs', () => {
    const offered = offeredToolTabs(toolTabs, python4, config);
    const live = (id: string) => courseToolTab({ id, label: 'live' }, toolTabs, offered);

    expect(live('step')?.label).toBe('Steps');
    expect(live('cse')).toBeUndefined();
    expect(live('module')?.label).toBe('live');
  });

  it('offers a textbook only where the course says so', () => {
    expect(offersTextbook('python4', config)).toBe(false);
    expect(offersTextbookAt('/sicpy', [python4], config)).toBe(false);
    expect(offersTextbookAt('/sicpy', [python4], null)).toBe(true);
  });

  it('names the group on the button where the language name does not', () => {
    const groups = resolveLanguageMenu([python4], config);
    expect(languageButtonName(groups, 'g_typed', 'python4')).toBe('Typed · Python');
    expect(languageButtonName(groups, 'g_py', 'python4')).toBe('Python');
  });

  it('shows a group that only repeats its language as that language', () => {
    const groups = [{ id: 'g', name: 'Python', languages: ['python4'] }];
    expect(resolveLanguageMenu([python4], { ...config, groups })[0].isPlain).toBe(true);
    expect(resolveLanguageMenu([python4], config)[0].isPlain).toBe(false);
  });
});
