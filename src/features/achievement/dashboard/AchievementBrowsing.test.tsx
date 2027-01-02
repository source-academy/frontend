import { fireEvent, screen, within } from '@testing-library/react';
import { Role } from 'src/commons/application/ApplicationTypes';
import { assessmentJson } from 'src/commons/assessment/__fixtures__/assessmentBackend';
import { answerOverviews, overviewJson } from 'src/commons/assessment/__fixtures__/overviewBackend';
import {
  type AssessmentOverview,
  AssessmentStatuses,
} from 'src/commons/assessment/AssessmentTypes';
import {
  answer,
  resetBackend,
  sent,
  sentRequests,
  settle,
  store,
  successes,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { answerAchievements, answerGoals, OWN_GOALS } from '../__fixtures__/achievementBackend';
import { type AchievementItem, GoalType } from '../AchievementTypes';
import { achievementTemplate } from '../control/achievementEditor/AchievementTemplate';
import AchievementDashboard from './AchievementDashboard';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const achievement = (values: Partial<AchievementItem>): AchievementItem => ({
  ...achievementTemplate,
  isTask: true,
  ...values,
});

const achievements = [
  achievement({
    uuid: 'done',
    title: 'Done',
    position: 1,
    goalUuids: ['met'],
    view: { coverImage: '', description: 'Line one', completionText: 'Well done' },
  }),
  achievement({ uuid: 'open', title: 'Open', position: 2, goalUuids: ['unmet'] }),
  achievement({ uuid: 'parent', title: 'Parent', position: 3, prerequisiteUuids: ['child'] }),
  achievement({ uuid: 'child', title: 'Child', isTask: false, position: 0 }),
  achievement({ uuid: 'hidden', title: 'Hidden', isTask: false, position: 0 }),
];

const goal = (uuid: string, completed: boolean) => ({
  uuid,
  text: `Goal ${uuid}`,
  achievementUuids: [],
  meta: { type: GoalType.MANUAL as const, targetCount: 2 },
  count: completed ? 2 : 0,
  targetCount: 2,
  completed,
});

const overview = {
  id: 7,
  title: 'Mission Seven',
  type: 'Missions',
  openAt: '2000-01-01T00:00:00Z',
  closeAt: '2999-01-01T00:00:00Z',
  status: AssessmentStatuses.submitted,
  isManuallyGraded: true,
  isGradingPublished: true,
  isPublished: true,
  xp: 100,
  maxXp: 200,
  coverImage: '',
  shortSummary: 'Seventh',
} as AssessmentOverview;

const STUDENT_GOALS = 'GET courses/1/admin/users/2/goals';
const STUDENT_ASSESSMENTS = 'GET courses/1/admin/users/2/assessments';

async function setup(role: Role) {
  store.dispatch(actions.setCourseRegistration({ courseId: 1, courseRegId: 1, role } as any));
  store.dispatch(actions.setAssessmentConfigurations([{ type: 'Missions' } as any]));
  renderWithBackend(<AchievementDashboard />);
  await screen.findByRole('heading', { name: 'DONE' });
  await screen.findByRole('heading', { name: 'COMPLETED MISSIONS' });
  await settle();
}

const shown = (title: string) => screen.queryByRole('heading', { name: title }) !== null;

beforeEach(() => {
  resetBackend();
  answerAchievements(achievements);
  answerGoals(OWN_GOALS, [goal('met', true), goal('unmet', false)]);
  answerOverviews([overview]);
  answer('GET courses/1/user/total_xp', { json: { totalXp: 100 } });
  answer('GET courses/1/admin/users/2/total_xp', { json: { totalXp: 0 } });
  answer('GET courses/1/admin/users', {
    json: [
      { courseRegId: 1, course_id: 1, name: 'Ada', username: 'e1', role: 'staff', group: null },
      { courseRegId: 2, course_id: 1, name: 'Grace', username: 'e2', role: 'student', group: null },
    ],
  });
  answerGoals(
    STUDENT_GOALS,
    [goal('met', false), goal('unmet', false)],
    [goal('met', false), goal('unmet', true)],
  );
  answer(STUDENT_ASSESSMENTS, { json: [] });
});

describe('the achievement dashboard', () => {
  test('lists released achievements, with completed assessments under their type', async () => {
    await setup(Role.Student);
    expect(['DONE', 'OPEN', 'PARENT', 'COMPLETED MISSIONS'].map(shown)).toEqual(
      Array(4).fill(true),
    );
    expect(['MISSION SEVEN', 'HIDDEN'].map(shown)).toEqual([false, false]);

    fireEvent.click(screen.getByRole('heading', { name: 'COMPLETED MISSIONS' }));

    expect(shown('MISSION SEVEN')).toBe(true);
  });

  test('shows the achievement that is clicked, with its goals and completion text', async () => {
    await setup(Role.Student);
    expect(shown('Select an achievement')).toBe(true);

    fireEvent.click(screen.getByRole('heading', { name: 'DONE' }));

    expect(screen.getByText('Line one')).toBeInTheDocument();
    expect(screen.getByText('Goal met')).toBeInTheDocument();
    expect(screen.getByText('Well done')).toBeInTheDocument();
  });

  test('asks for the assessment behind an achievement', async () => {
    await setup(Role.Student);
    fireEvent.click(screen.getByRole('heading', { name: 'COMPLETED MISSIONS' }));
    fireEvent.click(screen.getByRole('heading', { name: 'MISSION SEVEN' }));

    await vi.waitFor(() => expect(sent()).toContain('GET courses/1/assessments/7'));
  });

  test('shows the feedback on the assessment behind an achievement', async () => {
    answer('GET courses/1/assessments/7', {
      json: assessmentJson([{ id: 1, comments: 'Neat' }, { id: 2 }], { id: 7 }),
    });
    await setup(Role.Student);
    fireEvent.click(screen.getByRole('heading', { name: 'COMPLETED MISSIONS' }));
    fireEvent.click(screen.getByRole('heading', { name: 'MISSION SEVEN' }));

    expect(await screen.findByText('Neat')).toBeInTheDocument();
    expect(screen.getByText('No Comments')).toBeInTheDocument();
    expect(screen.getAllByText('XP: 100/200')).toHaveLength(2);
  });

  test('offers hidden achievements to staff who ask for them', async () => {
    await setup(Role.Staff);
    expect(shown('HIDDEN')).toBe(false);

    fireEvent.click(screen.getByRole('checkbox', { name: 'View Hidden Achievements' }));

    expect(shown('HIDDEN')).toBe(true);
  });

  const pick = (button: string, option: string) => {
    fireEvent.click(screen.getByRole('button', { name: button }));
    fireEvent.click(screen.getByRole('menuitem', { name: option }));
  };

  test('lets staff set the progress of a student on a manual goal', async () => {
    await setup(Role.Staff);
    pick('No User Selected', 'Grace');
    await vi.waitFor(() => expect(sent()).toContain(STUDENT_GOALS));
    await settle();
    expect(sent()).toContain(STUDENT_ASSESSMENTS);
    pick('No Goal Selected', 'Goal unmet');
    fireEvent.change(screen.getByPlaceholderText('Count'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update Goal' }));

    await vi.waitFor(() => expect(successes()).toEqual(['Goal updated']));
    expect(sentRequests().find(({ request }) => request.startsWith('POST'))).toMatchObject({
      request: 'POST courses/1/admin/users/2/goals/unmet/progress',
      body: { progress: { uuid: 'unmet', count: 2, targetCount: 2, completed: true } },
    });
    await vi.waitFor(() =>
      expect(sent().filter(request => request === STUDENT_GOALS)).toHaveLength(2),
    );
  });

  test('shows the assessments of a student, also without a submission or questions', async () => {
    const assessment = { ...overviewJson(overview), id: 8, shortSummary: 'Eighth' };
    answer(STUDENT_ASSESSMENTS, {
      json: [{ ...assessment, title: 'Mission Eight', isGradingPublished: null, maxXp: null }],
    });
    await setup(Role.Staff);
    pick('No User Selected', 'Grace');
    await vi.waitFor(() => expect(sent()).toContain(STUDENT_ASSESSMENTS));
    await settle();

    await vi.waitFor(() => expect(shown('MISSION EIGHT')).toBe(true));
    expect(warnings()).toEqual([]);
  });

  test('shows the feedback on the assessment of a student', async () => {
    answer(STUDENT_ASSESSMENTS, { json: [overviewJson(overview)] });
    answer('GET courses/1/admin/users/2/assessments/7', {
      json: assessmentJson([{ id: 1, comments: 'Neat' }], { id: 7 }),
    });
    await setup(Role.Staff);
    pick('No User Selected', 'Grace');
    await vi.waitFor(() => expect(sent()).toContain(STUDENT_ASSESSMENTS));
    await settle();
    fireEvent.click(await screen.findByRole('heading', { name: 'COMPLETED MISSIONS' }));
    fireEvent.click(await screen.findByRole('heading', { name: 'MISSION SEVEN' }));

    expect(await screen.findByText('Neat')).toBeInTheDocument();
    expect(sent()).not.toContain('GET courses/1/assessments/7');
  });

  test('tells that the progress of a student could not be set', async () => {
    answer('POST courses/1/admin/users/2/goals/unmet/progress', { status: 400 });
    await setup(Role.Staff);
    pick('No User Selected', 'Grace');
    await vi.waitFor(() => expect(sent()).toContain(STUDENT_GOALS));
    await settle();
    pick('No Goal Selected', 'Goal unmet');
    fireEvent.click(screen.getByRole('button', { name: 'Update Goal' }));

    await vi.waitFor(() => expect(warnings()).toHaveLength(1));
    expect(successes()).toEqual([]);
  });

  test('warns when the user or the goal is missing', async () => {
    await setup(Role.Staff);
    fireEvent.click(screen.getByRole('button', { name: 'Update Goal' }));

    expect(warnings()).toEqual(['Goal not selected', 'User not selected']);
  });

  test('opens the prerequisites of a task', async () => {
    await setup(Role.Student);
    const task = screen.getByRole('heading', { name: 'PARENT' }).closest('li')!;
    fireEvent.click(screen.getByRole('heading', { name: 'PARENT' }));

    expect(within(task).getByRole('heading', { name: 'CHILD' })).toBeInTheDocument();
  });
});
