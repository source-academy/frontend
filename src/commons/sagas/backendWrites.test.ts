import { beforeEach, describe, expect, test, vi } from 'vitest';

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
import { type ChangeCase, testChanges } from './__fixtures__/requestCases';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const state = () => store.getState();

beforeEach(resetBackend);

const assessment = { id: 2 } as any;
const teams = [[{ label: 'Ann', value: { userId: 1 } }]] as any;
const config = { type: 'Quests', assessmentConfigId: 3 } as any;
const teamList = ['GET courses/1/admin/teams'];
const registrations = ['GET courses/1/admin/users'];

/** Changes that tell the user when they succeed */
const announced: ChangeCase[] = [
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
];

/** Changes that say nothing when they succeed */
const silent: ChangeCase[] = [
  {
    name: 'deleting an assessment configuration',
    action: actions.deleteAssessmentConfig(config),
    request: 'DELETE courses/1/admin/config/assessment_config/3',
  },
];

beforeEach(() => {
  store.dispatch(actions.updateAssessmentOverviews([{ id: 2 } as any]));
  answer('GET courses/1/admin/teams', { json: [] });
});

testChanges(announced, silent);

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
