import type { RouteObject } from 'react-router';
import { expect, test } from 'vitest';

import { academyRoutes } from '../pages/academy/academyRoutes';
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
  expect(route.Component ?? route.default).toBeDefined();
});
