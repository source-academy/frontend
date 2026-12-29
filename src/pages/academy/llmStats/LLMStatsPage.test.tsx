import { configureStore, type Middleware } from '@reduxjs/toolkit';
import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { defaultSession, Role } from 'src/commons/application/ApplicationTypes';
import { SessionsReducer } from 'src/commons/application/reducers/SessionsReducer';
import type { SessionState } from 'src/commons/application/types/SessionTypes';
import type { SourceActionType } from 'src/commons/utils/ActionsHelper';
import { Component as CourseLayout } from 'src/routes/courses/[course-id]/_layout';
import { describe, expect, test, vi } from 'vitest';

import { Component as LLMStatsPage } from './LLMStatsPage';

vi.mock('../../../commons/adminStats/LLMStatsTab', () => ({
  default: () => <div data-testid="llm-stats-tab" />,
}));

type CourseSetup = {
  role: Role;
  enableLlmGrading: boolean;
  hasLlmContent?: boolean;
};

const sessionFor = (courseId: number, course: CourseSetup): SessionState => ({
  ...defaultSession,
  courseId,
  role: course.role,
  enableLlmGrading: course.enableLlmGrading,
  hasLlmContent: course.hasLlmContent ?? false,
});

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
        const course = courses[courseId];
        api.dispatch(
          SessionActions.setCourseConfiguration({
            enableLlmGrading: course.enableLlmGrading,
            hasLlmContent: course.hasLlmContent ?? false,
          } as never),
        );
        api.dispatch(
          SessionActions.setCourseRegistration({
            courseId,
            role: course.role,
          } as never),
        );
      }, 10);
    }
    return result;
  };

const renderLlmStats = (
  initialCourseId: number,
  targetCourseId: number,
  courses: Record<number, CourseSetup>,
) => {
  const store = configureStore({
    reducer: { session: SessionsReducer as never },
    preloadedState: { session: sessionFor(initialCourseId, courses[initialCourseId]) },
    middleware: getDefault =>
      getDefault({ serializableCheck: false, immutableCheck: false }).concat(
        fakeCourseSwitch(courses),
      ),
  });
  const router = createMemoryRouter(
    [
      {
        path: '/courses/:courseId',
        Component: CourseLayout,
        children: [
          { path: 'llmstats', Component: LLMStatsPage },
          { path: 'not-found', element: <div data-testid="not-found" /> },
        ],
      },
    ],
    { initialEntries: [`/courses/${targetCourseId}/llmstats`] },
  );
  const visited: string[] = [];
  router.subscribe(state => visited.push(state.location.pathname));

  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );

  return { router, visited };
};

describe('LLMStatsPage access control', () => {
  test('renders LLMStatsTab for an admin when LLM grading is enabled, even without LLM content', async () => {
    renderLlmStats(1, 1, {
      1: { role: Role.Admin, enableLlmGrading: true, hasLlmContent: false },
    });

    expect(await screen.findByTestId('llm-stats-tab')).toBeInTheDocument();
  });

  test('redirects an admin to not-found when LLM grading is disabled', async () => {
    const { router } = renderLlmStats(1, 1, {
      1: { role: Role.Admin, enableLlmGrading: false },
    });

    expect(await screen.findByTestId('not-found')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/courses/1/not-found');
    expect(screen.queryByTestId('llm-stats-tab')).toBeNull();
  });

  test.each([Role.Student, Role.Staff])(
    'redirects %s to not-found even when LLM grading is enabled',
    async role => {
      const { router } = renderLlmStats(1, 1, {
        1: { role, enableLlmGrading: true },
      });

      expect(await screen.findByTestId('not-found')).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/courses/1/not-found');
      expect(screen.queryByTestId('llm-stats-tab')).toBeNull();
    },
  );

  test('allows switching from a course with LLM grading disabled to one with it enabled', async () => {
    const { router, visited } = renderLlmStats(1, 2, {
      1: { role: Role.Admin, enableLlmGrading: false },
      2: { role: Role.Admin, enableLlmGrading: true },
    });

    expect(await screen.findByTestId('llm-stats-tab')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/courses/2/llmstats');
    expect(visited).not.toContain('/courses/2/not-found');
  });

  test('allows switching from a student course to an admin course with LLM grading enabled', async () => {
    const { router, visited } = renderLlmStats(1, 2, {
      1: { role: Role.Student, enableLlmGrading: false },
      2: { role: Role.Admin, enableLlmGrading: true },
    });

    expect(await screen.findByTestId('llm-stats-tab')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/courses/2/llmstats');
    expect(visited).not.toContain('/courses/2/not-found');
  });

  test('redirects when switching from a course with LLM grading enabled to one with it disabled', async () => {
    const { router } = renderLlmStats(1, 2, {
      1: { role: Role.Admin, enableLlmGrading: true },
      2: { role: Role.Admin, enableLlmGrading: false },
    });

    await waitFor(() => expect(screen.getByTestId('not-found')).toBeInTheDocument());
    expect(router.state.location.pathname).toBe('/courses/2/not-found');
    expect(screen.queryByTestId('llm-stats-tab')).toBeNull();
  });

  test('redirects when switching from an admin course to a student course with LLM grading enabled', async () => {
    const { router } = renderLlmStats(1, 2, {
      1: { role: Role.Admin, enableLlmGrading: true },
      2: { role: Role.Student, enableLlmGrading: true },
    });

    await waitFor(() => expect(screen.getByTestId('not-found')).toBeInTheDocument());
    expect(router.state.location.pathname).toBe('/courses/2/not-found');
    expect(screen.queryByTestId('llm-stats-tab')).toBeNull();
  });
});
