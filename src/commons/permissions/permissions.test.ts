import { describe, expect, test } from 'vitest';

import { Role } from '../application/ApplicationTypes';
import { canBeRemovedFromCourse, permissionsFor } from './permissions';

const allowed = (role: Role | undefined) =>
  Object.entries(permissionsFor(role))
    .filter(([, isAllowed]) => isAllowed)
    .map(([permission]) => permission);

const staffPermissions = [
  'canAttemptUnreleased',
  'canExportLeaderboard',
  'canGrade',
  'canManageAchievements',
  'canManageTeams',
  'canSubmitLate',
  'canUseGameSimulator',
  'canViewDashboard',
];

describe('permissionsFor', () => {
  test('allows nothing to a student or to a user without a role', () => {
    expect(allowed(Role.Student)).toEqual([]);
    expect(allowed(undefined)).toEqual([]);
  });

  test('allows staff everything but managing the course', () => {
    expect(allowed(Role.Staff)).toEqual(staffPermissions);
  });

  test('allows an admin everything', () => {
    expect(allowed(Role.Admin).sort()).toEqual([...staffPermissions, 'canManageCourse'].sort());
  });
});

test('only admins cannot be removed from a course', () => {
  expect(canBeRemovedFromCourse(Role.Admin)).toBe(false);
  expect(canBeRemovedFromCourse(Role.Staff)).toBe(true);
  expect(canBeRemovedFromCourse(Role.Student)).toBe(true);
});
