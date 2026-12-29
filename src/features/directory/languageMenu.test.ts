import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import { describe, expect, it } from 'vitest';

import { type LanguageConfig, resolveLanguageMenu } from './languageMenu';

const language = (id: string, name: string) =>
  ({ id, name, evaluators: [] }) as unknown as ILanguageDefinition;

const directory = [
  language('python1', 'Python §1'),
  language('python4Typed', 'Python §4 Typed'),
  language('javascript1', 'JavaScript §1'),
  language('scheme', 'Scheme'),
  language('pythonFull', 'Python'),
];

const offered = (id: string, name: string) => ({
  id,
  name,
  textbook: false,
  evaluators: [],
  tools: [],
});

const config = (
  languages: LanguageConfig['languages'],
  groups: LanguageConfig['groups'],
): LanguageConfig => ({ version: 1, languages, groups });

describe('resolveLanguageMenu', () => {
  it('groups by the first word of the name without a configuration', () => {
    expect(resolveLanguageMenu(directory, null)).toEqual([
      {
        id: 'default:Python',
        name: 'Python',
        isPlain: false,
        languages: [
          { id: 'python1', name: 'Python §1' },
          { id: 'python4Typed', name: 'Python §4 Typed' },
          { id: 'pythonFull', name: 'Python' },
        ],
      },
      {
        id: 'default:JavaScript',
        name: 'JavaScript',
        isPlain: true,
        languages: [{ id: 'javascript1', name: 'JavaScript §1' }],
      },
      {
        id: 'default:Scheme',
        name: 'Scheme',
        isPlain: true,
        languages: [{ id: 'scheme', name: 'Scheme' }],
      },
    ]);
  });

  it('uses the configured groups, names and order, with a language in several groups', () => {
    const menu = resolveLanguageMenu(
      directory,
      config(
        [offered('python1', 'Beginner'), offered('python4Typed', 'Typed Python')],
        [
          { id: 'g1', name: 'Typed', languages: ['python4Typed'] },
          { id: 'g2', name: 'All', languages: ['python4Typed', 'python1'] },
        ],
      ),
    );

    expect(menu).toEqual([
      {
        id: 'g1',
        name: 'Typed',
        isPlain: false,
        languages: [{ id: 'python4Typed', name: 'Typed Python' }],
      },
      {
        id: 'g2',
        name: 'All',
        isPlain: false,
        languages: [
          { id: 'python4Typed', name: 'Typed Python' },
          { id: 'python1', name: 'Beginner' },
        ],
      },
    ]);
  });

  it('leaves out languages that the directory does not have, and groups left empty', () => {
    const menu = resolveLanguageMenu(
      directory,
      config([offered('gone', 'Gone')], [{ id: 'g1', name: 'Old', languages: ['gone'] }]),
    );

    expect(menu).toEqual([]);
  });

  it('offers nothing for an empty configuration', () => {
    expect(resolveLanguageMenu(directory, config([], []))).toEqual([]);
  });
});
