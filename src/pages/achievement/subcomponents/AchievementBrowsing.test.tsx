import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { achievementTemplate } from '../../../commons/achievement/control/achievementEditor/AchievementTemplate';
import { Role } from '../../../commons/application/ApplicationTypes';
import {
  type AssessmentOverview,
  AssessmentStatuses,
} from '../../../commons/assessment/AssessmentTypes';
import { renderAt } from '../../../commons/utils/__fixtures__/renderAt';
import { showWarningMessage } from '../../../commons/utils/notifications/NotificationsHelper';
import AchievementActions from '../../../features/achievement/AchievementActions';
import { type AchievementItem, GoalType } from '../../../features/achievement/AchievementTypes';
import { Component as AchievementDashboard } from './AchievementDashboard';

vi.mock('../../../commons/utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));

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

const setup = (role: Role) =>
  renderAt(<AchievementDashboard />, {
    state: {
      session: {
        role,
        courseRegId: 1,
        name: 'Ada',
        assessmentOverviews: [overview],
        assessmentConfigurations: [{ type: 'Missions' } as any],
      },
      achievement: {
        achievements,
        goals: [goal('met', true), goal('unmet', false)],
        users: [
          { courseRegId: 1, name: 'Ada', username: 'e1', group: '' },
          { courseRegId: 2, name: 'Grace', username: 'e2', group: '' },
        ],
      },
    },
  });

const shown = (title: string) => screen.queryByRole('heading', { name: title }) !== null;

beforeEach(() => vi.clearAllMocks());

describe('the achievement dashboard', () => {
  test('lists released achievements, with completed assessments under their type', () => {
    setup(Role.Student);
    expect(['DONE', 'OPEN', 'PARENT', 'COMPLETED MISSIONS'].map(shown)).toEqual(
      Array(4).fill(true),
    );
    expect(['MISSION SEVEN', 'HIDDEN'].map(shown)).toEqual([false, false]);

    fireEvent.click(screen.getByRole('heading', { name: 'COMPLETED MISSIONS' }));

    expect(shown('MISSION SEVEN')).toBe(true);
  });

  test('shows the achievement that is clicked, with its goals and completion text', () => {
    setup(Role.Student);
    expect(shown('Select an achievement')).toBe(true);

    fireEvent.click(screen.getByRole('heading', { name: 'DONE' }));

    expect(screen.getByText('Line one')).toBeInTheDocument();
    expect(screen.getByText('Goal met')).toBeInTheDocument();
    expect(screen.getByText('Well done')).toBeInTheDocument();
  });

  test('asks for the assessment behind an achievement', () => {
    const { store } = setup(Role.Student);
    fireEvent.click(screen.getByRole('heading', { name: 'COMPLETED MISSIONS' }));
    fireEvent.click(screen.getByRole('heading', { name: 'MISSION SEVEN' }));

    expect(store.getActions()).toContainEqual(
      expect.objectContaining({ type: 'session/fetchAssessment' }),
    );
  });

  test('offers hidden achievements to staff who ask for them', () => {
    setup(Role.Staff);
    expect(shown('HIDDEN')).toBe(false);

    fireEvent.click(screen.getByRole('checkbox', { name: 'View Hidden Achievements' }));

    expect(shown('HIDDEN')).toBe(true);
  });

  const pick = (button: string, option: string) => {
    fireEvent.click(screen.getByRole('button', { name: button }));
    fireEvent.click(screen.getByRole('menuitem', { name: option }));
  };

  test('lets staff set the progress of a student on a manual goal', () => {
    const { store } = setup(Role.Staff);
    pick('No User Selected', 'Grace');
    pick('No Goal Selected', 'Goal unmet');
    fireEvent.change(screen.getByPlaceholderText('Count'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update Goal' }));

    expect(store.getActions()).toContainEqual(AchievementActions.getGoals(2));
    expect(store.getActions()).toContainEqual(AchievementActions.getUserAssessmentOverviews(2));
    expect(store.getActions()).toContainEqual(
      AchievementActions.updateGoalProgress(2, {
        uuid: 'unmet',
        count: 2,
        targetCount: 2,
        completed: true,
      }),
    );
  });

  test('warns when the user or the goal is missing', () => {
    setup(Role.Staff);
    fireEvent.click(screen.getByRole('button', { name: 'Update Goal' }));

    expect(showWarningMessage).toHaveBeenCalledWith('Goal not selected');
    expect(showWarningMessage).toHaveBeenCalledWith('User not selected');
  });

  test('opens the prerequisites of a task', () => {
    setup(Role.Student);
    const task = screen.getByRole('heading', { name: 'PARENT' }).closest('li')!;
    fireEvent.click(screen.getByRole('heading', { name: 'PARENT' }));

    expect(within(task).getByRole('heading', { name: 'CHILD' })).toBeInTheDocument();
  });
});
