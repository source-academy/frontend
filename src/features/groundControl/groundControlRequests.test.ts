import {
  answer,
  dispatch,
  resetBackend,
  sent,
  sentRequests,
  store,
  successes,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { type ChangeCase, testChanges } from 'src/commons/sagas/__fixtures__/requestCases';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import GroundControlActions from './GroundControlActions';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

beforeEach(resetBackend);
beforeEach(() => {
  store.dispatch(actions.updateAssessmentOverviews([{ id: 2 } as any]));
});

const overviews = ['GET courses/1/assessments'];
const refused = 'Error while communicating with backend: 400 ';
const update = (name: string, action: { type: string }, body: unknown): ChangeCase => ({
  name,
  action,
  request: 'POST courses/1/admin/assessments/2',
  body,
  then: overviews,
});

const announced: ChangeCase[] = [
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

testChanges(announced);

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

const mission = () => new File(['<xml/>'], 'mission.xml');

describe.each([
  ...announced,
  {
    name: 'uploading an assessment',
    action: GroundControlActions.uploadAssessment(mission(), false, 3),
    request: 'POST courses/1/admin/assessments',
  },
])('$name', ({ action, request }) => {
  test.each([
    [400, '', [refused, "Couldn't reach our servers. Are you online?"]],
    [409, 'Taken', ['Taken']],
  ])('answered with %i says so, and nothing else happens', async (status, text, messages) => {
    answer(request, { status, text });
    await dispatch(action);

    expect(sent()).toEqual([request]);
    expect(warnings()).toEqual(messages);
    expect(successes()).toEqual([]);
  });
});

test('an upload answered with anything else only fetches the assessments again', async () => {
  answer('POST courses/1/admin/assessments', { text: 'Skipped' });
  await dispatch(GroundControlActions.uploadAssessment(mission(), false, 3));

  expect(sent()).toEqual(['POST courses/1/admin/assessments', ...overviews]);
  expect(successes()).toEqual([]);
  expect(warnings()).toEqual([]);
});
