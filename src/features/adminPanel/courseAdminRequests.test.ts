import {
  answer,
  dispatch,
  resetBackend,
  sent,
  settle,
  store,
  successes,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import AcademyActions from 'src/features/academy/AcademyActions';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const navigate = vi.fn();

beforeEach(() => {
  resetBackend();
  store.dispatch(actions.updateReactRouter({ navigate } as any));
});

test('a saved configuration is not given to the course that the user has moved to', async () => {
  store.dispatch(actions.updateCourseConfig({ courseName: 'New' }));
  store.dispatch(actions.setCourseRegistration({ courseId: 2 }));
  await settle();

  expect(store.getState().session.courseName).not.toBe('New');
  expect(successes()).toHaveLength(1);
});

test.each([
  ['the configuration', actions.updateCourseConfig({ courseName: 'New' }), { courseName: 'New' }],
  ['the default language', WorkspaceActions.changeDefaultLanguage(3), { sourceChapter: 3 }],
  [
    'a research preference',
    actions.updateCourseResearchAgreement(true),
    { agreedToResearch: true },
  ],
])('%s is stored once saved', async (_, action, stored) => {
  await dispatch(action);

  expect(store.getState().session).toMatchObject(stored);
});

test('the assessment types are stored as the backend has them once saved', async () => {
  const types = [{ type: 'Quests', assessmentConfigId: 3 }] as any;
  answer('GET courses/1/admin/config/assessment_configs', { json: types });
  await dispatch(actions.updateAssessmentConfigs([]));

  expect(store.getState().session.assessmentConfigurations).toEqual(types);
});

describe('creating a course', () => {
  const create = AcademyActions.createCourse({ courseName: 'New' });
  const user = {
    json: {
      user: { userId: 1, courses: [{ courseId: 6, courseName: 'New' }] },
      courseRegistration: { courseId: 6 },
      courseConfiguration: {},
    },
  };
  const assessmentTypes = 'PUT courses/6/admin/config/assessment_configs';

  test('ends on the page of the new course', async () => {
    answer('GET user', user);
    await dispatch(create);

    expect(navigate).toHaveBeenCalledWith('/courses/6');
    // The rest of the registration is loaded by the course page
    expect(store.getState().session).toMatchObject({
      role: 'student',
      courses: [{ courseId: 6, courseName: 'New' }],
    });
  });

  test('stops if the backend refuses it', async () => {
    answer('POST config/create', { status: 400 });
    await dispatch(create);

    expect(sent()).toEqual(['POST config/create']);
    expect(warnings()).not.toEqual([]);
    expect(successes()).toEqual([]);
  });

  test('stops if the new course cannot be fetched', async () => {
    answer('GET user', { status: 400 });
    await dispatch(create);

    expect(sent()).toEqual(['POST config/create', 'GET user']);
    expect(warnings()).toContain('An error occurred. Please try again.');
    expect(successes()).toEqual([]);
  });

  test('is not announced if its first assessment type is refused', async () => {
    answer('GET user', user);
    answer(assessmentTypes, { status: 400 });
    await dispatch(create);

    expect(sent()).toEqual(['POST config/create', 'GET user', assessmentTypes]);
    expect(warnings()).not.toEqual([]);
    expect(successes()).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
  });
});

test('a conflict over new users is reported in the words of the backend', async () => {
  answer('PUT courses/1/admin/users', { status: 409, text: 'Already enrolled' });
  await dispatch(AcademyActions.addNewUsersToCourse([], 'provider'));

  expect(warnings()).toEqual(['Already enrolled']);
  expect(successes()).toEqual([]);
});
