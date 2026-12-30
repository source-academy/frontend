import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import type { UpdateCourseConfiguration } from 'src/commons/application/types/SessionTypes';
import { describe, expect, test, vi } from 'vitest';

import CourseConfigPanel from './CourseConfigPanel';

vi.mock('src/commons/hooks/useResponsive', () => ({
  useResponsive: () => ({ isMobileBreakpoint: false }),
}));

function Harness({
  initialConfig,
  onChangeSpy,
}: {
  initialConfig: UpdateCourseConfiguration;
  onChangeSpy: (config: UpdateCourseConfiguration) => void;
}) {
  const [config, setConfig] = useState<UpdateCourseConfiguration>(initialConfig);
  return (
    <CourseConfigPanel
      courseConfiguration={config}
      setCourseConfiguration={next => {
        setConfig(next);
        onChangeSpy(next);
      }}
    />
  );
}

describe('CourseConfigPanel LLM cost inputs', () => {
  test('displays 3.20 input default helper text, supports decimal typing, and clears to null', () => {
    const onChangeSpy = vi.fn();

    render(
      <Harness
        initialConfig={{
          enableLlmGrading: true,
          llmInputCost: 1.5,
          llmOutputCost: 6.25,
        }}
        onChangeSpy={onChangeSpy}
      />,
    );

    expect(
      screen.getByText(
        'Input Cost per 1M tokens in SGD (e.g., 3.20 for GPT-4o). Leave blank for default rate of 3.20 for GPT-4o as of Mar 2026',
      ),
    ).toBeTruthy();

    const inputCost = screen.getByLabelText('LLM Input Cost (SGD)') as HTMLInputElement;
    expect(inputCost.value).toBe('1.5');

    // Intermediate decimal string stays intact while typing
    fireEvent.change(inputCost, { target: { value: '3.' } });
    expect(inputCost.value).toBe('3.');
    expect(onChangeSpy).toHaveBeenLastCalledWith(expect.objectContaining({ llmInputCost: 3 }));

    fireEvent.change(inputCost, { target: { value: '3.25' } });
    expect(inputCost.value).toBe('3.25');
    expect(onChangeSpy).toHaveBeenLastCalledWith(expect.objectContaining({ llmInputCost: 3.25 }));

    // Non-numeric or negative input is rejected without corrupting state
    const callCountBeforeInvalid = onChangeSpy.mock.calls.length;
    fireEvent.change(inputCost, { target: { value: '-5' } });
    expect(inputCost.value).toBe('3.25');
    expect(onChangeSpy).toHaveBeenCalledTimes(callCountBeforeInvalid);

    // Clearing the field emits null so the backend resets to default fallback
    fireEvent.change(inputCost, { target: { value: '' } });
    expect(inputCost.value).toBe('');
    expect(onChangeSpy).toHaveBeenLastCalledWith(expect.objectContaining({ llmInputCost: null }));
  });
});
