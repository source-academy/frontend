import type { ITabService } from '@sourceacademy/common-tabs';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { associateAutocompleteEvaluator } from './autocompleteModeStore';
import {
  createTypeWarningsPublisher,
  getRunPrepend,
  recordRunPrepend,
  useTypeWarnings,
} from './typeWarningsStore';

const publisherFor = (evaluatorPath: string) => {
  const tabService = {} as ITabService;
  associateAutocompleteEvaluator(tabService, evaluatorPath);
  return createTypeWarningsPublisher(tabService);
};
const warnings = { source: 'x = 1', warnings: [] };

describe('type warnings store', () => {
  test('nothing is published until the evaluator publishes', () => {
    const { result } = renderHook(() => useTypeWarnings('store/none'));
    expect(result.current).toBeUndefined();
  });

  test('what an evaluator publishes is seen under its path, and cleared when it is disposed', () => {
    const publisher = publisherFor('store/a');
    const { result } = renderHook(() => useTypeWarnings('store/a'));
    act(() => publisher.publish(warnings));
    expect(result.current).toBe(warnings);
    act(() => publisher.dispose());
    expect(result.current).toBeUndefined();
  });

  test('an instance that never published cannot clear what another published', () => {
    const running = publisherFor('store/b');
    const spare = publisherFor('store/b');
    const { result } = renderHook(() => useTypeWarnings('store/b'));
    act(() => running.publish(warnings));
    act(() => spare.dispose());
    expect(result.current).toBe(warnings);
  });

  test('the instance that runs the program publishes even if a newer one was prepared', () => {
    const running = publisherFor('store/c');
    publisherFor('store/c');
    const { result } = renderHook(() => useTypeWarnings('store/c'));
    act(() => running.publish(warnings));
    expect(result.current).toBe(warnings);
  });
});

describe('the prepend of a run', () => {
  test('is the one that the latest run recorded', () => {
    recordRunPrepend('a = 1');
    expect(getRunPrepend()).toBe('a = 1');
    recordRunPrepend('');
    expect(getRunPrepend()).toBe('');
  });
});
