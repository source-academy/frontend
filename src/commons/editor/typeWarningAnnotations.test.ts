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

  test('a prepend that the editor does not show is skipped, and its warnings are not shown', () => {
    const prepended = {
      source: 'a = 1\nb = 2\nx: int = "a"\n',
      warnings: [
        { message: 'in prepend', line: 2, column: 0, endLine: 2, endColumn: 1 },
        { message: 'in program', line: 3, column: 9, endLine: 3, endColumn: 12 },
      ],
    };
    expect(typeWarningAnnotations(prepended, 'x: int = "a"\n')).toEqual([
      { row: 0, column: 9, text: 'in program', type: 'warning' },
    ]);
  });

  test('text that is only the end of a line of the checked program shows none', () => {
    expect(typeWarningAnnotations(published, '"a"\nprint(x)\n')).toEqual([]);
  });
});
