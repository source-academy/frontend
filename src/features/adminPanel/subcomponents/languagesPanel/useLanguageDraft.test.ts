import { act, renderHook } from '@testing-library/react';
import type { LanguageConfig } from 'src/features/directory/languageMenu';
import { describe, expect, it } from 'vitest';

import useLanguageDraft from './useLanguageDraft';

const config = (name: string): LanguageConfig => ({
  version: 1,
  languages: [],
  groups: [{ id: 'g', name, languages: [] }],
});

describe('useLanguageDraft', () => {
  const setup = () =>
    renderHook(({ courseId, saved }) => useLanguageDraft(courseId, saved), {
      initialProps: { courseId: 1, saved: config('before') },
    });

  it('keeps the draft until the course has it, and then follows the course', () => {
    const { result, rerender } = setup();
    act(() => result.current[1](config('mine')));
    expect(result.current[0]).toEqual(config('mine'));

    rerender({ courseId: 1, saved: config('mine') });
    expect(result.current[0]).toBeUndefined();

    rerender({ courseId: 1, saved: config('changed elsewhere') });
    expect(result.current[0]).toBeUndefined();
  });

  it('does not show the draft of one course in another', () => {
    const { result, rerender } = setup();
    act(() => result.current[1](config('mine')));

    rerender({ courseId: 2, saved: config('before') });
    expect(result.current[0]).toBeUndefined();
  });
});
