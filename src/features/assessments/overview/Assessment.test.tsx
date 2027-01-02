import type { Store } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { type OverallState, Role } from 'src/commons/application/ApplicationTypes';
import type {
  AssessmentConfiguration,
  AssessmentOverview,
} from 'src/commons/assessment/AssessmentTypes';
import { assessmentQueries } from 'src/commons/assessment/queries';
import { mockAssessmentOverviews } from 'src/commons/mocks/AssessmentMocks';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import { renderTreeJson } from 'src/commons/utils/TestUtils';
import { expect, test } from 'vitest';

import Assessment from './Assessment';

const mockAssessmentConfig: AssessmentConfiguration = {
  assessmentConfigId: 1,
  type: 'Missions',
  isManuallyGraded: true,
  isGradingAutoPublished: false,
  displayInDashboard: true,
  isMinigame: false,
  hasTokenCounter: false,
  hasVotingFeatures: false,
  hoursBeforeEarlyXpDecay: 48,
  earlySubmissionXp: 200,
  isAutosaveEnabled: true,
};

const getOverriddenStore = (role?: Role) =>
  mockInitialStore({ session: { role } });

/** Without a course, nothing is fetched, and the page shows what is there already. */
const createTestComponent = (
  mockStore: Store<OverallState>,
  assessmentOverviews?: AssessmentOverview[],
) => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(assessmentQueries.overviews(undefined).queryKey, assessmentOverviews);
  const router = createMemoryRouter(
    [{ path: '/assessment', element: <Assessment />, loader: () => mockAssessmentConfig }],
    { initialEntries: ['/assessment'] },
  );
  return (
    <Provider store={mockStore}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </Provider>
  );
};

test('Assessment page "loading" content renders correctly', async () => {
  const mockStore = getOverriddenStore();
  const app = createTestComponent(mockStore);

  const tree = await renderTreeJson(app);
  expect(tree).toMatchSnapshot();

  await screen.findByText('Fetching assessment...');
});

test('Assessment page with 0 missions renders correctly', async () => {
  const mockStore = getOverriddenStore();
  const app = createTestComponent(mockStore, []);

  const tree = await renderTreeJson(app);
  expect(tree).toMatchSnapshot();

  await screen.findByText('There are no assessments.');
});

test('Assessment page with multiple loaded missions renders correctly', async () => {
  const mockStore = getOverriddenStore(Role.Staff);
  const app = createTestComponent(mockStore, mockAssessmentOverviews);

  const tree = await renderTreeJson(app);
  expect(tree).toMatchSnapshot();

  expect(await screen.findAllByTestId('Assessment-Attempt-Button')).toHaveLength(3);
});

test('Assessment page does not show attempt Button for upcoming assessments for student user', async () => {
  const mockStore = getOverriddenStore(Role.Student);
  const app = createTestComponent(mockStore, mockAssessmentOverviews);

  const tree = await renderTreeJson(app);
  expect(tree).toMatchSnapshot();

  expect(await screen.findAllByTestId('Assessment-Attempt-Button')).toHaveLength(2);
});

test('Assessment page leads back to the listing when the assessment id is not a number', async () => {
  const router = createMemoryRouter(
    [
      {
        path: '/courses/:courseId/missions/:assessmentId',
        element: <Assessment />,
        loader: () => mockAssessmentConfig,
      },
      { path: '*', element: null },
    ],
    { initialEntries: ['/courses/7/missions/abc'] },
  );
  render(
    <Provider store={mockInitialStore({ session: { courseId: 7 } })}>
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </Provider>,
  );
  await waitFor(() => expect(router.state.location.pathname).toBe('/courses/7/missions'));
});
