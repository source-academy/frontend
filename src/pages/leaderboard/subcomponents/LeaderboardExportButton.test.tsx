import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { Role } from '../../../commons/application/ApplicationTypes';
import { renderAt } from '../../../commons/utils/__fixtures__/renderAt';
import LeaderboardExportButton from './LeaderboardExportButton';

test.each([
  [Role.Student, false],
  [Role.Staff, true],
  [Role.Admin, true],
])('export is offered to %s: %s', (role, isOffered) => {
  renderAt(<LeaderboardExportButton type="overall" />, { state: { session: { role } } });
  expect(screen.queryByText('Export as CSV') !== null).toBe(isOffered);
});
