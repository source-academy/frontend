import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderAt } from 'src/commons/utils/__fixtures__/renderAt';
import { describe, expect, test, vi } from 'vitest';

import GradingWorkspace from './GradingWorkspace';

vi.mock('../gradingApi', () => ({
  fetchGrading: async () => ({ answers: [answer, answer, answer], assessment: {} }),
}));
vi.mock('src/commons/workspace/Workspace', () => ({
  default: ({ controlBarProps }: any) => controlBarProps.flowButtons,
}));
vi.mock('../../../../features/grading/useSelectGradingLanguage', () => ({
  useSelectGradingLanguage: () => {},
}));

const answer = {
  question: { id: 1, type: 'mcq', answer: null, content: '', choices: [], maxXp: 0 },
  student: { name: 'Bob', username: 'e0001' },
  grade: { xp: 0, xpAdjustment: 0 },
};

const open = async (questionId: number) => {
  const view = renderAt(<GradingWorkspace submissionId={3} questionId={questionId} />, {
    url: `/courses/7/grading/3/${questionId}`,
    path: '/courses/:courseId/grading/:submissionId/:questionId',
    state: {
      session: { courseId: 7 },
    },
  });
  await screen.findByText('Previous');
  return view;
};

const click = (text: string) => act(async () => fireEvent.click(screen.getByText(text)));

describe('the question buttons', () => {
  test.each([
    ['Previous', '/courses/7/grading/3/0'],
    ['Next', '/courses/7/grading/3/2'],
  ])('"%s" leads to %s', async (button, destination) => {
    const { pathname } = await open(1);
    await click(button);
    expect(pathname()).toBe(destination);
  });

  test('"Return to Academy" on the last question leads back to the list', async () => {
    const { pathname } = await open(2);
    await click('Return to Academy');
    expect(pathname()).toBe('/courses/7/grading');
  });
});

test('a question that does not exist leads back to the list', async () => {
  const { pathname } = await open(3);
  await waitFor(() => expect(pathname()).toBe('/courses/7/grading'));
});
