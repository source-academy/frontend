import { renderHook } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import type { TypeWarnings } from '../../features/conductor/typeWarningsStore';
import useTypeWarningsInEditor from './UseTypeWarnings';

let published: TypeWarnings | undefined;
let prepend = '';
vi.mock('../../features/conductor/typeWarningsStore', () => ({
  useTypeWarnings: () => published,
  getRunPrepend: () => prepend,
}));
vi.mock('./useActiveAceMode', () => ({ useActiveEvaluatorPath: () => 'evaluator' }));

type Session = { text: string; annotations: unknown[]; markers: Map<number, unknown> };
function fakeEditor(initial: string) {
  const handlers = new Map<string, Set<() => void>>();
  const editor = {
    session: { text: initial, annotations: [], markers: new Map() } as Session &
      Record<string, unknown>,
    on: (event: string, handler: () => void) => {
      handlers.set(event, (handlers.get(event) ?? new Set()).add(handler));
    },
    off: (event: string, handler: () => void) => handlers.get(event)?.delete(handler),
    emit: (event: string) => handlers.get(event)?.forEach(handler => handler()),
  };
  Object.assign(editor.session, {
    getValue: () => editor.session.text,
    setAnnotations: (annotations: unknown[]) => {
      editor.session.annotations = annotations;
    },
    clearAnnotations: () => {
      editor.session.annotations = [];
    },
  });
  const { session } = editor;
  let nextMarker = 1;
  Object.assign(session, {
    addMarker: (range: unknown) => {
      session.markers.set(nextMarker, range);
      return nextMarker++;
    },
    removeMarker: (id: number) => session.markers.delete(id),
  });
  return editor;
}
const warning = { message: 'w', line: 1, column: 0, endLine: 1, endColumn: 1 };
const run = (editor: ReturnType<typeof fakeEditor>) =>
  renderHook(() =>
    useTypeWarningsInEditor({} as never, {} as never, { current: { editor } } as never),
  );

describe('useTypeWarningsInEditor', () => {
  test('shows the warnings of the program that the editor holds', () => {
    published = { source: 'x = 1\n', warnings: [warning] };
    const editor = fakeEditor('x = 1\n');
    run(editor);
    expect(editor.session.annotations).toHaveLength(1);
  });

  test('switching to a file with other text takes them away, and back brings them back', () => {
    published = { source: 'x = 1\n', warnings: [warning] };
    const editor = fakeEditor('x = 1\n');
    run(editor);
    const first = editor.session;
    editor.session = Object.assign(fakeEditor('y = 2\n').session);
    editor.emit('changeSession');
    expect(editor.session.annotations).toEqual([]);
    editor.session = first;
    editor.emit('changeSession');
    expect(editor.session.annotations).toHaveLength(1);
  });

  test('two files with the same text both show them', () => {
    published = { source: 'x = 1\n', warnings: [warning] };
    const editor = fakeEditor('x = 1\n');
    run(editor);
    editor.session = fakeEditor('x = 1\n').session;
    editor.emit('changeSession');
    expect(editor.session.annotations).toHaveLength(1);
  });

  test('an edit takes them away', () => {
    published = { source: 'x = 1\n', warnings: [warning] };
    const editor = fakeEditor('x = 1\n');
    run(editor);
    editor.session.text = 'x = 12\n';
    editor.emit('change');
    expect(editor.session.annotations).toEqual([]);
  });

  test('the prepend of the run is skipped', () => {
    prepend = 'a = 1';
    published = {
      source: 'a = 1\nx = 1\n',
      warnings: [{ ...warning, line: 2 }],
    };
    const editor = fakeEditor('x = 1\n');
    run(editor);
    expect(editor.session.annotations).toMatchObject([{ row: 0 }]);
    prepend = '';
  });

  test('underlines the range of each warning, and an edit takes them away', () => {
    published = {
      source: 'x = 1\n',
      warnings: [{ message: 'w', line: 1, column: 2, endLine: 1, endColumn: 5 }],
    };
    const editor = fakeEditor('x = 1\n');
    run(editor);
    expect([...editor.session.markers.values()]).toMatchObject([
      { start: { row: 0, column: 2 }, end: { row: 0, column: 5 } },
    ]);
    editor.session.text = 'x = 12\n';
    editor.emit('change');
    expect(editor.session.markers.size).toBe(0);
  });

  test('the underlines of a session that is no longer shown are removed from it', () => {
    published = { source: 'x = 1\n', warnings: [warning] };
    const editor = fakeEditor('x = 1\n');
    run(editor);
    const first = editor.session;
    editor.session = fakeEditor('y = 2\n').session;
    editor.emit('changeSession');
    expect(first.markers.size).toBe(0);
    expect(editor.session.markers.size).toBe(0);
  });

  test('the underlines are removed when the hook goes', () => {
    published = { source: 'x = 1\n', warnings: [warning] };
    const editor = fakeEditor('x = 1\n');
    run(editor).unmount();
    expect(editor.session.markers.size).toBe(0);
  });
});
