import { describe, expect, test } from 'vitest';

import { answer, dispatch, sent, sentRequests, store, successes, warnings } from './fakeBackend';

export type FetchCase = {
  name: string;
  action: { type: string };
  request: string;
  json: unknown;
  stored: () => unknown;
  expected: unknown;
};

export type ChangeCase = {
  name: string;
  action: { type: string };
  request: string;
  body?: unknown;
  /** What is fetched again afterwards */
  then?: string[];
};

export function testFetches(cases: FetchCase[]) {
  describe('what is fetched', () => {
    test.each(cases)('$name is stored', async ({ action, request, json, stored, expected }) => {
      answer(request, { json });
      await dispatch(action);
      expect(sentRequests()).toEqual([{ request, token: 'access' }]);
      expect(stored()).toEqual(expected);
    });

    test.each(cases)(
      '$name stays as it was when the backend fails',
      async ({ action, request, stored }) => {
        const before = stored();
        answer(request, { status: 500 });
        await dispatch(action);
        expect(sent()).toEqual([request]);
        expect(stored()).toEqual(before);
        expect(warnings()).not.toEqual([]);
      },
    );
  });
}

/** `announced` changes tell the user when they succeed, `silent` ones do not. */
export function testChanges(announced: ChangeCase[], silent: ChangeCase[] = []) {
  describe('a change', () => {
    test.each([...announced, ...silent])(
      '$name is sent, and what it affects is fetched again',
      async ({ action, request, body, then = [] }) => {
        await dispatch(action);
        const [first, ...rest] = sentRequests();
        expect(first).toEqual({ request, token: 'access', ...(body !== undefined && { body }) });
        expect(rest.map(r => r.request)).toEqual(then);
        expect(warnings()).toEqual([]);
      },
    );

    if (announced.length > 0) {
      test.each(announced)('$name tells the user', async ({ action }) => {
        await dispatch(action);
        expect(successes()).toHaveLength(1);
      });
    }

    test.each([...announced, ...silent])(
      '$name that the backend refuses is reported and changes nothing',
      async ({ action, request }) => {
        const { session } = store.getState();
        answer(request, { status: 400, text: 'No' });
        await dispatch(action);
        expect(sent()).toEqual([request]);
        expect(successes()).toEqual([]);
        expect(warnings()).not.toEqual([]);
        expect(store.getState().session).toEqual(session);
      },
    );
  });
}
