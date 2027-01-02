import { select } from 'redux-saga/effects';

import type { OverallState } from '../application/ApplicationTypes';
import type { RouterState } from '../application/types/CommonsTypes';

export function* routerNavigate(path: string) {
  const router: RouterState = yield select((state: OverallState) => state.router);
  return router?.navigate(path);
}
