import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { renderAt } from '../utils/__fixtures__/renderAt';
import MobileHamburger from './MobileHamburger';

const homeLink = (courseId?: number) => {
  renderAt(<MobileHamburger navlinks={[]} />, {
    state: { session: { courseId, courseShortName: 'CS1101S' } },
  });
  return screen.getByRole('link').getAttribute('href');
};

test('the title links to the course', () => {
  expect(homeLink(7)).toBe('/courses/7');
});

test('the title links to the welcome page without a course', () => {
  expect(homeLink(undefined)).toBe('/welcome');
});
