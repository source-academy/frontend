import type {
  ILanguageDefinition,
  IPluginDefinition,
} from '@sourceacademy/language-directory/dist/types';
import type { LanguageConfig } from 'src/features/directory/languageMenu';
import { describe, expect, it } from 'vitest';

import {
  addLanguage,
  configOfEverything,
  configProblems,
  move,
  removeLanguage,
  updateGroup,
} from './languageConfigEditing';

const python4 = {
  id: 'python4',
  name: 'Python §4',
  textbook: { url: 'u', name: 'SICPy', route: '/sicpy' },
  evaluators: [
    { id: 'py2js', name: 'py2js' },
    { id: 'wasm', name: 'WASM' },
    { id: 'cse', name: 'CSE', plugin: 'cse-machine' },
    { id: 'ev3', name: 'EV3', capabilities: ['ev3'] },
  ],
} as unknown as ILanguageDefinition;
const scheme = {
  id: 'scheme',
  name: 'Scheme',
  evaluators: [{ id: 'schemeDefault', name: 'Default' }],
} as unknown as ILanguageDefinition;

const plugins = {
  'cse-machine': { id: 'cse-machine', name: 'cse', tab: { label: 'CSE Machine' } },
} as unknown as Record<string, IPluginDefinition>;

const empty: LanguageConfig = { version: 1, languages: [], groups: [] };

let count = 0;
const groupId = () => `g${++count}`;

describe('languageConfigEditing', () => {
  it('writes out everything that the directory offers, with valid group ids', () => {
    const config = configOfEverything([python4, scheme], plugins, groupId);

    expect(config.languages[0]).toEqual({
      id: 'python4',
      name: 'Python §4',
      textbook: true,
      evaluators: [
        { id: 'py2js', name: 'py2js' },
        { id: 'wasm', name: 'WASM' },
      ],
      tools: [{ plugin: 'cse-machine', name: 'CSE Machine' }],
    });
    expect(config.groups.map(group => [group.name, group.languages])).toEqual([
      ['Python', ['python4']],
      ['Scheme', ['scheme']],
    ]);
    expect(config.groups.every(group => /^[A-Za-z0-9_-]+$/.test(group.id))).toBe(true);
    expect(configProblems(config)).toEqual([]);
  });

  it('adds a language with its first evaluator, in the group of its family', () => {
    const one = addLanguage(empty, python4, groupId);
    expect(one.languages[0].evaluators).toEqual([{ id: 'py2js', name: 'py2js' }]);
    expect(one.languages[0].tools).toEqual([]);

    const two = addLanguage(one, { ...python4, id: 'python3', name: 'Python §3' }, groupId);
    expect(two.groups).toHaveLength(1);
    expect(two.groups[0].languages).toEqual(['python4', 'python3']);
  });

  it('removes a language from the groups too, and reports the empty group', () => {
    const config = removeLanguage(addLanguage(empty, scheme, groupId), 'scheme');

    expect(config.languages).toEqual([]);
    expect(configProblems(config)).toEqual(['The menu group Scheme is empty.']);
  });

  it('reports a language that is in no group, and a blank name', () => {
    const config = addLanguage(empty, scheme, groupId);
    const changed = updateGroup(config, config.groups[0].id, { languages: [], name: ' ' });

    expect(configProblems(changed)).toEqual([
      'Scheme is in no menu group.',
      'The menu group   is empty.',
      'Every name needs 1 to 100 characters.',
    ]);
  });

  it('moves an item, but not out of the list', () => {
    expect(move([1, 2, 3], 1, -1)).toEqual([2, 1, 3]);
    expect(move([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
  });
});
