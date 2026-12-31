import { describe, expect, test } from 'vitest';

import { Role } from '../../application/ApplicationTypes';
import {
  assessmentTypesToNavlinkInfo,
  getAcademyNavbarRightInfo,
} from './academyNavigationBarUtils';

const enabled = (role: Role | undefined) =>
  getAcademyNavbarRightInfo({ isEnrolledInACourse: true, courseId: 7, role })
    .filter(entry => !entry.disabled)
    .map(entry => entry.to);

const staffLinks = [
  '/courses/7/dashboard',
  '/courses/7/teamformation',
  '/courses/7/grading',
  '/courses/7/gamesimulator',
];

describe('staff links of the navigation bar', () => {
  test('are all disabled for students and users without a role', () => {
    expect(enabled(Role.Student)).toEqual([]);
    expect(enabled(undefined)).toEqual([]);
  });

  test('are enabled for staff, except those that manage the course', () => {
    expect(enabled(Role.Staff)).toEqual(staffLinks);
  });

  test('are all enabled for an admin', () => {
    expect(enabled(Role.Admin)).toEqual([
      '/courses/7/groundcontrol',
      ...staffLinks,
      '/courses/7/adminpanel',
    ]);
  });
});

test('assessment types link to their listing in the course', () => {
  const links = assessmentTypesToNavlinkInfo({
    assessmentTypes: ['Missions', 'Path Quests'],
    courseId: 7,
    isEnrolledInACourse: true,
  });
  expect(links.map(link => link.to)).toEqual(['/courses/7/missions', '/courses/7/path_quests']);
});
