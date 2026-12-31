import { act, fireEvent, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { renderAt } from '../../../../commons/utils/__fixtures__/renderAt';
import { Component as TeamFormationForm } from './TeamFormationForm';

const state = {
  session: {
    courseId: 7,
    assessmentOverviews: [{ id: 2, title: 'Runes', maxTeamSize: 2 }] as any,
    students: [{ userId: 5, name: 'Bob', username: 'e0001' }] as any,
    teamFormationOverviews: [{ teamId: 3, assessmentId: 2, studentIds: [5] }] as any,
  },
};

test.each(['Back', 'Submit'])('"%s" leads back to the teams', async button => {
  const { pathname } = renderAt(<TeamFormationForm />, {
    path: '/courses/:courseId/teamformation/edit/:teamId',
    url: '/courses/7/teamformation/edit/3',
    state,
  });
  await act(async () => fireEvent.click(screen.getByText(button)));
  expect(pathname()).toBe('/courses/7/teamformation');
});
