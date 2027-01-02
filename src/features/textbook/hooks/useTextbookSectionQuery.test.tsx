import { languages } from '@sourceacademy/language-directory';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { createStore } from 'src/commons/application/store';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import { sicpQueries } from 'src/features/sicp/queries';
import { describe, expect, test, vi } from 'vitest';

import { textbookAt, textbookContentUrl } from '../textbooks';
import { useTextbookSectionQuery } from './useTextbookSectionQuery';

// A snippet that is shown, not run, and an image
const section = [
  { tag: 'SNIPPET', body: 'x = 1', eval: false },
  { tag: 'FIGURE', src: 'img/a.svg', id: 'fig' },
];

// The highlighter, to see which language it is told the code is in.
type HighlighterProps = { language?: string; children?: React.ReactNode };
vi.mock('react-syntax-highlighter', () => {
  function PrismLight({ language, children }: HighlighterProps) {
    return <pre data-language={language ?? ''}>{children}</pre>;
  }
  return { PrismLight };
});

function renderSection(route: string) {
  const textbook = textbookAt(languages, route)!;
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(
    sicpQueries.section(textbookContentUrl(textbook), '1.1').queryKey,
    section,
  );
  const store = createStore();
  store.dispatch(LanguageDirectoryActions.setLanguages(languages));
  function Section() {
    return <>{useTextbookSectionQuery(textbook, '1.1').data}</>;
  }
  return render(
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        <MemoryRouter>
          <Section />
        </MemoryRouter>
      </Provider>
    </QueryClientProvider>,
  ).container;
}

describe('a section of a textbook', () => {
  test.each([
    ['/sicpjs', 'javascript'],
    ['/sicpy', 'python'],
  ])('of %s is highlighted as the language that the directory gives', (route, language) => {
    expect(renderSection(route).querySelector('pre')?.getAttribute('data-language')).toBe(language);
  });

  test('has its images next to the content that the directory names', () => {
    const contentUrl = textbookContentUrl(textbookAt(languages, '/sicpy')!);
    expect(renderSection('/sicpy').querySelector('img')?.getAttribute('src')).toBe(
      new URL('../img/a.svg', contentUrl).href,
    );
  });
});
