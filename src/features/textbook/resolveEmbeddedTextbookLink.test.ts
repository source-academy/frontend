import { expect, test } from 'vitest';

import { resolveEmbeddedTextbookLink } from './resolveEmbeddedTextbookLink';

const origin = 'https://academy.example';

test.each([
  ['#exercise', '1.1#exercise'],
  ['1.2#exercise', '1.2#exercise'],
  ['/sicpy/2', '2'],
  ['/sicpy', 'index'],
  ['/sicpy/', 'index'],
  ['https://academy.example/sicpy/2#target', '2#target'],
])('resolves textbook destination %s', (href, expected) => {
  expect(resolveEmbeddedTextbookLink(href, '/sicpy', '1.1', origin)).toBe(expected);
});

test.each([
  'https://external.example/sicpy/2',
  '//external.example/sicpy/2',
  '/playground',
  '/courses/1#exercise',
  '/sicpy-other/2',
  '/sicpjs/2',
  '/sicpy/../playground',
  '/sicpy/%2e%2e/playground',
  '/sicpy/2/extra',
  '/sicpy/2%2fextra',
  'javascript:alert(1)',
  'data:text/html,hello',
  'mailto:someone@example.com',
  '',
])('blocks non-textbook destination %s', href => {
  expect(resolveEmbeddedTextbookLink(href, '/sicpy', '1.1', origin)).toBeUndefined();
});
