import { waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';

import { renderAt } from '../../commons/utils/__fixtures__/renderAt';
import { Component as LoginVscodeCallback } from './vscode-callback';

test('a user who is already logged in is sent to their course', async () => {
  const { pathname } = renderAt(<LoginVscodeCallback />, {
    path: '/login/vscode_callback',
    url: '/login/vscode_callback?code=abc',
    state: { session: { name: 'Bob', courseId: 7 }, vscode: { isVscode: true } },
  });
  await waitFor(() => expect(pathname()).toBe('/courses/7'));
});
