import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { mockAssessmentOverviews } from '../mocks/AssessmentMocks';
import { renderAt } from '../utils/__fixtures__/renderAt';
import ProfileCard from './ProfileCard';

test('links to the first question of the assessment', () => {
  const item = { ...mockAssessmentOverviews[0], id: 3, type: 'Path Quests' };
  renderAt(
    <ProfileCard
      item={item}
      courseId={7}
      getFrac={() => 1}
      parseColour={() => ''}
      renderIcon={() => 'flame'}
    />,
  );
  expect(screen.getByRole('link').getAttribute('href')).toBe('/courses/7/path_quests/3/0');
});
