import {
  answer,
  dispatch,
  resetBackend,
  sent,
  sentRequests,
  store,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import Constants from 'src/commons/utils/Constants';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const navigate = vi.fn();

beforeEach(() => {
  resetBackend();
  store.dispatch(actions.updateReactRouter({ navigate } as any));
  Constants.authProviders.clear();
});

describe('signing in', () => {
  const login = 'POST auth/login';

  test('sends what the configured provider needs', async () => {
    Constants.authProviders.set('nus', {
      name: 'NUS',
      endpoint: 'https://auth.example/?client_id=abc',
      isDefault: true,
      type: 'OAUTH2',
    } as any);
    await dispatch(actions.fetchAuth('code', undefined));

    expect(sentRequests()[0].body).toEqual({
      code: 'code',
      provider: 'nus',
      client_id: 'abc',
      redirect_uri: `${window.location.origin}/login/callback`,
    });
  });

  test('is not attempted without a provider', async () => {
    await dispatch(actions.fetchAuth('code', undefined));

    expect(sent()).toEqual([]);
    expect(warnings()).not.toEqual([]);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  test('that is refused is explained, and goes back to the start', async () => {
    answer(login, { status: 400 });
    await dispatch(actions.fetchAuth('code', 'nus'));

    expect(sent()).toEqual([login]);
    expect(warnings()).toEqual(['Could not login. Please contact the module administrator.']);
    expect(navigate).toHaveBeenCalledWith('/');
  });
});

describe('fetching the user', () => {
  test('that fails changes nothing', async () => {
    const before = store.getState().session;
    answer('GET user', { status: 500 });
    await dispatch(actions.fetchUserAndCourse());

    expect(sent()).toEqual(['GET user']);
    expect(store.getState().session).toEqual(before);
    expect(warnings()).not.toEqual([]);
  });

  test('without any course does not look for one', async () => {
    answer('GET user', {
      json: { user: { userId: 1, name: 'Ann', courses: [] }, courseConfiguration: null },
    });
    await dispatch(actions.fetchUserAndCourse());

    expect(sent()).toEqual(['GET user']);
    expect(store.getState().session.name).toBe('Ann');
  });
});

describe('switching course', () => {
  const change = 'PUT user/latest_viewed_course';
  const load = 'GET user/latest_viewed_course';

  test('that is refused does not load the course', async () => {
    answer(change, { status: 400 });
    await dispatch(actions.updateLatestViewedCourse(3));

    expect(sent()).toEqual([change]);
    expect(store.getState().session.courseId).toBe(1);
    expect(warnings()).not.toEqual([]);
  });

  test('to one that cannot be loaded goes to the welcome page', async () => {
    answer(load, { status: 400 });
    await dispatch(actions.updateLatestViewedCourse(3));

    expect(sent()).toEqual([change, load]);
    expect(warnings()).toContain('Failed to load course!');
    expect(navigate).toHaveBeenCalledWith('/welcome');
  });
});

test.each([
  ['signing in', actions.fetchUserAndCourse(), 'GET user'],
  ['switching course', actions.updateLatestViewedCourse(3), 'GET user/latest_viewed_course'],
])('%s stores the assessment types of the course', async (_, action, request) => {
  const assessmentConfigurations = [{ type: 'Quests', assessmentConfigId: 3 }];
  answer(request, {
    json: {
      user: { userId: 1, courses: [] },
      courseRegistration: { courseId: 3 },
      courseConfiguration: { courseName: 'SICP' },
      assessmentConfigurations,
    },
  });
  await dispatch(action);

  expect(store.getState().session.assessmentConfigurations).toEqual(assessmentConfigurations);
});
