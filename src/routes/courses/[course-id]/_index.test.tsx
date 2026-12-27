import { configureStore, type Middleware } from '@reduxjs/toolkit';
import { render, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { defaultSession, Role } from 'src/commons/application/ApplicationTypes';
import { SessionsReducer } from 'src/commons/application/reducers/SessionsReducer';
import type { SessionState } from 'src/commons/application/types/SessionTypes';
import { mockAssessmentConfigurations } from 'src/commons/mocks/AssessmentMocks';
import type { SourceActionType } from 'src/commons/utils/ActionsHelper';
import { describe, expect, test } from 'vitest';

import IndexPage from './_index';
import { Component as CourseLayout } from './_layout';

type CourseSetup = Pick<SessionState, 'enableGame' | 'assessmentConfigurations'>;
type State = { session: SessionState };

const gameCourse: CourseSetup = { enableGame: true, assessmentConfigurations: [] };
const missionsCourse: CourseSetup = {
  enableGame: false,
  assessmentConfigurations: [mockAssessmentConfigurations[0][0]],
};

const sessionFor = (courseId: number, course: CourseSetup): SessionState => ({
  ...defaultSession,
  ...course,
  courseId,
  role: Role.Student,
});

// Stands in for the saga that handles `updateLatestViewedCourse`: it loads the course's
// configuration and registration into the session some time after the action is dispatched.
const fakeCourseSwitch =
  (courses: Record<number, CourseSetup>): Middleware =>
  api =>
  next =>
  action => {
    const result = next(action);
    if ((action as SourceActionType).type === SessionActions.updateLatestViewedCourse.type) {
      const { courseId } = (action as ReturnType<typeof SessionActions.updateLatestViewedCourse>)
        .payload;
      setTimeout(() => {
        api.dispatch(SessionActions.setCourseConfiguration(courses[courseId]));
        api.dispatch(SessionActions.setCourseRegistration({ courseId }));
      }, 10);
    }
    return result;
  };

const switchCourses = async (from: CourseSetup, to: CourseSetup) => {
  const store = configureStore<State, SourceActionType, Middleware[]>({
    reducer: { session: SessionsReducer },
    preloadedState: { session: sessionFor(1, from) },
    middleware: getDefault =>
      getDefault({ serializableCheck: false, immutableCheck: false }).concat(
        fakeCourseSwitch({ 1: from, 2: to }),
      ),
  });
  const router = createMemoryRouter(
    [
      {
        path: '/courses/:courseId',
        Component: CourseLayout,
        children: [
          { index: true, Component: IndexPage },
          { path: 'game', element: <div>game</div> },
          { path: 'missions', element: <div>missions</div> },
          { path: 'not-found', element: <div>not found</div> },
        ],
      },
    ],
    { initialEntries: ['/courses/2'] },
  );
  const visited: string[] = [];
  router.subscribe(state => visited.push(state.location.pathname));

  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  await waitFor(() => expect(router.state.location.pathname).not.toBe('/courses/2'));
  return { visited, finalPath: router.state.location.pathname };
};

// The landing page of the new course is decided from the new course's configuration, never from
// the previous course's, which is what the session still holds right after navigating.
describe('switching courses', () => {
  test('from a course with a game to one without', async () => {
    const { visited, finalPath } = await switchCourses(gameCourse, missionsCourse);
    expect(finalPath).toBe('/courses/2/missions');
    expect(visited).not.toContain('/courses/2/game');
  });

  test('from a course without a game to one with', async () => {
    const { visited, finalPath } = await switchCourses(missionsCourse, gameCourse);
    expect(finalPath).toBe('/courses/2/game');
    expect(visited).not.toContain('/courses/2/missions');
  });
});

test.each([Role.Student, Role.Admin])(
  'exam landing page for %s preserves access to assessments',
  async role => {
    const store = configureStore<State, SourceActionType>({
      reducer: { session: SessionsReducer },
      preloadedState: {
        session: { ...sessionFor(1, missionsCourse), enableGame: true, enableExamMode: true, role },
      },
    });
    const router = createMemoryRouter(
      [
        {
          path: '/courses/:courseId',
          children: [
            { index: true, Component: IndexPage },
            { path: 'game', element: <div>game</div> },
            { path: 'missions', element: <div>missions</div> },
          ],
        },
      ],
      { initialEntries: ['/courses/1'] },
    );
    render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>,
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        role === Role.Student ? '/courses/1/missions' : '/courses/1/game',
      ),
    );
  },
);
