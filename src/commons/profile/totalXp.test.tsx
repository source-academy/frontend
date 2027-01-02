import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { mockAssessmentOverviews } from 'src/commons/mocks/AssessmentMocks';
import {
  answer,
  resetBackend,
  sent,
  settle,
  store,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import type { AchievementUser } from 'src/features/achievement/AchievementTypes';
import AchievementOverview from 'src/features/achievement/dashboard/AchievementOverview';
import { beforeEach, expect, test, vi } from 'vitest';

import Profile from './Profile';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const OWN = 'GET courses/1/user/total_xp';
const STUDENT = 'GET courses/1/admin/users/7/total_xp';
const student = { courseRegId: 7, name: 'Bob', username: 'bob', group: 'A' };

function Overview() {
  const userState = useState<AchievementUser | undefined>(undefined);
  return (
    <>
      <AchievementOverview name="Ann" userState={userState} />
      <button onClick={() => userState[1](student)}>Bob</button>
      <button onClick={() => userState[1]({ ...student, courseRegId: 5 })}>Myself</button>
    </>
  );
}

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

test('the achievements show the level of the user, then of a selected student', async () => {
  answer(OWN, { json: { totalXp: 1234 } });
  answer(STUDENT, { json: { totalXp: 3100 } });
  renderWithBackend(<Overview />);
  expect(await screen.findByText('Level 2')).toBeInTheDocument();
  expect(screen.getByText('234 / 1000 XP')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Bob' }));
  expect(await screen.findByText('Level 4')).toBeInTheDocument();
  expect(screen.getByText('100 / 1000 XP')).toBeInTheDocument();
});

test('a member of staff who selects themselves sees their own XP', async () => {
  answer(OWN, { json: { totalXp: 1234 } });
  renderWithBackend(<Overview />);
  fireEvent.click(screen.getByRole('button', { name: 'Myself' }));
  await settle();

  expect(screen.getByText('Level 2')).toBeInTheDocument();
  expect(new Set(sent())).toEqual(new Set([OWN]));
});
