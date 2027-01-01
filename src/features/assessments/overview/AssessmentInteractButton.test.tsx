import { screen } from '@testing-library/react';
import { mockAssessmentOverviews } from 'src/commons/mocks/AssessmentMocks';
import { renderAt } from 'src/commons/utils/__fixtures__/renderAt';
import { expect, test } from 'vitest';

import AssessmentInteractButton from './AssessmentInteractButton';

test('links to the first question of the assessment', () => {
  const overview = { ...mockAssessmentOverviews[0], id: 3, type: 'Path Quests' };
  renderAt(<AssessmentInteractButton overview={overview} />, {
    state: { session: { courseId: 7 } },
  });
  expect(screen.getByRole('link').getAttribute('href')).toBe('/courses/7/path_quests/3/0');
});
