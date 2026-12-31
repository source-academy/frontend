import { memoize } from 'lodash-es';
import type { LoaderFunction, MiddlewareFunction, RouteObject } from 'react-router';
import { redirect } from 'react-router';
import type { AssessmentConfiguration } from 'src/commons/assessment/AssessmentTypes';
import { type Permission, permissionsFor } from 'src/commons/permissions/permissions';
import { assessmentTypeLink } from 'src/commons/utils/ParamParseHelper';
import { assessmentRegExp } from 'src/features/academy/AcademyTypes';
import { createRoutes } from 'src/routes/route-utils';

import { store } from '../../commons/application/store';
import {
  contestLeaderboardLoader,
  leaderboardLoader,
} from '../leaderboard/subcomponents/LeaderboardUtils';

const notFoundPath = 'not-found';

const Assessment = () => import('../../commons/assessment/Assessment');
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
  return redirect(notFoundPath);
}) satisfies LoaderFunction;

const commonAcademyRoutes: RouteObject[] = [
  {
    index: true,
    lazy: async () => ({
      Component: (await import('../../routes/courses/[course-id]/_index')).default,
    }),
  },
  {
    path: 'game',
    middleware: [
      ({ params: { courseId } }) => {
        const state = store.getState();
        if (!state.session.enableGame) {
          throw redirect(`/courses/${courseId}/${notFoundPath}`);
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
    path: 'achievements',
    children: [
      { index: true, lazy: () => import('../achievement/subcomponents/AchievementDashboard') },
      {
        path: 'control',
        lazy: () => import('../achievement/control/AchievementControl'),
        middleware: [ensurePermission('canManageAchievements')],
      },
    ],
  },
  {
    path: 'leaderboard',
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
      throw redirect(`/courses/${courseId}/${notFoundPath}`);
    }
    return null;
  }) satisfies MiddlewareFunction;
}

function guardedRoutes(permission: Permission, pages: Parameters<typeof createRoutes>[0]) {
  return { middleware: [ensurePermission(permission)], children: createRoutes(pages) };
}

const restrictedRoutes: RouteObject[] = [
  guardedRoutes('canGrade', {
    'grading/:submissionId?/:questionId?': () => import('./grading/Grading'),
  }),
  guardedRoutes('canUseGameSimulator', {
    gamesimulator: () => import('../../routes/courses/[course-id]/game-simulator'),
  }),
  guardedRoutes('canManageTeams', {
    teamformation: () => import('../../routes/courses/[course-id]/team-formation'),
    'teamformation/create': () => import('./teamFormation/subcomponents/TeamFormationForm'),
    'teamformation/edit/:teamId?': () => import('./teamFormation/subcomponents/TeamFormationForm'),
    'teamformation/import': () => import('../../routes/courses/[course-id]/team-formation/import'),
  }),
  guardedRoutes('canViewDashboard', {
    dashboard: () => import('../../routes/courses/[course-id]/dashboard'),
  }),
  guardedRoutes('canManageCourse', {
    groundcontrol: () => import('../../routes/courses/[course-id]/ground-control'),
    adminpanel: () => import('../../routes/courses/[course-id]/admin-panel'),
  }),
];

export const academyRoutes: RouteObject[] = [...commonAcademyRoutes, ...restrictedRoutes];
