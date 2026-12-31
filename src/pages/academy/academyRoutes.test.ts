import type { RouteObject } from 'react-router';
import { describe, expect, test, vi } from 'vitest';

import { Role } from '../../commons/application/ApplicationTypes';
import { academyRoutes } from './academyRoutes';

const session = vi.hoisted(() => ({ role: undefined as Role | undefined }));

vi.mock('../../commons/application/store', () => ({
  store: { getState: () => ({ session }) },
}));

const guardedPaths = (routes: RouteObject[], guards: any[] = []): [string, any[]][] =>
  routes.flatMap(route => {
    const all = [...guards, ...(route.middleware ?? [])];
    const own: [string, any[]][] = route.path && all.length > 0 ? [[route.path, all]] : [];
    return [...own, ...guardedPaths(route.children ?? [], all)];
  });

const isOpen = (guards: any[]) => {
  try {
    guards.forEach(guard => guard({ params: { courseId: '1' } }));
    return true;
  } catch {
    return false;
  }
};

const openTo = (role: Role | undefined) => {
  session.role = role;
  return guardedPaths(academyRoutes)
    .filter(([path, guards]) => path !== 'game' && isOpen(guards))
    .map(([path]) => path);
};

const staffPaths = [
  'control',
  'grading/:submissionId?/:questionId?',
  'gamesimulator',
  'teamformation',
  'teamformation/create',
  'teamformation/edit/:teamId?',
  'teamformation/import',
  'dashboard',
];

describe('guarded academy routes', () => {
  test('are closed to students and to users without a role', () => {
    expect(openTo(Role.Student)).toEqual([]);
    expect(openTo(undefined)).toEqual([]);
  });

  test('are open to staff, except those that manage the course', () => {
    expect(openTo(Role.Staff)).toEqual(staffPaths);
  });

  test('are all open to an admin', () => {
    expect(openTo(Role.Admin)).toEqual([...staffPaths, 'groundcontrol', 'adminpanel']);
  });
});

test('a closed page redirects to the not-found page of the course', () => {
  session.role = Role.Student;
  const [, guards] = guardedPaths(academyRoutes).find(([path]) => path === 'dashboard')!;

  let response: Response | undefined;
  try {
    guards[0]({ params: { courseId: '7' } });
  } catch (thrown) {
    response = thrown as Response;
  }
  expect(response?.headers.get('Location')).toBe('/courses/7/not-found');
});
