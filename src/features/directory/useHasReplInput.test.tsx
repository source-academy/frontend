import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import { act, renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createStore } from 'src/commons/application/store';
import { describe, expect, test } from 'vitest';

import LanguageDirectoryActions from './LanguageDirectoryActions';
import { useHasReplInput } from './useHasReplInput';

const language = {
  id: 'testlang',
  name: 'Test language',
  evaluators: [
    { id: 'withRepl', name: 'With', path: '/evaluators/with.js' },
    { id: 'withoutRepl', name: 'Without', path: '/evaluators/without.js', replInput: false },
  ],
} as unknown as ILanguageDefinition;

describe('useHasReplInput', () => {
  test('is false only while the selected evaluator takes no entries', () => {
    const store = createStore();
    store.dispatch(LanguageDirectoryActions.setLanguages([language]));
    type Props = { children: React.ReactNode };
    function wrapper({ children }: Props) {
      return <Provider store={store}>{children}</Provider>;
    }
    const { result } = renderHook(() => useHasReplInput(), { wrapper });
    const select = (evaluatorId: string) => {
      act(() => {
        store.dispatch(LanguageDirectoryActions.setSelectedLanguage('testlang'));
        store.dispatch(LanguageDirectoryActions.setSelectedEvaluator(evaluatorId));
      });
    };

    expect(result.current).toBe(true);
    select('withoutRepl');
    expect(result.current).toBe(false);
    select('withRepl');
    expect(result.current).toBe(true);
  });
});
