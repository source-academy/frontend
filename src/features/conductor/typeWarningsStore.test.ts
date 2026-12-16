import type { ITabService } from '@sourceacademy/common-tabs';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { associateAutocompleteEvaluator } from './autocompleteModeStore';
import { createTypeWarningsPublisher, useTypeWarnings } from './typeWarningsStore';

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

  test('an older instance cannot overwrite or clear the newer one', () => {
    const older = publisherFor('store/b');
    const newer = publisherFor('store/b');
    const { result } = renderHook(() => useTypeWarnings('store/b'));
    act(() => older.publish({ source: 'old', warnings: [] }));
    expect(result.current).toBeUndefined();
    act(() => newer.publish(warnings));
    act(() => older.dispose());
    expect(result.current).toBe(warnings);
  });
});
