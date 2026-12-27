import type {
  EditorCommandDescriptor,
  EditorCommandsMessage,
} from '@sourceacademy/common-editor-commands';
import type { ITabService } from '@sourceacademy/common-tabs';
import type { IConduit } from '@sourceacademy/conductor/conduit';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { associateAutocompleteEvaluator } from './autocompleteModeStore';
import EditorCommandsPlugin from './EditorCommandsPlugin';
import { useEditorCommandsProvider } from './editorCommandsStore';

const shout: EditorCommandDescriptor = {
  id: 'shout',
  title: 'Shout',
  description: 'Shout.',
  keys: ['Mod-Shift-U'],
};

/** A plugin on a fake channel: `sent` is what it sends, `deliver` is the runner. */
function makePlugin(evaluatorPath: string) {
  const sent: EditorCommandsMessage[] = [];
  const subscribers = new Set<(message: EditorCommandsMessage) => void>();
  const channel = {
    name: 'editor-commands',
    send: (message: EditorCommandsMessage) => sent.push(message),
    subscribe: (subscriber: (message: EditorCommandsMessage) => void) =>
      subscribers.add(subscriber),
    unsubscribe: (subscriber: (message: EditorCommandsMessage) => void) =>
      subscribers.delete(subscriber),
    close: () => {},
  };
  const deliver = (message: EditorCommandsMessage) =>
    subscribers.forEach(subscriber => subscriber(message));
  const tabService = {} as ITabService;
  associateAutocompleteEvaluator(tabService, evaluatorPath);
  const plugin = new EditorCommandsPlugin({} as IConduit, [channel] as never, tabService);
  return { plugin, sent, deliver };
}

describe('EditorCommandsPlugin', () => {
  test('offers no commands until the runner has said which it offers', () => {
    const evaluatorPath = '/evaluators/silent-commands.js';
    const { plugin } = makePlugin(evaluatorPath);
    const { result } = renderHook(() => useEditorCommandsProvider(evaluatorPath));
    expect(result.current).toBeUndefined();
    plugin.dispose();
  });

  test('offers the commands of the runner once it has said which it offers, and not after it is disposed', () => {
    const evaluatorPath = '/evaluators/declaring-commands.js';
    const { plugin, deliver } = makePlugin(evaluatorPath);
    const { result } = renderHook(() => useEditorCommandsProvider(evaluatorPath));

    act(() => deliver({ type: 'commands', version: 1, commands: [shout] }));
    expect(result.current?.commands).toEqual([shout]);

    act(() => plugin.dispose());
    expect(result.current).toBeUndefined();
  });

  test('puts a command to the runner and resolves with its effects', async () => {
    const evaluatorPath = '/evaluators/running-commands.js';
    const { plugin, sent, deliver } = makePlugin(evaluatorPath);
    const { result } = renderHook(() => useEditorCommandsProvider(evaluatorPath));
    act(() => deliver({ type: 'commands', version: 1, commands: [shout] }));
    sent.length = 0;

    const cursor = { line: 1, character: 0 };
    const answer = result.current!.run('shout', 'const x = 1;\nx;', cursor, null);
    const request = sent.find(message => message.type === 'run');
    expect(request).toEqual({
      type: 'run',
      requestId: expect.any(Number),
      commandId: 'shout',
      code: 'const x = 1;\nx;',
      cursor,
      selection: null,
    });
    deliver({
      type: 'result',
      requestId: (request as { requestId: number }).requestId,
      effects: [{ type: 'moveCursor', position: { line: 0, character: 6 } }],
    });
    await expect(answer).resolves.toEqual([
      { type: 'moveCursor', position: { line: 0, character: 6 } },
    ]);
    plugin.dispose();
  });

  test('speaks first, so that a runner that is already there answers', () => {
    const { sent, plugin } = makePlugin('/evaluators/hello-commands.js');
    return Promise.resolve().then(() => {
      expect(sent).toContainEqual({ type: 'hello', version: 1 });
      plugin.dispose();
    });
  });
});
