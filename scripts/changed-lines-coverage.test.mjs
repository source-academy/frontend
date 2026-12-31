import { expect, test } from 'vitest';

import { parseDiff, parseLcov, summarize, toRanges } from './changed-lines-coverage.mjs';

const diff = [
  'diff --git a/src/a.ts b/src/a.ts',
  '--- a/src/a.ts',
  '+++ b/src/a.ts',
  '@@ -1 +1,2 @@ context',
  '@@ -9,2 +10,0 @@',
  '@@ -20 +21 @@',
  '+++ counter;',
  '@@ -30 +31 @@',
  'diff --git a/src/gone.ts b/src/gone.ts',
  '--- a/src/gone.ts',
  '+++ /dev/null',
  '@@ -1,3 +0,0 @@',
].join('\n');

test('reads the added and edited lines, and nothing of deletions', () => {
  expect(parseDiff(diff)).toEqual(new Map([['src/a.ts', [1, 2, 21, 31]]]));
});

test('counts only executable lines of reported files', () => {
  const coverage = parseLcov('SF:src/a.ts\nDA:1,3\nDA:2,0\nend_of_record\n');
  const changed = new Map([
    ['src/a.ts', [1, 2, 3]],
    ['src/a.test.ts', [1]],
  ]);
  expect(summarize(changed, coverage)).toMatchObject({
    total: 2,
    covered: 1,
    untested: [{ file: 'src/a.ts', lines: [2] }],
  });
});

test.each([
  { lines: 19, hit: 0, failed: false },
  { lines: 20, hit: 9, failed: true },
  { lines: 20, hit: 10, failed: false },
])('$hit of $lines lines tested fails: $failed', ({ lines, hit, failed }) => {
  const numbers = Array.from({ length: lines }, (_, i) => i + 1);
  const coverage = new Map([['src/a.ts', new Map(numbers.map(n => [n, n <= hit ? 1 : 0]))]]);
  expect(summarize(new Map([['src/a.ts', numbers]]), coverage).failed).toBe(failed);
});

test('joins adjacent lines into ranges', () => {
  expect(toRanges([1, 2, 3, 7, 9, 10])).toBe('1-3, 7, 9-10');
});
