import type { EditorCommandDescriptor } from '@sourceacademy/common-editor-commands';
import type { ITabService } from '@sourceacademy/common-tabs';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { associateAutocompleteEvaluator } from './autocompleteModeStore';
import {
  createEditorCommandsPublisher,
  type EditorCommandsProvider,
  useEditorCommandsProvider,
} from './editorCommandsStore';

const shout: EditorCommandDescriptor = {
  id: 'shout',
  title: 'Shout',
  description: 'Shout.',
  keys: ['Mod-Shift-U'],
};
const provider = (commands: EditorCommandDescriptor[] = [shout]): EditorCommandsProvider => ({
  commands,
  run: async () => [],
});

const publisherFor = (evaluatorPath: string) => {
  const tabService = {} as ITabService;
  associateAutocompleteEvaluator(tabService, evaluatorPath);
  return createEditorCommandsPublisher(tabService);
};

describe('editor commands store', () => {
  test('there are no commands until the evaluator has published them', () => {
    const { result } = renderHook(() => useEditorCommandsProvider('/evaluators/none.js'));
    expect(result.current).toBeUndefined();
  });

  test('there are none without an evaluator', () => {
    const { result } = renderHook(() => useEditorCommandsProvider(undefined));
    expect(result.current).toBeUndefined();
  });

  test('updates React when an evaluator publishes its commands, and when it goes', () => {
    const evaluatorPath = '/evaluators/commanding.js';
    const publisher = publisherFor(evaluatorPath);
    const { result } = renderHook(() => useEditorCommandsProvider(evaluatorPath));

    const published = provider();
    act(() => publisher.publish(published));
    expect(result.current).toBe(published);

    act(() => publisher.dispose());
    expect(result.current).toBeUndefined();
  });

  test('follows an evaluator that says that it offers other commands', () => {
    const evaluatorPath = '/evaluators/changing.js';
    const publisher = publisherFor(evaluatorPath);
    const { result } = renderHook(() => useEditorCommandsProvider(evaluatorPath));

    act(() => publisher.publish(provider()));
    act(() => publisher.publish(provider([])));
    expect(result.current?.commands).toEqual([]);
    act(() => publisher.dispose());
  });

  test('is per evaluator', () => {
    const publisher = publisherFor('/evaluators/one.js');
    const { result } = renderHook(() => useEditorCommandsProvider('/evaluators/another.js'));
    act(() => publisher.publish(provider()));
    expect(result.current).toBeUndefined();
    act(() => publisher.dispose());
  });

  test('a publish after dispose does not bring the commands back', () => {
    const evaluatorPath = '/evaluators/late-commands.js';
    const publisher = publisherFor(evaluatorPath);
    const { result } = renderHook(() => useEditorCommandsProvider(evaluatorPath));

    act(() => publisher.dispose());
    act(() => publisher.publish(provider()));
    expect(result.current).toBeUndefined();
  });

  test('does not let an older conductor clear or overwrite a newer one’s commands', () => {
    const evaluatorPath = '/evaluators/overlapping-commands.js';
    const older = publisherFor(evaluatorPath);
    const newer = publisherFor(evaluatorPath);
    const { result } = renderHook(() => useEditorCommandsProvider(evaluatorPath));

    const current = provider();
    act(() => newer.publish(current));
    act(() => older.publish(provider([])));
    expect(result.current).toBe(current);
    act(() => older.dispose());
    expect(result.current).toBe(current);
    act(() => newer.dispose());
    expect(result.current).toBeUndefined();
  });

  test('the publisher needs an evaluator', () => {
    expect(() => createEditorCommandsPublisher({} as ITabService)).toThrow(
      'not associated with an evaluator',
    );
  });
});
