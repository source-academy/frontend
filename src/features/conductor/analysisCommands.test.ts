import { describe, expect, test, vi } from 'vitest';

import { createAnalysisCommandsProvider } from './analysisCommands';
import type { AnalysisProvider } from './analysisStore';

const range = (line: number, from: number, to: number) => ({
  start: { line, character: from },
  end: { line, character: to },
});
const cursor = { line: 1, character: 0 };

const analysisOf = (overrides: Partial<AnalysisProvider> = {}): AnalysisProvider => ({
  capabilities: { occurrences: true, definition: true, scope: true },
  occurrences: vi.fn(async () => []),
  definition: vi.fn(async () => null),
  scope: vi.fn(async () => []),
  ...overrides,
});

describe('the commands of an evaluator that answers the analysis requests', () => {
  test('are one for each analysis that it provides, with the keys of today', () => {
    const provider = createAnalysisCommandsProvider(
      analysisOf({ capabilities: { occurrences: true, definition: false, scope: true } }),
      () => undefined,
    );
    expect(provider.commands.map(({ id, keys }) => [id, keys])).toEqual([
      ['modify-occurrences', ['Mod-M']],
      ['highlight-scope', ['Mod-Shift-H']],
    ]);
  });

  test('bring moves the cursor to the declaration', async () => {
    const provider = createAnalysisCommandsProvider(
      analysisOf({ definition: vi.fn(async () => range(0, 6, 7)) }),
      () => 'https://docs.example/',
    );
    await expect(provider.run('bring-to-declaration', 'code', cursor, null)).resolves.toEqual([
      { type: 'moveCursor', position: { line: 0, character: 6 } },
    ]);
  });

  test('bring opens the documentation if there is no declaration, and nothing if there is no page', async () => {
    const withPage = createAnalysisCommandsProvider(analysisOf(), () => 'https://docs.example/x');
    await expect(withPage.run('bring-to-declaration', 'code', cursor, null)).resolves.toEqual([
      { type: 'openUrl', url: 'https://docs.example/x' },
    ]);
    const without = createAnalysisCommandsProvider(analysisOf(), () => undefined);
    await expect(without.run('bring-to-declaration', 'code', cursor, null)).resolves.toEqual([]);
  });

  test('only bring may open a page, and only where there is one', () => {
    const provider = createAnalysisCommandsProvider(analysisOf(), position =>
      position.line === 1 ? 'https://docs.example/' : undefined,
    );
    expect(provider.mayOpenPage?.('bring-to-declaration', cursor)).toBe(true);
    expect(provider.mayOpenPage?.('bring-to-declaration', { line: 0, character: 0 })).toBe(false);
    expect(provider.mayOpenPage?.('modify-occurrences', cursor)).toBe(false);
  });

  test('modify selects the occurrences, and highlight marks the scope', async () => {
    const provider = createAnalysisCommandsProvider(
      analysisOf({
        occurrences: vi.fn(async () => [range(0, 6, 7), range(1, 0, 1)]),
        scope: vi.fn(async () => [range(0, 0, 5)]),
      }),
      () => undefined,
    );
    await expect(provider.run('modify-occurrences', 'code', cursor, null)).resolves.toEqual([
      { type: 'select', ranges: [range(0, 6, 7), range(1, 0, 1)] },
    ]);
    await expect(provider.run('highlight-scope', 'code', cursor, null)).resolves.toEqual([
      { type: 'highlight', ranges: [range(0, 0, 5)] },
    ]);
  });

  test('a command that is not one of them is refused', async () => {
    const provider = createAnalysisCommandsProvider(analysisOf(), () => undefined);
    await expect(provider.run('whisper', 'code', cursor, null)).rejects.toThrow(
      'The command "whisper" is not offered.',
    );
  });
});
