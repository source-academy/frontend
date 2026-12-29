import { describe, expect, it } from 'vitest';

import type { LanguageMenuGroup } from './languageMenu';
import { programKey } from './programKey';

const group = (id: string, ...languageIds: string[]): LanguageMenuGroup => ({
  id,
  name: id,
  isPlain: false,
  languages: languageIds.map(languageId => ({ id: languageId, name: languageId })),
});

const groups = [group('python', 'python1', 'python4'), group('typed', 'python4')];

describe('programKey', () => {
  it('keeps the chosen group while it has the language', () => {
    expect(programKey(groups, 'typed', 'python4')).toBe('typed');
  });

  it('uses the first group with the language otherwise', () => {
    expect(programKey(groups, null, 'python4')).toBe('python');
    expect(programKey(groups, 'typed', 'python1')).toBe('python');
  });

  it('gives a language in no group a place of its own', () => {
    expect(programKey(groups, 'python', 'scheme')).toBe('language:scheme');
  });
});
