import { act, fireEvent, screen } from '@testing-library/react';
import { mockAssessmentQuestions, mockLibrary } from 'src/commons/mocks/AssessmentMocks';
import { renderAt } from 'src/commons/utils/__fixtures__/renderAt';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import EditingWorkspace from './EditingWorkspace';
import { storeLocalAssessment } from './XMLParserHelper';

vi.mock('src/commons/workspace/Workspace', () => ({
  default: ({ controlBarProps }: any) => controlBarProps.flowButtons,
}));

const [question] = mockAssessmentQuestions;

beforeEach(() => {
  storeLocalAssessment({
    id: -1,
    type: 'Missions',
    title: 'Mission',
    longSummary: '',
    globalDeployment: mockLibrary,
    graderDeployment: mockLibrary,
    questions: [question, question, question],
  } as any);
});

const open = (questionId: number) =>
  renderAt(
    <EditingWorkspace
      assessmentId={-1}
      questionId={questionId}
      assessmentOverview={{ id: -1, maxXp: 0 } as any}
      updateAssessmentOverview={() => {}}
      notAttempted
      closeDate=""
    />,
    { url: `/mission-control/-1/${questionId}` },
  );

const click = (text: string) => act(async () => fireEvent.click(screen.getByText(text)));

describe('the question buttons of the editing page', () => {
  test.each([
    ['Previous', '/mission-control/-1/0'],
    ['Next', '/mission-control/-1/2'],
  ])('"%s" leads to %s', async (button, destination) => {
    const { pathname } = open(1);
    await click(button);
    expect(pathname()).toBe(destination);
  });

  test('the first question has no "Previous"', () => {
    open(0);
    expect(screen.queryByText('Previous')).toBeNull();
  });

  test('"Return to Academy" on the last question leads back to Mission Control', async () => {
    const { pathname } = open(2);
    await click('Return to Academy');
    expect(pathname()).toBe('/mission-control');
  });
});
