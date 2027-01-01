import { screen } from '@testing-library/react';
import { Role } from 'src/commons/application/ApplicationTypes';
import { renderAt } from 'src/commons/utils/__fixtures__/renderAt';
import { expect, test, vi } from 'vitest';

import { Component as AchievementDashboard } from './AchievementDashboard';

vi.mock('./AchievementManualEditor', () => ({
  default: () => <div>manual editor</div>,
}));

test.each([
  [Role.Student, false],
  [Role.Staff, true],
  [Role.Admin, true],
])('the manual editor is offered to %s: %s', (role, isOffered) => {
  renderAt(<AchievementDashboard />, { state: { session: { role } } });
  expect(screen.queryByText('manual editor') !== null).toBe(isOffered);
});
