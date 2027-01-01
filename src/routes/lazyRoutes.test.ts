import type { RouteObject } from 'react-router';
import { expect, test } from 'vitest';

import { academyRoutes } from './academyRoutes';
import { getFullAcademyRouterConfig, playgroundOnlyRouterConfig } from './router-config';

const lazyRoutes = (routes: RouteObject[], above = ''): [string, () => Promise<any>][] =>
  routes.flatMap((route, index) => {
    const name = `${above}/${route.path ?? (route.index ? '(index)' : `(${index})`)}`;
    const own =
      typeof route.lazy === 'function' ? [[name, route.lazy] as [string, () => Promise<any>]] : [];
    return [...own, ...lazyRoutes(route.children ?? [], name)];
  });

const routes = [
  ...lazyRoutes(getFullAcademyRouterConfig({ isLoggedIn: true, academyRoutes })),
  ...lazyRoutes(playgroundOnlyRouterConfig, 'playground only'),
];

// Loading a page imports everything it shows
test.each(routes)('the page of %s can be loaded', { timeout: 30_000 }, async (_, lazy) => {
  const route = await lazy();
  expect(route.Component).toBeDefined();
});

// Tells a route wired to the wrong module from one wired to the right one
test('each route loads its own page', { timeout: 120_000 }, async () => {
  const pages = await Promise.all(
    routes.map(async ([name, lazy]) => `${name} → ${(await lazy()).Component.name}`),
  );
  expect(pages).toMatchInlineSnapshot(`
    [
      "/(0) → RootLayout",
      "/(0)/contributors → ContributorsPage",
      "/(0)/callback/github → GitHubCallbackPage",
      "/(0)/features → FeatureFlagsPage",
      "/(0)/* → NotFound",
      "/(0)/:textbook → TextbookLayout",
      "/(0)/:textbook/:section → TextbookPage",
      "/nus_login → Login",
      "/nus_login/(index) → NusLogin",
      "/(2) → RootLayout",
      "/(2)/login/vscode_callback → LoginVscodeCallback",
      "/(2)/login → Login",
      "/(2)/login/(index) → LoginPage",
      "/(2)/login/callback → LoginCallback",
      "/(3) → RootLayout",
      "/(3)/welcome → WelcomePage",
      "/(3)/(3)/(0) → ChatbotLayout",
      "/(3)/(3)/(0)//courses/:courseId → CourseSelectingAcademy",
      "/(3)/(3)/(0)//courses/:courseId/(index) → IndexPage",
      "/(3)/(3)/(0)//courses/:courseId/game → Game",
      "/(3)/(3)/(0)//courses/:courseId/:assessmentConfigType/:assessmentId?/:questionId? → Assessment",
      "/(3)/(3)/(0)//courses/:courseId/achievements/(index) → AchievementDashboard",
      "/(3)/(3)/(0)//courses/:courseId/achievements/control → AchievementControl",
      "/(3)/(3)/(0)//courses/:courseId/leaderboard/overall → OverallLeaderboard",
      "/(3)/(3)/(0)//courses/:courseId/leaderboard/contests/:contestId?/:leaderboardType → ContestLeaderboardWrapper",
      "/(3)/(3)/(0)//courses/:courseId/* → NotFound",
      "/(3)/(3)/(0)//courses/:courseId/(6)/grading/:submissionId?/:questionId? → Grading",
      "/(3)/(3)/(0)//courses/:courseId/(7)/gamesimulator → GameSimulator",
      "/(3)/(3)/(0)//courses/:courseId/(8)/teamformation → TeamFormation",
      "/(3)/(3)/(0)//courses/:courseId/(8)/teamformation/create → TeamFormationForm",
      "/(3)/(3)/(0)//courses/:courseId/(8)/teamformation/edit/:teamId? → TeamFormationForm",
      "/(3)/(3)/(0)//courses/:courseId/(8)/teamformation/import → TeamFormationImport",
      "/(3)/(3)/(0)//courses/:courseId/(9)/dashboard → Dashboard",
      "/(3)/(3)/(0)//courses/:courseId/(10)/groundcontrol → GroundControl",
      "/(3)/(3)/(0)//courses/:courseId/(10)/adminpanel → AdminPanel",
      "/(3)/(3)/(0)/playground/:playgroundCode? → Playground",
      "/(3)/mission-control/:assessmentId?/:questionId? → MissionControl",
      "playground only/(0) → RootLayout",
      "playground only/(0)/contributors → ContributorsPage",
      "playground only/(0)/callback/github → GitHubCallbackPage",
      "playground only/(0)/features → FeatureFlagsPage",
      "playground only/(0)/* → NotFound",
      "playground only/(0)/:textbook → TextbookLayout",
      "playground only/(0)/:textbook/:section → TextbookPage",
      "playground only/(1) → RootLayout",
      "playground only/(1)/playground → Playground",
    ]
  `);
});
