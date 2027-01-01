import { Role } from 'src/commons/application/ApplicationTypes';
import {
  answer,
  dispatch,
  resetBackend,
  sent,
  store,
  successes,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const navigate = vi.fn();

beforeEach(() => {
  resetBackend();
  navigate.mockClear();
  store.dispatch(actions.updateReactRouter({ navigate } as any));
  store.dispatch(actions.updateWorkspace('grading', { currentQuestion: 1 } as any));
  store.dispatch(
    actions.updateGrading(3, {
      answers: [{ question: { id: 2 }, grade: { xp: 10 } }],
    } as any),
  );
});

const grade = () => store.getState().session.gradings[3].answers[0].grade;

const GRADE = 'POST courses/1/admin/grading/3/2';
const AUTOGRADE = 'POST courses/1/admin/grading/3/2/autograde';
const refusedBy = (status: number) => `Error while communicating with backend: ${status} `;
const OFFLINE = "Couldn't reach our servers. Are you online?";

describe('saving a grade', () => {
  test('is not open to a student', async () => {
    store.dispatch(actions.setCourseRegistration({ role: Role.Student }));
    await dispatch(actions.submitGrading(3, 2, 5, 'good'));

    expect(sent()).toEqual([]);
    expect(warnings()).toEqual(['Only staff can submit answers.']);
  });

  test.each([
    [400, '', [refusedBy(400), OFFLINE]],
    [409, 'Taken', ['Taken']],
  ])('that is answered with %i is reported, and not stored', async (status, text, messages) => {
    answer(GRADE, { status, text });
    await dispatch(actions.submitGrading(3, 2, 5, 'good'));

    expect(warnings()).toEqual(messages);
    expect(successes()).toEqual([]);
    expect(grade()).toEqual({ xp: 10 });
  });

  test('and continuing leads to the next question', async () => {
    await dispatch(actions.submitGradingAndContinue(3, 2, 5, 'good'));

    expect(grade()).toMatchObject({ xp: 10, xpAdjustment: 5, comments: 'good' });
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/courses/1/grading/3/2');
  });
});

describe('regrading an answer', () => {
  test('that is queued is said to be', async () => {
    await dispatch(actions.reautogradeAnswer(3, 2));

    expect(successes()).toEqual(['Autograde job queued successfully.']);
  });

  test.each([
    [400, [refusedBy(400), 'Failed to queue autograde job.']],
    [409, ['Failed to queue autograde job.']],
    [500, [refusedBy(500), 'Failed to queue autograde job.']],
  ])('that is answered with %i is reported', async (status, messages) => {
    answer(AUTOGRADE, { status });
    await dispatch(actions.reautogradeAnswer(3, 2));

    expect(warnings()).toEqual(messages);
    expect(successes()).toEqual([]);
  });
});

test('a submission that cannot be fetched leaves what was stored', async () => {
  const before = store.getState().session.gradings;
  answer('GET courses/1/admin/grading/3', { status: 500 });
  await dispatch(actions.fetchGrading(3));

  expect(sent()).toEqual(['GET courses/1/admin/grading/3']);
  expect(warnings()).toEqual([refusedBy(500)]);
  expect(store.getState().session.gradings).toEqual(before);
});
