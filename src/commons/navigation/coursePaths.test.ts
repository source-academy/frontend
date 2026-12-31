import { matchRoutes } from 'react-router';
import { describe, expect, test } from 'vitest';

import { academyRoutes } from '../../pages/academy/academyRoutes';
import { getFullAcademyRouterConfig } from '../../routes/router-config';
import { coursePaths } from './coursePaths';

const paths = coursePaths(7);

test('builds the URLs of a course', () => {
  expect(paths.course).toBe('/courses/7');
  expect(paths.assessment('Path Quests')).toBe('/courses/7/path_quests');
  expect(paths.assessment('Missions', 3, 0)).toBe('/courses/7/missions/3/0');
  expect(paths.grading()).toBe('/courses/7/grading');
  expect(paths.grading(3, 1)).toBe('/courses/7/grading/3/1');
  expect(paths.contestLeaderboard()).toBe('/courses/7/leaderboard/contests');
});

describe('the academy router', () => {
  const routes = getFullAcademyRouterConfig({ isLoggedIn: true, courseId: 7, academyRoutes });
  // An index route has no path of its own, so the nearest one above it names the page
  const matched = (url: string) =>
    matchRoutes(routes, url)
      ?.map(match => match.route.path)
      .findLast(path => path !== undefined);
  const assessments = ':assessmentConfigType/:assessmentId?/:questionId?';

  test.each([
    [paths.achievements, 'achievements'],
    [`${paths.achievements}/control`, 'control'],
    [paths.adminPanel, 'adminpanel'],
    [paths.dashboard, 'dashboard'],
    [paths.game, 'game'],
    [paths.gameSimulator, 'gamesimulator'],
    [paths.groundControl, 'groundcontrol'],
    [paths.leaderboard, 'leaderboard'],
    [paths.overallLeaderboard, 'overall'],
    [paths.contestLeaderboard(4, 'score'), 'contests/:contestId?/:leaderboardType'],
    [paths.teamFormation, 'teamformation'],
    [paths.teamEditing(3), 'teamformation/edit/:teamId?'],
    [paths.grading(), 'grading/:submissionId?/:questionId?'],
    [paths.grading(3, 1), 'grading/:submissionId?/:questionId?'],
    [paths.assessment('Missions'), assessments],
    [paths.assessment('Missions', 3, 0), assessments],
    [paths.notFound, assessments],
  ])('shows %s with the route %s', (url, route) => {
    expect(matched(url)).toBe(route);
  });
});
