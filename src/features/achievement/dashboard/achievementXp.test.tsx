import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { answer, resetBackend, sent } from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { beforeEach, expect, test, vi } from 'vitest';

import type { AchievementUser } from '../AchievementTypes';
import AchievementOverview from './AchievementOverview';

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

beforeEach(resetBackend);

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

test('a member of staff who selects themselves sees their own XP again', async () => {
  answer(OWN, { json: { totalXp: 1234 } });
  answer(STUDENT, { json: { totalXp: 3100 } });
  renderWithBackend(<Overview />);
  fireEvent.click(screen.getByRole('button', { name: 'Bob' }));
  await screen.findByText('Level 4');
  fireEvent.click(screen.getByRole('button', { name: 'Myself' }));

  expect(await screen.findByText('Level 2')).toBeInTheDocument();
  expect(new Set(sent())).toEqual(new Set([OWN, STUDENT]));
});
