// Fails when most of the lines that a change adds or edits are not run by any test.
// Usage: node scripts/changed-lines-coverage.mjs <base ref>, after a coverage run.

import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIN_PERCENT = 50;
// Below this, one or two untested lines of a small fix would decide the result
const MIN_LINES = 20;

/** Line numbers on the new side of `git diff --unified=0`, by file. */
export function parseDiff(diff) {
  const changed = new Map();
  let file;
  // An added line that starts with "++ " looks like a file header inside a hunk
  let inHeader = false;
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) {
      inHeader = true;
    } else if (line.startsWith('@@')) {
      inHeader = false;
    }
    if (inHeader && line.startsWith('+++ ')) {
      file = line.startsWith('+++ b/') ? line.slice('+++ b/'.length) : undefined;
      continue;
    }
    const hunk = file && /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk) {
      const start = Number(hunk[1]);
      const lines = changed.get(file) ?? [];
      for (let i = 0; i < Number(hunk[2] ?? 1); i++) {
        lines.push(start + i);
      }
      changed.set(file, lines);
    }
  }
  return changed;
}

/** Hit count of each executable line, by file. */
export function parseLcov(lcov) {
  const files = new Map();
  let hits;
  for (const line of lcov.split('\n')) {
    if (line.startsWith('SF:')) {
      hits = new Map();
      files.set(line.slice(3).replaceAll('\\', '/'), hits);
    } else if (line.startsWith('DA:')) {
      const [number, count] = line.slice(3).split(',').map(Number);
      hits.set(number, count);
    }
  }
  return files;
}

/** Changed lines that are not executable, or in files outside the report, do not count. */
export function summarize(changed, coverage) {
  let total = 0;
  let covered = 0;
  const untested = [];
  for (const [file, lines] of changed) {
    const hits = coverage.get(file);
    if (!hits) {
      continue;
    }
    const executable = lines.filter(line => hits.has(line));
    const missed = executable.filter(line => hits.get(line) === 0);
    total += executable.length;
    covered += executable.length - missed.length;
    if (missed.length > 0) {
      untested.push({ file, lines: missed });
    }
  }
  const percent = total === 0 ? 100 : (100 * covered) / total;
  const failed = total >= MIN_LINES && percent < MIN_PERCENT;
  return { total, covered, percent, failed, untested };
}

export function toRanges(lines) {
  const ranges = [];
  for (const line of lines) {
    const last = ranges.at(-1);
    if (last && line === last[1] + 1) {
      last[1] = line;
    } else {
      ranges.push([line, line]);
    }
  }
  return ranges.map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`)).join(', ');
}

function report({ total, covered, percent, failed, untested }) {
  const rows = untested.map(({ file, lines }) => `| \`${file}\` | ${toRanges(lines)} |`);
  return [
    '## Test coverage of changed lines',
    '',
    `${covered} of ${total} changed executable lines are run by tests (${percent.toFixed(1)}%).`,
    failed
      ? `**Failed:** at least ${MIN_PERCENT}% is required from ${MIN_LINES} lines upwards.`
      : 'Passed.',
    ...(rows.length > 0 ? ['', '| File | Untested lines |', '| --- | --- |', ...rows] : []),
    '',
  ].join('\n');
}

function main(base) {
  if (!base) {
    throw new Error('Usage: node scripts/changed-lines-coverage.mjs <base ref>');
  }
  const diff = execFileSync(
    'git',
    [
      '-c',
      'core.quotePath=false',
      'diff',
      '--unified=0',
      '--no-color',
      '--no-ext-diff',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      `${base}...HEAD`,
      '--',
      'src',
    ],
    { encoding: 'utf8', maxBuffer: 1024 ** 3 },
  );
  const result = summarize(parseDiff(diff), parseLcov(readFileSync('coverage/lcov.info', 'utf8')));
  const text = report(result);
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  }
  if (result.failed) {
    console.log(
      `::error::Only ${result.percent.toFixed(1)}% of the changed lines are run by tests. See the job summary.`,
    );
    process.exitCode = 1;
  }
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main(process.argv[2]);
}
