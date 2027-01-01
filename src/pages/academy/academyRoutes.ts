import { memoize } from 'lodash-es';
import type { LoaderFunction, MiddlewareFunction, RouteObject } from 'react-router';
import { redirect } from 'react-router';
import type { AssessmentConfiguration } from 'src/commons/assessment/AssessmentTypes';
import { coursePages, coursePaths } from 'src/commons/navigation/coursePaths';
import { type Permission, permissionsFor } from 'src/commons/permissions/permissions';
import { assessmentTypeLink } from 'src/commons/utils/ParamParseHelper';
import { assessmentRegExp } from 'src/features/academy/AcademyTypes';
import { createRoutes } from 'src/routes/route-utils';

import { store } from '../../commons/application/store';
import {
  contestLeaderboardLoader,
  leaderboardLoader,
} from '../leaderboard/subcomponents/LeaderboardUtils';

const Assessment = () => import('../../features/assessments/overview/Assessment');
const Game = () => import('../../routes/courses/[course-id]/game');
const OverallLeaderboard = () => import('../../routes/courses/[course-id]/leaderboard/overall');
const ContestLeaderboardWrapper = () =>
  import('../../routes/courses/[course-id]/leaderboard/contests/[contest-id]/[leaderboard-type]');
const NotFound = () => import('../../routes/not-found');

// Memoized for efficiency. Relies on immutability of Redux store to ensure
// that `assessmentConfigurations` is not mutated, thereby ensuring correct
// caching behavior.
const buildAssessmentRoutes = memoize(
  (assessmentConfigurations: AssessmentConfiguration[] = []) => {
    return assessmentConfigurations?.reduce(
      (acc: Record<string, AssessmentConfiguration>, config) => {
        acc[assessmentTypeLink(config.type)] = config;
        return acc;
      },
      {},
    );
  },
);

const checkAssessmentTypeLoader = (({ params }) => {
  const { assessmentConfigurations } = store.getState().session;
  const assessmentRoutes = buildAssessmentRoutes(assessmentConfigurations);

  const requestedType = params['assessmentConfigType'];
  for (const type of Object.keys(assessmentRoutes)) {
    if (requestedType == type) {
      return assessmentRoutes[type];
    }
  }
  // Note: Middleware resolves relative paths from the root,
  // while Loader resolves relative paths from the parent route,
  // so here, it's fine to just redirect to `not-found` without prefixing
  return redirect(coursePages.notFound);
}) satisfies LoaderFunction;

const commonAcademyRoutes: RouteObject[] = [
  {
    index: true,
    lazy: async () => ({
      Component: (await import('../../routes/courses/[course-id]/_index')).default,
    }),
  },
  {
    path: coursePages.game,
    middleware: [
      ({ params: { courseId } }) => {
        const state = store.getState();
        if (!state.session.enableGame) {
          throw redirect(coursePaths(courseId).notFound);
        }
        return null;
      },
    ],
    lazy: Game,
  },
  {
    path: `:assessmentConfigType/${assessmentRegExp}`,
    loader: checkAssessmentTypeLoader,
    lazy: Assessment,
  },
  {
    path: coursePages.achievements,
    children: [
      {
        index: true,
        lazy: () => import('../../features/achievement/dashboard/AchievementDashboard'),
      },
      {
        path: 'control',
        lazy: () => import('../../features/achievement/control/AchievementControl'),
        middleware: [ensurePermission('canManageAchievements')],
      },
    ],
  },
  {
    path: coursePages.leaderboard,
    loader: leaderboardLoader,
    children: [
      { path: 'overall', lazy: OverallLeaderboard },
      {
        path: 'contests/:contestId?/:leaderboardType',
        loader: contestLeaderboardLoader,
        lazy: ContestLeaderboardWrapper,
      },
    ],
  },
  { path: '*', lazy: NotFound },
];

function ensurePermission(permission: Permission) {
  return (({ params: { courseId } }) => {
    const { role } = store.getState().session;
    if (!permissionsFor(role)[permission]) {
      throw redirect(coursePaths(courseId).notFound);
    }
    return null;
  }) satisfies MiddlewareFunction;
}

function guardedRoutes(permission: Permission, pages: Parameters<typeof createRoutes>[0]) {
  return { middleware: [ensurePermission(permission)], children: createRoutes(pages) };
}

const restrictedRoutes: RouteObject[] = [
  guardedRoutes('canGrade', {
    [`${coursePages.grading}/:submissionId?/:questionId?`]: () =>
      import('../../features/grading/overview/Grading'),
  }),
  guardedRoutes('canUseGameSimulator', {
    [coursePages.gameSimulator]: () => import('../../routes/courses/[course-id]/game-simulator'),
  }),
  guardedRoutes('canManageTeams', {
    [coursePages.teamFormation]: () => import('../../routes/courses/[course-id]/team-formation'),
    [`${coursePages.teamFormation}/create`]: () =>
      import('./teamFormation/subcomponents/TeamFormationForm'),
    [`${coursePages.teamFormation}/edit/:teamId?`]: () =>
      import('./teamFormation/subcomponents/TeamFormationForm'),
    [`${coursePages.teamFormation}/import`]: () =>
      import('../../routes/courses/[course-id]/team-formation/import'),
  }),
  guardedRoutes('canViewDashboard', {
    [coursePages.dashboard]: () => import('../../routes/courses/[course-id]/dashboard'),
  }),
  guardedRoutes('canManageCourse', {
    [coursePages.groundControl]: () => import('../../routes/courses/[course-id]/ground-control'),
    [coursePages.adminPanel]: () => import('../../routes/courses/[course-id]/admin-panel'),
  }),
];

export const academyRoutes: RouteObject[] = [...commonAcademyRoutes, ...restrictedRoutes];
