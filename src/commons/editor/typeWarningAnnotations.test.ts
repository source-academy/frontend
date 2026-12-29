import { describe, expect, test } from 'vitest';

import { typeWarningAnnotations, typeWarningRanges } from './typeWarningAnnotations';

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

  test('the prepend of the run is skipped, and its warnings are not shown', () => {
    const prepended = {
      source: 'a = 1\nb = 2\nx: int = "a"\n',
      warnings: [
        { message: 'in prepend', line: 2, column: 0, endLine: 2, endColumn: 1 },
        { message: 'in program', line: 3, column: 9, endLine: 3, endColumn: 12 },
      ],
    };
    expect(typeWarningAnnotations(prepended, 'x: int = "a"\n', 'a = 1\nb = 2')).toEqual([
      { row: 0, column: 9, text: 'in program', type: 'warning' },
    ]);
  });

  test('a prepend that the run did not have is no match', () => {
    const prepended = { source: 'a = 1\nx = 2\n', warnings: [] };
    expect(typeWarningAnnotations(prepended, 'x = 2\n')).toEqual([]);
    expect(typeWarningAnnotations(prepended, 'x = 2\n', 'a = 1')).toEqual([]);
  });

  test('deleting the first lines of the checked program shows none', () => {
    const checked = {
      source: 'x: str = "a"\nx + 1\n',
      warnings: [{ message: 'w', line: 2, column: 0, endLine: 2, endColumn: 5 }],
    };
    expect(typeWarningAnnotations(checked, 'x + 1\n')).toEqual([]);
  });

  test('the range of a warning is underlined, with rows and columns from 0', () => {
    expect(typeWarningRanges(published, 'x: int = "a"\nprint(x)\n')).toEqual([
      { startRow: 0, startColumn: 9, endRow: 0, endColumn: 12 },
    ]);
  });

  test('a finding over several lines keeps its end', () => {
    const several = {
      source: 'f(\n1)\n',
      warnings: [{ message: 'm', line: 1, column: 0, endLine: 2, endColumn: 2 }],
    };
    expect(typeWarningRanges(several, 'f(\n1)\n')).toEqual([
      { startRow: 0, startColumn: 0, endRow: 1, endColumn: 2 },
    ]);
  });

  test('a finding that covers nothing covers one character', () => {
    const empty = {
      source: 'x\n',
      warnings: [{ message: 'm', line: 1, column: 1, endLine: 1, endColumn: 1 }],
    };
    expect(typeWarningRanges(empty, 'x\n')).toEqual([
      { startRow: 0, startColumn: 1, endRow: 0, endColumn: 2 },
    ]);
  });

  test('the ranges of the prepend are skipped and the rest move up', () => {
    const prepended = {
      source: 'a = 1\nx: int = "a"\n',
      warnings: [
        { message: 'in prepend', line: 1, column: 0, endLine: 1, endColumn: 1 },
        { message: 'in program', line: 2, column: 9, endLine: 2, endColumn: 12 },
      ],
    };
    expect(typeWarningRanges(prepended, 'x: int = "a"\n', 'a = 1')).toEqual([
      { startRow: 0, startColumn: 9, endRow: 0, endColumn: 12 },
    ]);
  });

  test('an edit shows no ranges', () => {
    expect(typeWarningRanges(published, 'x = 1')).toEqual([]);
  });
});
