import { screen } from '@testing-library/react';
import { haveOverviews } from 'src/commons/assessment/__fixtures__/overviewBackend';
import { mockAssessments } from 'src/commons/mocks/AssessmentMocks';
import {
  answer,
  resetBackend,
  sent,
  settle,
  store,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, expect, test, vi } from 'vitest';

import AssessmentWorkspace from './AssessmentWorkspace';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('src/commons/workspace/Workspace', () => ({
  default: ({ sideContentProps }: any) => (
    <>
      {sideContentProps.tabs.leadingTabs.map((tab: any) => (
        <section key={tab.label} aria-label={tab.label}>
          {tab.body}
        </section>
      ))}
    </>
  ),
}));

const TEAM = 'GET courses/1/team/1';

const open = (maxTeamSize: number, assessmentId = 1) => {
  haveOverviews({ id: assessmentId, title: 'Runes', maxTeamSize });
  return renderWithBackend(
    <AssessmentWorkspace
      assessmentId={assessmentId}
      questionId={0}
      needsPassword={false}
      notAttempted={false}
      canSave
      fromContestLeaderboard={false}
      assessmentConfiguration={{ type: 'Missions' } as any}
    />,
  );
};

beforeEach(() => {
  resetBackend();
  store.dispatch(actions.updateAssessment(mockAssessments[0]));
  answer('GET courses/1/assessments/1', { json: mockAssessments[0] });
});

test('the assessment of a team names its members', async () => {
  answer(TEAM, {
    json: {
      teamId: 4,
      assessmentId: 1,
      assessmentName: 'Runes',
      assessmentType: 'Missions',
      studentIds: [1, 2],
      studentNames: ['Ann', 'Bob'],
    },
  });
  open(2);

  expect(await screen.findByText(/Ann/)).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Team' })).toHaveTextContent(
    'Your teammates for this assessment: Ann, Bob',
  );
});

test('someone without a team is told so', async () => {
  answer(TEAM, { status: 404 });
  open(2);
  await vi.waitFor(() => expect(sent()).toContain(TEAM));
  await settle();

  expect(screen.getByText('You are not assigned to any team!')).toBeInTheDocument();
});

test('the team of one assessment is not shown for the next', async () => {
  answer(TEAM, {
    json: {
      teamId: 4,
      assessmentId: 1,
      assessmentName: 'Runes',
      assessmentType: 'Missions',
      studentIds: [1],
      studentNames: ['Ann'],
    },
  });
  const first = open(2);
  await screen.findByText(/Ann/);
  first.unmount();

  store.dispatch(actions.updateAssessment({ ...mockAssessments[0], id: 2 }));
  answer('GET courses/1/assessments/2', { json: { ...mockAssessments[0], id: 2 } });
  answer('GET courses/1/team/2', { status: 404 });
  open(2, 2);
  await vi.waitFor(() => expect(sent()).toContain('GET courses/1/team/2'));
  await settle();

  expect(screen.getByText('You are not assigned to any team!')).toBeInTheDocument();
  expect(screen.queryByText(/Ann/)).toBeNull();
});

test('an individual assessment asks for no team', async () => {
  open(1);
  await settle();

  expect(sent()).not.toContain(TEAM);
  expect(screen.queryByRole('region', { name: 'Team' })).toBeNull();
});
