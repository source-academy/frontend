import { screen } from '@testing-library/react';
import { mockAssessmentOverviews } from 'src/commons/mocks/AssessmentMocks';
import { answer, resetBackend, store, warnings } from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, expect, test, vi } from 'vitest';

import Profile from './Profile';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const OWN = 'GET courses/1/user/total_xp';

const openProfile = () => {
  store.dispatch(actions.setUser({ userId: 1, name: 'Ann', courses: [{ courseId: 1 }] } as any));
  store.dispatch(actions.updateAssessmentOverviews(mockAssessmentOverviews));
  answer('GET courses/1/assessments', { json: mockAssessmentOverviews });
  renderWithBackend(<Profile isOpen onClose={() => {}} />);
};

beforeEach(resetBackend);

test('the profile shows the total XP of the user', async () => {
  answer(OWN, { json: { totalXp: 1234 } });
  openProfile();

  await vi.waitFor(() =>
    expect(screen.getByTestId('profile-total-value')).toHaveTextContent(/^1234 \//),
  );
});

test('the profile shows no XP, and says why, when it cannot be fetched', async () => {
  answer(OWN, { status: 500 });
  openProfile();

  await vi.waitFor(() => expect(warnings()).toHaveLength(1));
  expect(screen.getByTestId('profile-total-value')).toHaveTextContent(/^0 \//);
});
