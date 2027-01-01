import { beforeEach, describe, expect, test, vi } from 'vitest';

import DashboardActions from '../../features/dashboard/DashboardActions';
import LeaderboardActions from '../../features/leaderboard/LeaderboardActions';
import { actions } from '../utils/ActionsHelper';
import {
  answer,
  dispatch,
  resetBackend,
  sent,
  sentRequests,
  store,
  warnings,
} from './__fixtures__/fakeBackend';

vi.mock('../utils/Constants', async importOriginal => {
  const original = await importOriginal<typeof import('../utils/Constants')>();
  return {
    ...original,
    default: { ...original.default, useBackend: true, backendUrl: 'http://backend' },
  };
});

const state = () => store.getState();

beforeEach(resetBackend);

type Case = {
  name: string;
  action: { type: string };
  request: string;
  json: unknown;
  stored: () => unknown;
  expected: unknown;
};

const leaderboardRow = { rank: 1, name: 'Ann', username: 'e1', total_xp: 50 };
const contestRow = {
  rank: 1,
  student_name: 'Ann',
  student_username: 'e1',
  final_score: 9,
  answer: 'code',
  submission_id: 3,
};
const contestEntry = {
  rank: 1,
  name: 'Ann',
  username: 'e1',
  score: 9,
  avatar: '',
  code: 'code',
  submissionId: 3,
  votingId: 8,
};
const summary = { cols: ['groupName'], rows: [{ groupName: 'A' }] };
const team = {
  teamId: 1,
  assessmentId: 2,
  assessmentName: 'Mission',
  assessmentType: 'Missions',
  studentIds: [1],
  studentNames: ['Ann'],
};

const cases: Case[] = [
  {
    name: 'the assessment overviews, without their counts',
    action: actions.fetchAssessmentOverviews(),
    request: 'GET courses/1/assessments',
    json: [{ id: 1, title: 'One', gradedCount: 1, questionCount: 2 }],
    stored: () => state().session.assessmentOverviews,
    expected: [{ id: 1, title: 'One' }],
  },
  {
    name: 'the course configuration',
    action: actions.fetchCourseConfig(),
    request: 'GET courses/1/config',
    json: { config: { courseName: 'SICP' } },
    stored: () => state().session.courseName,
    expected: 'SICP',
  },
  {
    name: 'the assessment configurations',
    action: actions.fetchAssessmentConfigs(),
    request: 'GET courses/1/admin/config/assessment_configs',
    json: [{ type: 'Quests', assessmentConfigId: 2 }],
    stored: () => state().session.assessmentConfigurations,
    expected: [{ type: 'Quests', assessmentConfigId: 2 }],
  },
  {
    name: 'the course registrations',
    action: actions.fetchAdminPanelCourseRegistrations(),
    request: 'GET courses/1/admin/users',
    json: [{ courseRegId: 2, username: 'e1' }],
    stored: () => state().session.userCourseRegistrations,
    expected: [{ courseRegId: 2, username: 'e1' }],
  },
  {
    name: 'the total XP of the user',
    action: actions.fetchTotalXp(),
    request: 'GET courses/1/user/total_xp',
    json: { totalXp: 120 },
    stored: () => state().session.xp,
    expected: 120,
  },
  {
    name: 'the total XP of a student',
    action: actions.fetchTotalXpAdmin(7),
    request: 'GET courses/1/admin/users/7/total_xp',
    json: { totalXp: 130 },
    stored: () => state().session.xp,
    expected: 130,
  },
  {
    name: 'the teams, latest assessment first',
    action: actions.fetchTeamFormationOverviews(),
    request: 'GET courses/1/admin/teams',
    json: [team, { ...team, teamId: 2, assessmentId: 3, extra: true }],
    stored: () => state().session.teamFormationOverviews,
    expected: [{ ...team, teamId: 2, assessmentId: 3 }, team],
  },
  {
    name: 'the team of the user for an assessment',
    action: actions.fetchTeamFormationOverview(2),
    request: 'GET courses/1/team/2',
    json: { ...team, extra: true },
    stored: () => state().session.teamFormationOverview,
    expected: team,
  },
  {
    name: 'the students who can form teams',
    action: actions.fetchStudents(),
    request: 'GET courses/1/admin/users/teamformation',
    json: [{ userId: 1, name: 'Ann' }],
    stored: () => state().session.students,
    expected: [{ userId: 1, name: 'Ann' }],
  },
  {
    name: 'the grading summary',
    action: DashboardActions.fetchGroupGradingSummary(),
    request: 'GET courses/1/admin/grading/summary',
    json: summary,
    stored: () => state().dashboard.gradingSummary,
    expected: summary,
  },
  {
    name: 'a page of the overall leaderboard',
    action: LeaderboardActions.getOverallLeaderboardXP(3, 25),
    request: 'GET courses/1/leaderboards/xp?offset=50&page_size=25',
    json: { users: [leaderboardRow], total_count: 60 },
    stored: () => state().leaderboard.paginatedUserXp,
    expected: {
      rows: [{ rank: 1, name: 'Ann', username: 'e1', xp: 50, avatar: '', achievements: '' }],
      userCount: 60,
    },
  },
  {
    name: 'the scores of a contest',
    action: LeaderboardActions.getAllContestScores(4, 10),
    request: 'GET courses/1/assessments/4/contest_score_leaderboard?count=10',
    json: { leaderboard: [contestRow], voting_id: 8 },
    stored: () => state().leaderboard.contestScore,
    expected: [contestEntry],
  },
  {
    name: 'the popular votes of a contest',
    action: LeaderboardActions.getAllContestPopularVotes(4, 10),
    request: 'GET courses/1/assessments/4/contest_popular_leaderboard?count=10',
    json: { leaderboard: [contestRow], voting_id: 8 },
    stored: () => state().leaderboard.contestPopularVote,
    expected: [contestEntry],
  },
  {
    name: 'the contests',
    action: LeaderboardActions.getContests(),
    request: 'GET courses/1/all_contests',
    json: [{ contest_id: 4, title: 'Runes' }],
    stored: () => state().leaderboard.contests,
    expected: [{ contest_id: 4, title: 'Runes' }],
  },
  {
    name: 'the users of the achievement pages',
    action: actions.getUsers(),
    request: 'GET courses/1/admin/users',
    json: [{ name: 'Ann', courseRegId: 2, group: 'A', username: 'e1', role: 'student' }],
    stored: () => state().achievement.users,
    expected: [{ name: 'Ann', courseRegId: 2, group: 'A', username: 'e1' }],
  },
  {
    name: 'the assessments of a student',
    action: actions.getUserAssessmentOverviews(2),
    request: 'GET courses/1/admin/users/2/assessments',
    json: [{ id: 1, gradedCount: 1, questionCount: 2 }],
    stored: () => state().achievement.assessmentOverviews,
    expected: [{ id: 1 }],
  },
];

describe('what is fetched', () => {
  test.each(cases)('$name is stored', async ({ action, request, json, stored, expected }) => {
    answer(request, { json });
    await dispatch(action);
    expect(sentRequests()).toEqual([{ request, token: 'access' }]);
    expect(stored()).toEqual(expected);
  });

  test.each(cases)(
    '$name stays as it was when the backend fails',
    async ({ action, request, stored }) => {
      const before = stored();
      answer(request, { status: 500 });
      await dispatch(action);
      expect(sent()).toEqual([request]);
      expect(stored()).toEqual(before);
      expect(warnings()).not.toEqual([]);
    },
  );
});

test('an assessment is cleaned up as it is stored', async () => {
  answer('GET courses/1/assessments/9', {
    json: {
      id: 9,
      questions: [
        {
          id: 1,
          type: 'programming',
          grader: null,
          gradedAt: null,
          prepend: null,
          library: { chapter: 1, external: { name: 'runes' }, globals: { two: '1 + 1' } },
        },
      ],
    },
  });
  await dispatch(actions.fetchAssessment(9));
  const [question] = state().session.assessments[9].questions as any[];
  expect(question).toMatchObject({
    autogradingResults: [],
    prepend: '',
    postpend: '',
    testcases: [],
    library: { external: { name: 'RUNES' }, globals: [['two', 2]] },
  });
  expect(question).not.toHaveProperty('grader');
  expect(question).not.toHaveProperty('gradedAt');
});

test('a password unlocks an assessment', async () => {
  answer('POST courses/1/assessments/10/unlock', { json: { id: 10, questions: [] } });
  await dispatch(actions.fetchAssessment(10, 'secret'));
  expect(sentRequests()[0].body).toEqual({ password: 'secret' });
  expect(state().session.assessments[10]).toMatchObject({ id: 10 });
});

test('staff fetch the assessment of a student', async () => {
  answer('GET courses/1/admin/users/2/assessments/11', { json: { id: 11, questions: [] } });
  await dispatch(actions.fetchAssessmentAdmin(11, 2));
  expect(state().session.assessments[11]).toMatchObject({ id: 11 });
});

test('a submission is fetched for grading', async () => {
  const library = { chapter: 1, external: { name: 'NONE' }, globals: {} };
  answer('GET courses/1/admin/grading/12', {
    json: {
      enable_llm_grading: false,
      assessment: { id: 1 },
      answers: [
        {
          id: 3,
          student: { id: 2 },
          question: { id: 4, type: 'programming', library, maxXp: 10 },
          grade: { xp: 5, xpAdjustment: 1, comments: 'ok', grader: null },
          ai_comments: { response: 'a|||b' },
        },
      ],
    },
  });
  await dispatch(actions.fetchGrading(12));
  const [graded] = state().session.gradings[12].answers;
  expect(graded.question).toMatchObject({ id: 4, prepend: '', postpend: '', testcases: [] });
  expect(graded.grade).toEqual({ xp: 5, xpAdjustment: 1, comments: 'ok' });
  expect(graded.ai_comments).toEqual(['a', 'b']);
});

test('notifications are stored with the title of their assessment', async () => {
  answer('GET courses/1/notifications', {
    json: [{ id: 1, type: 'new', assessment_id: 2, assessment: { type: 'Quests', title: 'Q' } }],
  });
  await dispatch(actions.fetchNotifications());
  expect(state().session.notifications).toEqual([
    { id: 1, type: 'new', assessment_id: 2, assessment_type: 'Quests', assessment_title: 'Q' },
  ]);
});

test('achievements are stored with their dates read', async () => {
  answer('GET courses/1/achievements', {
    json: [{ uuid: 'a', release: '2027-01-02T00:00:00Z', deadline: null, view: {} }],
  });
  await dispatch(actions.getAchievements());
  expect(state().achievement.achievements).toMatchObject([
    {
      uuid: 'a',
      title: '',
      release: new Date('2027-01-02T00:00:00Z'),
      deadline: undefined,
      view: { coverImage: '', completionText: '', description: '' },
    },
  ]);
});

test.each([
  ['the user', actions.getOwnGoals(), 'GET courses/1/self/goals'],
  ['a student', actions.getGoals(2), 'GET courses/1/admin/users/2/goals'],
])('the goals of %s are stored with their completion worked out', async (_, action, request) => {
  answer(request, { json: [{ uuid: 'g', meta: { type: 'Manual' }, count: 2, targetCount: 2 }] });
  await dispatch(action);
  expect(sent()).toEqual([request]);
  expect(state().achievement.goals).toMatchObject([{ uuid: 'g', text: '', completed: true }]);
});

test('nothing is asked about a course when none is selected', async () => {
  store.dispatch(actions.logOut());
  await dispatch(actions.fetchAssessmentOverviews());
  expect(sent()).toEqual([]);
  expect(warnings()).not.toEqual([]);
});

describe('signing in', () => {
  test('exchanges the code for tokens, then fetches the user and the course', async () => {
    answer('POST auth/login', { json: { access_token: 'new', refresh_token: 'newer' } });
    answer('GET user', {
      json: {
        user: { userId: 1, name: 'Ann', courses: [] },
        courseRegistration: { courseId: 2, role: 'student' },
        courseConfiguration: { courseName: 'SICP' },
        assessmentConfigurations: [],
      },
    });
    await dispatch(actions.fetchAuth('the code', 'provider'));
    expect(sentRequests()).toEqual([
      { request: 'POST auth/login', body: { code: 'the code', provider: 'provider' } },
      { request: 'GET user', token: 'new' },
    ]);
    expect(state().session).toMatchObject({
      refreshToken: 'newer',
      name: 'Ann',
      courseId: 2,
      courseName: 'SICP',
    });
  });

  test('without a latest course picks the first one of the user', async () => {
    answer('GET user', {
      json: { user: { userId: 1, courses: [{ courseId: 4 }] }, courseConfiguration: null },
    });
    await dispatch(actions.fetchUserAndCourse());
    expect(sent().slice(0, 2)).toEqual(['GET user', 'PUT user/latest_viewed_course']);
    expect(sentRequests()[1].body).toEqual({ courseId: 4 });
  });

  test('is renewed with the refresh token when the access token has expired', async () => {
    answer('GET courses/1/user/total_xp', { status: 401 }, { json: { totalXp: 7 } });
    answer('POST auth/refresh', { json: { access_token: 'new', refresh_token: 'newer' } });
    await dispatch(actions.fetchTotalXp());
    expect(sentRequests()).toEqual([
      { request: 'GET courses/1/user/total_xp', token: 'access' },
      { request: 'POST auth/refresh', body: { refresh_token: 'refresh' } },
      { request: 'GET courses/1/user/total_xp', token: 'new' },
    ]);
    expect(state().session).toMatchObject({ xp: 7, accessToken: 'new' });
  });

  test('ends when the tokens cannot be renewed', async () => {
    answer('GET courses/1/user/total_xp', { status: 401 });
    answer('POST auth/refresh', { status: 401 });
    await dispatch(actions.fetchTotalXp());
    expect(state().session.accessToken).toBeUndefined();
    expect(warnings()).not.toEqual([]);
  });
});
