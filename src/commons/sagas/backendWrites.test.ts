import { beforeEach, describe, expect, test, vi } from 'vitest';

import AcademyActions from '../../features/academy/AcademyActions';
import GroundControlActions from '../../features/groundControl/GroundControlActions';
import { Role } from '../application/ApplicationTypes';
import { actions } from '../utils/ActionsHelper';
import WorkspaceActions from '../workspace/WorkspaceActions';
import {
  answer,
  dispatch,
  resetBackend,
  sent,
  sentRequests,
  store,
  successes,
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
  body?: unknown;
  /** What is fetched again afterwards */
  then?: string[];
};

const assessment = { id: 2 } as any;
const teams = [[{ label: 'Ann', value: { userId: 1 } }]] as any;
const config = { type: 'Quests', assessmentConfigId: 3 } as any;
const progress = { uuid: 'g', count: 1, targetCount: 1, completed: true };
const overviews = ['GET courses/1/assessments'];
const teamList = ['GET courses/1/admin/teams'];
const registrations = ['GET courses/1/admin/users'];
const update = (name: string, action: { type: string }, body: unknown): Case => ({
  name,
  action,
  request: 'POST courses/1/admin/assessments/2',
  body,
  then: overviews,
});

/** Changes that tell the user when they succeed */
const announced: Case[] = [
  {
    name: 'submitting an assessment',
    action: actions.submitAssessment(2),
    request: 'POST courses/1/assessments/2/submit',
  },
  {
    name: 'creating teams',
    action: actions.createTeam(assessment, teams),
    request: 'POST courses/1/admin/teams',
    body: { team: { assessment_id: 2, student_ids: [[{ userId: 1 }]] } },
    then: teamList,
  },
  {
    name: 'changing a team',
    action: actions.updateTeam(4, assessment, teams),
    request: 'PUT courses/1/admin/teams/4',
    body: { teamId: 4, assessmentId: 2, student_ids: [[{ userId: 1 }]] },
    then: teamList,
  },
  {
    name: 'deleting a team',
    action: actions.deleteTeam(4),
    request: 'DELETE courses/1/admin/teams/4',
    body: { teamId: 4 },
    then: teamList,
  },
  {
    name: 'changing the course configuration',
    action: actions.updateCourseConfig({ courseName: 'New' }),
    request: 'PUT courses/1/admin/config',
    body: { courseName: 'New', enableStories: false },
  },
  {
    name: 'changing the default language',
    action: WorkspaceActions.changeDefaultLanguage(3),
    request: 'PUT courses/1/admin/config',
    body: { sourceChapter: 3, enableStories: false },
  },
  {
    name: 'changing the assessment configurations',
    action: actions.updateAssessmentConfigs([config]),
    request: 'PUT courses/1/admin/config/assessment_configs',
    body: { assessmentConfigs: [config] },
    then: ['GET courses/1/admin/config/assessment_configs'],
  },
  {
    name: 'adding users',
    action: AcademyActions.addNewUsersToCourse([{ username: 'e1' } as any], 'provider'),
    request: 'PUT courses/1/admin/users',
    body: { users: [{ username: 'e1' }], provider: 'provider' },
    then: registrations,
  },
  {
    name: 'agreeing to research',
    action: actions.updateCourseResearchAgreement(true),
    request: 'PUT courses/1/user/research_agreement',
    body: { agreedToResearch: true },
  },
  {
    name: 'changing a role',
    action: actions.updateUserRole(2, Role.Admin),
    request: 'PUT courses/1/admin/users/2/role',
    body: { role: Role.Admin },
    then: registrations,
  },
  {
    name: 'removing a user',
    action: actions.deleteUserCourseRegistration(2),
    request: 'DELETE courses/1/admin/users/2',
    then: registrations,
  },
  {
    name: 'regrading an answer',
    action: actions.reautogradeAnswer(2, 3),
    request: 'POST courses/1/admin/grading/2/3/autograde',
  },
  update(
    'changing the dates of an assessment',
    GroundControlActions.changeDateAssessment(2, 'open', 'close'),
    { openAt: 'open', closeAt: 'close' },
  ),
  update('changing a team size', GroundControlActions.changeTeamSizeAssessment(2, 3), {
    maxTeamSize: 3,
  }),
  update('publishing', GroundControlActions.publishAssessment(true, 2), { isPublished: true }),
  update('unpublishing', GroundControlActions.publishAssessment(false, 2), { isPublished: false }),
  update('configuring', GroundControlActions.configureAssessment(2, true, false, true), {
    hasVotingFeatures: true,
    hasTokenCounter: false,
    isAutosaveEnabled: true,
  }),
  update('assigning entries for voting', GroundControlActions.assignEntriesForVoting(2), {
    assignEntriesForVoting: true,
  }),
  {
    name: 'deleting an assessment',
    action: GroundControlActions.deleteAssessment(2),
    request: 'DELETE courses/1/admin/assessments/2',
    then: overviews,
  },
  {
    name: 'publishing all grades',
    action: GroundControlActions.publishGradingAll(2),
    request: 'POST courses/1/admin/grading/2/publish_all_grades',
    then: overviews,
  },
  {
    name: 'unpublishing all grades',
    action: GroundControlActions.unpublishGradingAll(2),
    request: 'POST courses/1/admin/grading/2/unpublish_all_grades',
    then: overviews,
  },
];

/** Changes that say nothing when they succeed */
const silent: Case[] = [
  {
    name: 'deleting an assessment configuration',
    action: actions.deleteAssessmentConfig(config),
    request: 'DELETE courses/1/admin/config/assessment_config/3',
  },
  {
    name: 'saving goal progress',
    action: actions.updateOwnGoalProgress(progress),
    request: 'POST courses/1/self/goals/g/progress',
    body: { progress },
  },
  {
    name: 'saving achievements',
    action: actions.bulkUpdateAchievements([]),
    request: 'PUT courses/1/admin/achievements',
    body: { achievements: [] },
  },
  {
    name: 'saving goals',
    action: actions.bulkUpdateGoals([
      { uuid: 'g', text: 'G', meta: { type: 'Manual', targetCount: 2 } } as any,
    ]),
    request: 'PUT courses/1/admin/goals',
    body: {
      goals: [
        {
          uuid: 'g',
          text: 'G',
          type: 'Manual',
          targetCount: 2,
          meta: { type: 'Manual', targetCount: 2 },
        },
      ],
    },
  },
  {
    name: 'removing an achievement',
    action: actions.removeAchievement('a'),
    request: 'DELETE courses/1/admin/achievements/a',
    body: { uuid: 'a' },
  },
  {
    name: 'removing a goal',
    action: actions.removeGoal('g'),
    request: 'DELETE courses/1/admin/goals/g',
    body: { uuid: 'g' },
  },
];

beforeEach(() => {
  store.dispatch(actions.updateAssessmentOverviews([{ id: 2 } as any]));
  answer('GET courses/1/admin/teams', { json: [] });
});

describe('a change', () => {
  test.each([...announced, ...silent])(
    '$name is sent, and what it affects is fetched again',
    async ({ action, request, body, then = [] }) => {
      await dispatch(action);
      const [first, ...rest] = sentRequests();
      expect(first).toEqual({ request, token: 'access', ...(body !== undefined && { body }) });
      expect(rest.map(r => r.request)).toEqual(then);
      expect(warnings()).toEqual([]);
    },
  );

  test.each(announced)('$name tells the user', async ({ action }) => {
    await dispatch(action);
    expect(successes()).toHaveLength(1);
  });

  test.each([...announced, ...silent])(
    '$name that the backend refuses is reported and changes nothing',
    async ({ action, request }) => {
      const { session } = state();
      answer(request, { status: 400, text: 'No' });
      await dispatch(action);
      expect(sent()).toEqual([request]);
      expect(successes()).toEqual([]);
      expect(warnings()).not.toEqual([]);
      expect(state().session).toEqual(session);
    },
  );
});

test('a conflict is reported in the words of the backend', async () => {
  answer('POST courses/1/admin/teams', { status: 409, text: 'Already in a team' });
  await dispatch(actions.createTeam(assessment, teams));
  expect(warnings()).toContain('Already in a team');
});

test('a submitted assessment is marked so', async () => {
  await dispatch(actions.submitAssessment(2));
  expect(state().session.assessmentOverviews).toMatchObject([{ id: 2, status: 'submitted' }]);
});

test('a spreadsheet of teams is uploaded as the students it names', async () => {
  const file = new File(['ann,bob,nobody\n'], 'teams.csv');
  const students = [
    { username: 'ann', name: 'Ann' },
    { username: 'bob', name: 'Bob' },
  ] as any[];
  await dispatch(actions.bulkUploadTeam(assessment, file, students));
  await vi.waitFor(() => expect(sent()).toContain(teamList[0]));
  expect(sentRequests()[0].body).toEqual({
    team: { assessment_id: 2, student_ids: [students] },
  });
  expect(successes()).toHaveLength(1);
});

test.each([
  ['OK', 'Uploaded successfully!'],
  ['Force Update OK', 'Assessment force updated successfully!'],
])('an uploaded assessment answered with %s says so', async (text, message) => {
  const file = new File(['<xml/>'], 'mission.xml');
  answer('POST courses/1/admin/assessments', { text });
  await dispatch(GroundControlActions.uploadAssessment(file, true, 3));
  const form = sentRequests()[0].body as FormData;
  expect(form.get('forceUpdate')).toBe('true');
  expect(form.get('assessmentConfigId')).toBe('3');
  expect(form.get('assessment[file]')).toMatchObject({ name: 'mission.xml' });
  expect(successes()).toEqual([message]);
});

describe('an answer', () => {
  const answerRequest = 'POST courses/1/assessments/question/4/answer';

  beforeEach(() => {
    store.dispatch(actions.updateAssessment({ id: 2, questions: [{ id: 4 }] } as any));
    store.dispatch(WorkspaceActions.updateCurrentAssessmentId(2, 0));
  });

  test('is saved', async () => {
    await dispatch(actions.submitAnswer(4, 7));
    expect(sentRequests()[0]).toMatchObject({ request: answerRequest, body: { answer: '7' } });
    expect(state().session.assessments[2].questions).toEqual([{ id: 4, answer: 7 }]);
    expect(state().workspaces.assessment.saveStatus).toBe('saved');
  });

  test('that is refused is marked as not saved', async () => {
    answer(answerRequest, { status: 400 });
    await dispatch(actions.submitAnswer(4, 'code'));
    expect(state().workspaces.assessment.saveStatus).toBe('saveFailed');
  });

  test('is checked for a newer copy', async () => {
    answer('POST courses/1/assessments/question/4/answerLastModified', {
      json: { lastModified: true },
    });
    const save = vi.fn();
    await dispatch(actions.checkAnswerLastModifiedAt(4, 'then', save));
    expect(sentRequests()[0].body).toEqual({ lastModifiedAt: 'then' });
    expect(save).toHaveBeenCalledWith(true);
  });
});

test('a grade is saved', async () => {
  store.dispatch(
    actions.updateGrading(2, {
      enable_llm_grading: false,
      assessment: {} as any,
      answers: [{ question: { id: 3 }, grade: { xp: 5 } } as any],
    }),
  );
  await dispatch(actions.submitGrading(2, 3, -1, 'Nearly'));
  expect(sentRequests()[0]).toMatchObject({
    request: 'POST courses/1/admin/grading/2/3',
    body: { grading: { xpAdjustment: -1, comments: 'Nearly' } },
  });
  expect(state().session.gradings[2].answers[0].grade).toMatchObject({
    xp: 5,
    xpAdjustment: -1,
    comments: 'Nearly',
  });
});

test.each([
  [200, 'success'],
  [400, 'warning'],
])('regrading answered with %i is reported as a %s', async (status, intent) => {
  answer('POST courses/1/admin/grading/2/3/autograde', { status });
  await dispatch(actions.reautogradeAnswer(2, 3));
  expect(intent === 'success' ? successes() : warnings()).not.toEqual([]);
});

test('acknowledged notifications are removed and reported to the backend', async () => {
  store.dispatch(actions.updateNotifications([{ id: 1 } as any, { id: 2 } as any]));
  await dispatch(actions.acknowledgeNotifications(all => all.filter(n => n.id === 1)));
  expect(sentRequests()[0]).toMatchObject({
    request: 'POST courses/1/notifications/acknowledge',
    body: { notificationIds: [1] },
  });
  expect(state().session.notifications).toEqual([{ id: 2 }]);
});

test('setting the progress of a student fetches their goals again', async () => {
  await dispatch(actions.updateGoalProgress(2, progress));
  expect(sent()).toEqual([
    'POST courses/1/admin/users/2/goals/g/progress',
    'GET courses/1/admin/users/2/goals',
  ]);
});

test('switching course fetches the new one', async () => {
  answer('GET user/latest_viewed_course', {
    json: {
      courseRegistration: { courseId: 3 },
      courseConfiguration: { courseName: 'Other' },
      assessmentConfigurations: [],
    },
  });
  await dispatch(actions.updateLatestViewedCourse(3));
  expect(sent()).toEqual(['PUT user/latest_viewed_course', 'GET user/latest_viewed_course']);
  expect(state().session).toMatchObject({ courseId: 3, courseName: 'Other' });
});

test('creating a course gives it a first assessment type', async () => {
  answer('GET user', {
    json: {
      user: { userId: 1, courses: [] },
      courseRegistration: { courseId: 6 },
      courseConfiguration: {},
    },
  });
  await dispatch(AcademyActions.createCourse({ courseName: 'New' }));
  expect(sent()).toEqual([
    'POST config/create',
    'GET user',
    'PUT courses/6/admin/config/assessment_configs',
  ]);
  expect(sentRequests()[0].body).toEqual({ courseName: 'New', enableStories: false });
  expect(successes()).toHaveLength(1);
});
