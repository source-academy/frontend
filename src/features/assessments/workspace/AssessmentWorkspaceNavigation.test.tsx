import { act, fireEvent, screen } from '@testing-library/react';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { defaultWorkspaceManager } from 'src/commons/application/ApplicationTypes';
import { mockAssessments } from 'src/commons/mocks/AssessmentMocks';
import { SideContentType } from 'src/commons/sideContent/SideContentTypes';
import { renderAt } from 'src/commons/utils/__fixtures__/renderAt';
import { showWarningMessage } from 'src/commons/utils/notifications/NotificationsHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import AssessmentWorkspace from './AssessmentWorkspace';

vi.mock('src/commons/workspace/Workspace', () => ({
  default: ({ controlBarProps }: any) => controlBarProps.flowButtons,
}));

vi.mock('src/commons/utils/notifications/NotificationsHelper', async importOriginal => ({
  ...(await importOriginal<object>()),
  showWarningMessage: vi.fn(),
}));

const assessment = { ...mockAssessments[0], id: 3, type: 'Path Quests' };

type Options = { of?: object; testcases?: { answer: string; result?: string }[] };

const open = (questionId: number, { of = assessment, testcases = [] }: Options = {}) =>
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
      state: {
        session: { courseId: 7, assessments: { 3: of as any } },
        workspaces: {
          assessment: {
            ...defaultWorkspaceManager.assessment,
            currentAssessment: 3,
            currentQuestion: questionId,
            editorTestcases: testcases as any,
          },
        },
      },
    },
  );

const click = (text: string) => act(async () => fireEvent.click(screen.getByText(text)));

beforeEach(() => vi.clearAllMocks());

test.each([
  ['Previous', '/courses/7/path_quests/3/0'],
  ['Next', '/courses/7/path_quests/3/2'],
])('"%s" leads to %s', async (button, destination) => {
  const { pathname } = open(1);
  await act(async () => fireEvent.click(screen.getByText(button)));
  expect(pathname()).toBe(destination);
});

test.each(['Previous', 'Next'])('"%s" goes back to the question tab', async button => {
  const { store } = open(1);
  const before = store.getActions().length;
  await click(button);
  expect(store.getActions().slice(before)).toContainEqual(
    expect.objectContaining({
      payload: expect.objectContaining({ newId: SideContentType.questionOverview }),
    }),
  );
});

test('the first question has no "Previous"', () => {
  open(0);
  expect(screen.queryByText('Previous')).toBeNull();
});

test('"Return to Academy" on the last question leads back to the list', async () => {
  const { pathname } = open(assessment.questions.length - 1);
  await click('Return to Academy');
  expect(pathname()).toBe('/courses/7/path_quests');
});

test('a minigame is submitted from its last question', async () => {
  const { store } = open(assessment.questions.length - 1, {
    of: { ...assessment, isMinigame: true },
  });
  await click('Submit');
  expect(store.getActions()).toContainEqual(SessionActions.submitAssessment(3));
});

describe('a blocking question', () => {
  /** Three programming questions, of which the first `answered` have an answer. */
  const blocking = (answered: number) => {
    const programming = assessment.questions.find(q => q.type === 'programming')!;
    return {
      ...assessment,
      questions: [0, 1, 2].map(i => ({
        ...programming,
        id: i,
        blocking: true,
        answer: i < answered ? 'code' : null,
      })),
    };
  };
  const failing = [{ answer: '1', result: '2' }];
  const passing = [{ answer: '1', result: '1' }];

  test('is not left by "Next" while a test case fails', async () => {
    const { pathname } = open(1, { of: blocking(2), testcases: failing });
    await click('Next');
    expect(pathname()).toBe('/courses/7/path_quests/3/1');
    expect(showWarningMessage).toHaveBeenCalledWith(
      'Your solution has not passed all testcases!',
      750,
    );
  });

  test.each([
    ['all its test cases pass', 2, passing],
    ['a later question has an answer', 3, failing],
  ])('is left by "Next" when %s', async (_, answered, testcases) => {
    const { pathname } = open(1, { of: blocking(answered), testcases });
    await click('Next');
    expect(pathname()).toBe('/courses/7/path_quests/3/2');
  });

  test('is not left for the list either', async () => {
    const { pathname } = open(2, { of: blocking(3), testcases: failing });
    await click('Return to Academy');
    expect(pathname()).toBe('/courses/7/path_quests/3/2');
  });

  test('is always left by "Previous"', async () => {
    const { pathname } = open(1, { of: blocking(0), testcases: failing });
    await click('Previous');
    expect(pathname()).toBe('/courses/7/path_quests/3/0');
  });
});
