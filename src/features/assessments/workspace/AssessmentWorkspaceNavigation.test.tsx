import { act, fireEvent, screen } from '@testing-library/react';
import { mockAssessments } from 'src/commons/mocks/AssessmentMocks';
import { renderAt } from 'src/commons/utils/__fixtures__/renderAt';
import { expect, test, vi } from 'vitest';

import AssessmentWorkspace from './AssessmentWorkspace';

vi.mock('src/commons/workspace/Workspace', () => ({
  default: ({ controlBarProps }: any) => controlBarProps.flowButtons,
}));

const assessment = { ...mockAssessments[0], id: 3, type: 'Path Quests' };

const open = (questionId: number) =>
  renderAt(
    <AssessmentWorkspace
      assessmentId={3}
      questionId={questionId}
      needsPassword={false}
      notAttempted={false}
      canSave
      fromContestLeaderboard={false}
      assessmentConfiguration={{ type: 'Path Quests' } as any}
    />,
    {
      url: `/courses/7/path_quests/3/${questionId}`,
      state: { session: { courseId: 7, assessments: { 3: assessment } } },
    },
  );

test.each([
  ['Previous', '/courses/7/path_quests/3/0'],
  ['Next', '/courses/7/path_quests/3/2'],
])('"%s" leads to %s', async (button, destination) => {
  const { pathname } = open(1);
  await act(async () => fireEvent.click(screen.getByText(button)));
  expect(pathname()).toBe(destination);
});
