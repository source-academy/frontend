// Ace must initialize before its modules can be required.
import 'ace-builds/src-noconflict/ace';

import { act, renderHook } from '@testing-library/react';
import { require as acequire } from 'ace-builds';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { AnalysisProvider } from '../../features/conductor/analysisStore';
import useHover from './UseHover';

let provider: AnalysisProvider | undefined;
const analysis = {
  get current() {
    return provider;
  },
};
vi.mock('./useAnalysis', () => ({ useAnalysis: () => analysis }));

const hover = {
  range: { start: { line: 0, character: 0 }, end: { line: 0, character: 4 } },
  docHTML: '<h4>head(p)</h4><img src="x" onerror="alert(1)">',
};

const providerOf = (overrides: Partial<AnalysisProvider> = {}): AnalysisProvider => ({
  capabilities: { occurrences: false, definition: false, scope: false, hover: true },
  occurrences: vi.fn(async () => []),
  definition: vi.fn(async () => null),
  scope: vi.fn(async () => []),
  hover: vi.fn(async () => hover),
  ...overrides,
});

const pointerAt = (column: number) => ({ getDocumentPosition: () => ({ row: 0, column }) });

/** Ace's tooltip with the hook on it: `rest` is the pointer resting at a column. */
function setUp() {
  let ask!: (event: unknown) => Promise<void>;
  const { HoverTooltip } = acequire('ace/tooltip');
  const setDataProvider = vi
    .spyOn(HoverTooltip.prototype, 'setDataProvider')
    .mockImplementation((dataProvider: any) => {
      ask = dataProvider;
    });
  const show = vi.spyOn(HoverTooltip.prototype, 'showForRange').mockImplementation(() => {});
  const state = { value: 'head(xs);' };
  const editor = {
    session: {},
    getValue: () => state.value,
    on: vi.fn(),
    off: vi.fn(),
    renderer: { getMouseEventTarget: () => null },
  };
  renderHook(() => useHover({} as any, {} as any, { current: { editor } } as any));
  const tooltip = () => setDataProvider.mock.contexts[0] as any;
  const rest = (column: number) => {
    tooltip().lastEvent = pointerAt(column);
    return ask(tooltip().lastEvent);
  };
  return { state, show, rest, leave: () => (tooltip().lastEvent = null) };
}

beforeEach(() => {
  provider = providerOf();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('hover documentation', () => {
  test('shows the documentation that the evaluator gives, sanitised', async () => {
    const { show, rest } = setUp();
    await rest(1);

    expect(provider!.hover).toHaveBeenCalledWith('head(xs);', { line: 0, character: 1 });
    const node = show.mock.calls[0][2] as HTMLElement;
    expect(node.querySelector('h4')?.textContent).toBe('head(p)');
    expect(node.innerHTML).not.toContain('onerror');
  });

  test('asks nothing of an evaluator that does not answer hover', async () => {
    provider = providerOf({
      capabilities: { occurrences: true, definition: true, scope: true, hover: false },
    });
    const { show, rest } = setUp();
    await rest(1);

    expect(provider.hover).not.toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
  });

  test.each([
    ['the pointer has left the editor', (ui: ReturnType<typeof setUp>) => ui.leave()],
    ['the code has changed', (ui: ReturnType<typeof setUp>) => (ui.state.value = 'tail(xs);')],
    ['another evaluator is selected', () => (provider = providerOf())],
  ])('drops an answer if %s by the time it comes', async (_, change) => {
    const ui = setUp();
    const asked = ui.rest(1);
    change(ui);
    await asked;

    expect(ui.show).not.toHaveBeenCalled();
  });
});

describe('in an Ace editor', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('shows the documentation when the pointer rests on a name', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    const editor = acequire('ace/ace').edit(container);
    editor.setValue('head(xs);', -1);
    const { unmount } = renderHook(() =>
      useHover({} as any, {} as any, { current: { editor } } as any),
    );

    // jsdom has no layout, so the event says itself which character it is over.
    editor._emit('mousemove', { ...pointerAt(1), editor, clientX: 0, clientY: 0 });
    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(document.body.querySelector('.ace_tooltip h4')?.textContent).toBe('head(p)');

    unmount();
    expect(document.body.querySelector('.ace_tooltip h4')).toBeNull();
    editor.destroy();
    container.remove();
  });
});
