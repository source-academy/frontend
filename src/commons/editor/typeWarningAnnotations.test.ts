import { describe, expect, test } from 'vitest';

import { typeWarningAnnotations } from './typeWarningAnnotations';

const published = {
  source: 'x: int = "a"\nprint(x)\n',
  warnings: [
    { message: 'Type warning: bad', line: 1, column: 9, endLine: 1, endColumn: 12, rule: 'r' },
  ],
};

describe('typeWarningAnnotations', () => {
  test('a warning is a gutter warning on its row, while the editor holds the checked program', () => {
    expect(typeWarningAnnotations(published, 'x: int = "a"\nprint(x)\n')).toEqual([
      { row: 0, column: 9, text: 'Type warning: bad', type: 'warning' },
    ]);
  });

  test('a trailing newline is not a difference', () => {
    expect(typeWarningAnnotations(published, 'x: int = "a"\nprint(x)')).toHaveLength(1);
  });

  test('an edit, or another file, shows none', () => {
    expect(typeWarningAnnotations(published, 'x: int = "ab"\nprint(x)\n')).toEqual([]);
    expect(typeWarningAnnotations(published, '')).toEqual([]);
  });

  test('nothing published shows none', () => {
    expect(typeWarningAnnotations(undefined, 'x = 1')).toEqual([]);
  });
});
