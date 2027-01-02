import { useQuery } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { z } from 'zod';

import { apiClient } from './commons/api/apiClient';
import { InvalidResponseError } from './commons/api/errors';
import { invalidResponseMessage } from './commons/api/showApiError';
import {
  answer,
  dispatch,
  resetBackend,
  sent,
  warnings,
} from './commons/sagas/__fixtures__/fakeBackend';
import { backendWrapper } from './commons/sagas/__fixtures__/renderWithBackend';
import { actions } from './commons/utils/ActionsHelper';
import { queryClient } from './queryClient';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const schema = z.object({ id: z.number() });
const useThing = () =>
  useQuery({ queryKey: ['thing'], queryFn: () => apiClient.getValidated('thing', schema) });
const renderThing = () => renderHook(useThing, { wrapper: backendWrapper() }).result;

beforeEach(resetBackend);

test('a valid answer is the data, without what the schema does not name', async () => {
  answer('GET thing', { json: { id: 1, extra: true } });
  const result = renderThing();

  await vi.waitFor(() => expect(result.current.data).toEqual({ id: 1 }));
  expect(warnings()).toEqual([]);
});

describe('a query that fails', () => {
  test('tells the user once, and is not sent again', async () => {
    answer('GET thing', { status: 500 });
    const result = renderThing();

    await vi.waitFor(() => expect(result.current.isError).toBe(true));
    expect(sent()).toEqual(['GET thing']);
    expect(warnings()).toHaveLength(1);
  });

  test.each([
    ['does not match the schema', { json: { id: 'one' } }],
    ['is not JSON', { text: '<html>' }],
  ])('tells the user that the answer is unexpected when it %s', async (_, reply) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    answer('GET thing', reply);
    const result = renderThing();

    await vi.waitFor(() => expect(result.current.error).toBeInstanceOf(InvalidResponseError));
    expect(warnings()).toEqual([invalidResponseMessage]);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

test('logging out forgets what was fetched', async () => {
  answer('GET thing', { json: { id: 1 } });
  const result = renderThing();
  await vi.waitFor(() => expect(result.current.data).toBeDefined());

  await act(() => dispatch(actions.logOut()));
  expect(queryClient.getQueryData(['thing'])).toBeUndefined();
});
