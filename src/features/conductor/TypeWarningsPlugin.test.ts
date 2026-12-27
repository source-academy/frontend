import type { ITabService } from '@sourceacademy/common-tabs';
import type { TypeCheckRequest, TypeWarningsMessage } from '@sourceacademy/common-type-warnings';
import type { IChannel, IConduit } from '@sourceacademy/conductor/conduit';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { associateAutocompleteEvaluator } from './autocompleteModeStore';
import { registry } from './Registry';
import TypeWarningsPlugin from './TypeWarningsPlugin';
import { requestTypeCheck, useTypeWarnings } from './typeWarningsStore';

function setup(evaluatorPath: string) {
  const tabService = {} as ITabService;
  associateAutocompleteEvaluator(tabService, evaluatorPath);
  let deliver: (message: unknown) => void = () => {};
  const sent: unknown[] = [];
  const channel = {
    send: (message: unknown) => sent.push(message),
    subscribe: (handler: (message: unknown) => void) => {
      deliver = handler;
    },
  } as unknown as IChannel<TypeWarningsMessage | TypeCheckRequest>;
  const plugin = new TypeWarningsPlugin({} as IConduit, [channel], tabService);
  return { plugin, sent, deliver: (message: unknown) => deliver(message) };
}

const warning = { message: 'Type warning: x', line: 1, column: 0, endLine: 1, endColumn: 1 };

describe('TypeWarningsPlugin', () => {
  test('is a built-in web plugin that the runner can ask for by its id', () => {
    const { plugin } = setup('plugin/registry');
    expect(registry.get(plugin.id)).toBe(TypeWarningsPlugin);
    expect(plugin.id).toBe('__type_warnings_plugin_web');
  });

  test('publishes the warnings that the runner sends', () => {
    const { deliver } = setup('plugin/a');
    const { result } = renderHook(() => useTypeWarnings('plugin/a'));
    act(() => deliver({ type: 'warnings', source: 'x = 1', warnings: [warning] }));
    expect(result.current).toEqual({ source: 'x = 1', warnings: [warning] });
    act(() => deliver({ type: 'warnings', source: 'x = 2', warnings: [] }));
    expect(result.current).toEqual({ source: 'x = 2', warnings: [] });
  });

  test('ignores a message that is not a list of warnings', () => {
    const { deliver } = setup('plugin/b');
    const { result } = renderHook(() => useTypeWarnings('plugin/b'));
    act(() => deliver({ type: 'warnings', source: 'x', warnings: [{ message: 1 }] }));
    act(() => deliver('hello'));
    act(() => deliver(null));
    expect(result.current).toBeUndefined();
  });

  test('disposing clears them', () => {
    const { plugin, deliver } = setup('plugin/c');
    const { result } = renderHook(() => useTypeWarnings('plugin/c'));
    act(() => deliver({ type: 'warnings', source: 'x', warnings: [] }));
    act(() => plugin.dispose());
    expect(result.current).toBeUndefined();
  });

  test('asks the runner to check a text, when the editor requests it', () => {
    const { sent } = setup('plugin/check');
    expect(requestTypeCheck('plugin/check', 'x = 1\n')).toBe(true);
    expect(sent).toEqual([{ type: 'check', source: 'x = 1\n' }]);
  });
});
