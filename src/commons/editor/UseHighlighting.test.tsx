import type { AnalysisRange } from '@sourceacademy/common-autocomplete';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { AnalysisProvider } from '../../features/conductor/analysisStore';
import useHighlighting from './UseHighlighting';

let provider: AnalysisProvider | undefined;
vi.mock('./useAnalysis', async importOriginal => ({
  ...(await importOriginal<typeof import('./useAnalysis')>()),
  // A ref that always reads the current provider, as the real one does.
  useAnalysis: () => ({
    get current() {
      return provider;
    },
  }),
}));
vi.mock('../../features/directory/useLanguageDocumentation', () => ({
  useLanguageDocumentation: () => ({ languageDocsUrl: 'https://docs.example/' }),
}));

const range = (line: number, from: number, to: number): AnalysisRange => ({
  start: { line, character: from },
  end: { line, character: to },
});

/** A promise that the test settles when it chooses: when the evaluator's answer comes. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => (resolve = r));
  return { promise, resolve };
}

const providerOf = (overrides: Partial<AnalysisProvider> = {}): AnalysisProvider => ({
  capabilities: { occurrences: true, definition: true, scope: true, hover: false },
  occurrences: vi.fn(async () => []),
  definition: vi.fn(async () => null),
  scope: vi.fn(async () => []),
  hover: vi.fn(async () => null),
  ...overrides,
});

/** The parts of Ace's editor that the hooks use. */
function fakeAce(
  value = 'const x = 1;\nx;',
  cursor = { row: 1, column: 0 },
  token: unknown = null,
) {
  const state = { value, cursor };
  let markerId = 0;
  const session = {
    getValue: () => state.value,
    getTokenAt: vi.fn(() => token),
    addMarker: vi.fn((_range: unknown, _className: string, _type: string) => ++markerId),
    removeMarker: vi.fn(),
    bgTokenizer: {},
  };
  const selection = { clearSelection: vi.fn(), addRange: vi.fn() };
  const editor = {
    getValue: () => state.value,
    getCursorPosition: () => state.cursor,
    session,
    selection,
    getSelection: () => selection,
    moveCursorToPosition: vi.fn(),
    renderer: { showCursor: vi.fn(), scrollCursorIntoView: vi.fn() },
  };
  return { state, editor, session, selection, ref: { current: { editor } } };
}

function useHook(hook: any, ref: unknown) {
  const { editorProps = {}, keyBindings = {} } = hook(Object.freeze({}), Object.freeze({}), ref);
  return { outProps: editorProps, keyBindings };
}

beforeEach(() => {
  provider = undefined;
});

describe('variable highlighting', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  /** The cursor moves: Ace tells the hook, which asks the evaluator after a moment. */
  async function moveCursorAndWait(outProps: any) {
    outProps.onCursorChange();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });
  }

  test('marks every occurrence that the evaluator names', async () => {
    provider = providerOf({
      occurrences: vi.fn(async () => [range(0, 6, 7), range(1, 0, 1)]),
    });
    const ace = fakeAce();
    const { outProps } = renderHook(() => useHook(useHighlighting, ace.ref)).result.current;

    await moveCursorAndWait(outProps);

    expect(provider.occurrences).toHaveBeenCalledWith('const x = 1;\nx;', {
      line: 1,
      character: 0,
    });
    expect(ace.session.addMarker).toHaveBeenCalledTimes(2);
    expect(ace.session.addMarker.mock.calls.map(call => call[1])).toEqual([
      'ace_variable_highlighting',
      'ace_variable_highlighting',
    ]);
  });

  test('replaces the markers of the previous cursor position', async () => {
    provider = providerOf({ occurrences: vi.fn(async () => [range(0, 6, 7)]) });
    const ace = fakeAce();
    const { outProps } = renderHook(() => useHook(useHighlighting, ace.ref)).result.current;

    await moveCursorAndWait(outProps);
    await moveCursorAndWait(outProps);

    expect(ace.session.removeMarker).toHaveBeenCalledWith(1);
    expect(ace.session.addMarker).toHaveBeenCalledTimes(2);
  });

  test('drops an answer that a later request has overtaken', async () => {
    const slow = deferred<AnalysisRange[]>();
    const fast = deferred<AnalysisRange[]>();
    const answers = [slow, fast];
    provider = providerOf({ occurrences: vi.fn(() => answers.shift()!.promise) });
    const ace = fakeAce();
    const { outProps } = renderHook(() => useHook(useHighlighting, ace.ref)).result.current;

    outProps.onCursorChange();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });
    outProps.onCursorChange();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });
    // The answers come in the opposite order.
    await act(async () => {
      fast.resolve([range(1, 0, 1)]);
      slow.resolve([range(0, 6, 7)]);
    });

    expect(ace.session.addMarker).toHaveBeenCalledTimes(1);
    expect(ace.session.addMarker.mock.calls[0][0]).toMatchObject({
      start: { row: 1, column: 0 },
    });
  });

  test('asks nothing of an evaluator that offers no analysis', async () => {
    const ace = fakeAce();
    const { outProps } = renderHook(() => useHook(useHighlighting, ace.ref)).result.current;

    await moveCursorAndWait(outProps);

    expect(ace.session.addMarker).not.toHaveBeenCalled();
  });

  test('does not restore the markers of an answer that comes after another evaluator was selected', async () => {
    const answer = deferred<AnalysisRange[]>();
    provider = providerOf({ occurrences: vi.fn(() => answer.promise) });
    const ace = fakeAce();
    const { outProps } = renderHook(() => useHook(useHighlighting, ace.ref)).result.current;

    outProps.onCursorChange();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });
    // The evaluator that was asked is no longer the selected one.
    provider = undefined;
    await act(async () => {
      answer.resolve([range(0, 6, 7)]);
    });

    expect(ace.session.addMarker).not.toHaveBeenCalled();
  });

  test('removes the markers when the evaluator says that it no longer provides the occurrences', async () => {
    provider = providerOf({ occurrences: vi.fn(async () => [range(0, 6, 7)]) });
    const ace = fakeAce();
    const hook = renderHook(() => useHook(useHighlighting, ace.ref));
    await moveCursorAndWait(hook.result.current.outProps);
    expect(ace.session.addMarker).toHaveBeenCalledTimes(1);
    expect(ace.session.removeMarker).not.toHaveBeenCalled();

    // The provider is still there, with one analysis less.
    provider = providerOf({
      capabilities: { occurrences: false, definition: true, scope: true, hover: false },
    });
    hook.rerender();

    expect(ace.session.removeMarker).toHaveBeenCalledWith(1);
  });
});
