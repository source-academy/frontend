import { act, fireEvent, screen } from '@testing-library/react';
import { mockAssessments } from 'src/commons/mocks/AssessmentMocks';
import { renderAt } from 'src/commons/utils/__fixtures__/renderAt';
import { expect, test } from 'vitest';

import AchievementCommentCard from './AchievementCommentCard';

test('"To Question" leads to that question of the assessment', async () => {
  const assessment = { ...mockAssessments[0], id: 3, type: 'Path Quests' };
  const { pathname } = renderAt(<AchievementCommentCard assessment={assessment} showToQuestion />, {
    state: { session: { courseId: 7 } },
  });
  await act(async () => fireEvent.click(screen.getAllByText('To Question')[1]));
  expect(pathname()).toBe('/courses/7/path_quests/3/1');
});
