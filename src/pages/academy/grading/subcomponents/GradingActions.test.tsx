import { screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { renderAt } from '../../../../commons/utils/__fixtures__/renderAt';
import GradingActions from './GradingActions';

vi.mock('../../../../features/grading/hooks/useGradingMutations', () => ({
  useGradingMutations: () => ({}),
}));

test('"Grade" links to the submission', () => {
  renderAt(<GradingActions submissionId={3} progress={'Submitted' as any} filterMode />, {
    state: { session: { courseId: 7 } },
  });
  expect(screen.getByRole('link', { name: 'Grade' }).getAttribute('href')).toBe(
    '/courses/7/grading/3',
  );
});
