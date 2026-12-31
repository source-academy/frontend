import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { renderAt } from '../../../../commons/utils/__fixtures__/renderAt';
import TeamFormationActions from './TeamFormationActions';

test('"Edit" links to the form of the team', () => {
  renderAt(<TeamFormationActions teamId={3} />, { state: { session: { courseId: 7 } } });
  expect(screen.getByRole('link').getAttribute('href')).toBe('/courses/7/teamformation/edit/3');
});
