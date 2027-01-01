import { type MiddlewareFunction, redirect, replace, type RouteObject } from 'react-router';
import { store } from 'src/commons/application/store';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import Constants from 'src/commons/utils/Constants';
import { offersNoLanguage } from 'src/features/directory/courseLanguages';

import { createRoutes } from './route-utils';

const RootLayout = () => import('./_layout');
const Login = () => import('../features/login/Login');
const Playground = () => import('../features/playground/Playground');
const MissionControl = () => import('./mission-control/[assessment-id]/[question-id]');

/**
 * A course without languages has no Playground. A link to a program still opens: it names what it
 * runs in.
 */
const playgroundMiddleware: MiddlewareFunction = ({ request, params }) => {
  const hasProgram = !!params.playgroundCode || !!new URL(request.url).hash || !!location.hash;
  if (!hasProgram && offersNoLanguage(store.getState().session.languageConfig)) {
    throw redirect('/');
  }
  return null;
};

const commonRoutes: RouteObject = {
  lazy: RootLayout,
  children: [
    ...createRoutes({
      contributors: () => import('./contributors'),
      'callback/github': () => import('./callback/github'),
      features: () => import('./features'),
      '*': () => import('./not-found'),
    }),
    {
      path: ':textbook',
      lazy: () => import('./textbook/_layout'),
      children: [{ path: ':section', lazy: () => import('./textbook/[section]') }],
    },
  ],
};

export const playgroundOnlyRouterConfig: RouteObject[] = [
  commonRoutes,
  {
    lazy: RootLayout,
    children: [
      { index: true, loader: () => replace('/playground') },
      { path: 'playground', lazy: Playground },
    ],
  },
];

const loginRoutes: RouteObject[] = [
  {
    path: 'nus_login',
    lazy: Login,
    middleware: [
      () => {
        if (Constants.hasNusAuthProviders) {
          return null;
        }
        throw redirect('/login');
      },
    ],
    children: [{ index: true, lazy: () => import('./nus-login') }],
  },
  {
    lazy: RootLayout,
    children: [
      { path: 'login/vscode_callback', lazy: () => import('./login/vscode-callback') },
      {
        path: 'login',
        lazy: Login,
        children: [
          {
            index: true,
            middleware: [
              () => {
                if (Constants.hasDefaultAuthProviders) {
                  return null;
                }
                throw redirect('/nus_login');
              },
            ],
            lazy: () => import('./login'),
          },
          { path: 'callback', lazy: () => import('./login/callback') },
        ],
      },
    ],
  },
];

export const getFullAcademyRouterConfig = ({
  name,
  isLoggedIn,
  courseId,
  academyRoutes = [],
}: {
  name?: string;
  isLoggedIn: boolean;
  courseId?: number | null;
  academyRoutes?: RouteObject[];
}): RouteObject[] => {
  const welcomeMiddleware = (() => {
    if (name === undefined) {
      throw redirect('/login');
    }
    if (courseId !== null && courseId !== undefined) {
      throw redirect(coursePaths(courseId!).course);
    }
    return null;
  }) satisfies MiddlewareFunction;

  const homePageRedirect = (() => {
    if (!isLoggedIn) {
      throw redirect('/login');
    }
    if (courseId == null) {
      throw redirect('/welcome');
    }
    return null;
  }) satisfies MiddlewareFunction;

  return [
    commonRoutes,
    ...loginRoutes,
    {
      lazy: RootLayout,
      children: [
        {
          index: true,
          middleware: [
            homePageRedirect,
            () => {
              throw replace(coursePaths(courseId!).course);
            },
          ],
        },
        {
          path: 'welcome',
          middleware: [welcomeMiddleware],
          lazy: () => import('./welcome'),
        },
        {
          path: 'courses',
          middleware: [
            () => {
              throw redirect('/');
            },
          ],
        },
        {
          middleware: [
            () => {
              const state = store.getState();
              if (!state.session.name) {
                throw redirect('/login');
              }
              if (state.session.role == undefined) {
                throw redirect('/welcome');
              }
              return null;
            },
          ],
          children: [
            {
              lazy: () => import('./_chatbot/_layout'),
              children: [
                {
                  path: coursePaths(':courseId').course,
                  lazy: () => import('./courses/[course-id]/_layout'),
                  children: academyRoutes,
                },
                {
                  path: 'playground/:playgroundCode?',
                  lazy: Playground,
                  middleware: [playgroundMiddleware],
                },
              ],
            },
          ],
        },
        { path: 'mission-control/:assessmentId?/:questionId?', lazy: MissionControl },
      ],
    },
  ];
};
