import type { RouteObject } from 'react-router';
import { describe, expect, test } from 'vitest';

import { getFullAcademyRouterConfig } from './router-config';

const session = { name: 'Bob', isLoggedIn: true, courseId: 7 };

const redirectOf = (middleware: RouteObject['middleware'] = []) => {
  try {
    middleware.forEach(guard => (guard as () => void)());
  } catch (response) {
    return (response as Response).headers.get('Location');
  }
  return null;
};

const rootRoutes = () => getFullAcademyRouterConfig(session).at(-1)!.children!;

describe('a user with a course', () => {
  test('is sent from the root to their course', () => {
    const index = rootRoutes().find(route => route.index)!;
    expect(redirectOf(index.middleware)).toBe('/courses/7');
  });

  test('is sent from the welcome page to their course', () => {
    const welcome = rootRoutes().find(route => route.path === 'welcome')!;
    expect(redirectOf(welcome.middleware)).toBe('/courses/7');
  });
});
