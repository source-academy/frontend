import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { act } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { type OverallState, Role } from 'src/commons/application/ApplicationTypes';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import { assertType, type DeepPartial } from 'src/commons/utils/TypeHelper';
import { queryClient } from 'src/queryClient';
import { expect, test } from 'vitest';

import {
  type AssessmentConfiguration,
  type AssessmentOverview,
  AssessmentStatuses,
} from '../assessment/AssessmentTypes';
import { assessmentQueries } from '../assessment/queries';
import { mockAssessmentOverviews } from '../mocks/AssessmentMocks';
import Profile, { type ProfileProps } from './Profile';

const mockNoClosedAssessmentOverviews = mockAssessmentOverviews.filter(
  item => item.status !== AssessmentStatuses.submitted,
);

const assessmentConfigurations: AssessmentConfiguration[] = [
  'Missions',
  'Quests',
  'Paths',
  'Contests',
  'Others',
].map((c, i) => ({
  assessmentConfigId: i,
  type: c,
  isManuallyGraded: false,
  isGradingAutoPublished: false,
  displayInDashboard: false,
  isMinigame: false,
  hasTokenCounter: false,
  hasVotingFeatures: false,
  hoursBeforeEarlyXpDecay: 0,
  earlySubmissionXp: 0,
  isAutosaveEnabled: true,
}));

const createProfileWithStore = (
  assessmentOverviews: AssessmentOverview[],
  storeOverrides?: DeepPartial<OverallState>,
) => {
  queryClient.setQueryData(assessmentQueries.overviews(1).queryKey, assessmentOverviews);
  const props = assertType<ProfileProps>()({
    isOpen: true,
    onClose: () => {},
  });
  const mockStore = mockInitialStore(storeOverrides);

  return (
    <Provider store={mockStore}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Profile {...props} />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
};

test('Profile renders correctly when there are no closed assessments', async () => {
  const profile = createProfileWithStore(mockNoClosedAssessmentOverviews, {
    session: {
      name: 'yeet',
      role: Role.Student,
      courseId: 1,
      assessmentConfigurations,
    },
  });
  await act(() => render(profile));

  // Expect the placeholder <div> to be rendered
  const placeholders = screen.getAllByTestId('profile-placeholder');
  expect(placeholders).toHaveLength(1);
  expect(placeholders[0].textContent).toEqual(
    'There are no closed assessments to render grade and XP of.',
  );

  // Expect none of the other wrapper HTML <div> elements to be rendered
  expect(screen.queryAllByTestId('profile-progress')).toHaveLength(0);
  expect(screen.queryAllByTestId('profile-callouts')).toHaveLength(0);
});

test('Profile renders correctly when there are closed and graded, or closed and not manually graded assessments', async () => {
  // Only closed and graded, and closed and not manually graded assessments will be rendered in the Profile
  const profile = createProfileWithStore(mockAssessmentOverviews, {
    session: {
      name: 'yeeet',
      role: Role.Staff,
      courseId: 1,
      assessmentConfigurations,
    },
  });
  await act(() => render(profile));

  // Expect the placeholder <div> to NOT be rendered
  expect(screen.queryAllByTestId('profile-placeholder')).toHaveLength(0);

  // Expect the correct number of each of the other HTML elements to be rendered
  ['profile-spinner', 'profile-type', 'profile-total-value', 'profile-percentage'].forEach(
    testId => {
      expect(screen.queryAllByTestId(testId)).toHaveLength(1);
    },
  );

  const numProfileCards = mockAssessmentOverviews.filter(item => item.isGradingPublished).length;

  [
    'profile-summary-navlink',
    'profile-summary-callout',
    'profile-xp-details',
    'profile-title',
    'profile-value',
  ].forEach(testId => {
    expect(screen.queryAllByTestId(testId)).toHaveLength(numProfileCards);
  });

  // Including profile spinner
  expect(screen.queryAllByRole('progressbar')).toHaveLength(numProfileCards + 1);
});
