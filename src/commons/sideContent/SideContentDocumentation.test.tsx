import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { queries } from 'src/queryKeys';
import { describe, expect, test } from 'vitest';

import { mockInitialStore } from '../mocks/StoreMocks';
import SideContentDocumentation from './content/SideContentDocumentation';
import { SideContentType } from './SideContentTypes';

const pythonLanguage: ILanguageDefinition = {
  id: 'python1',
  name: 'Python §1',
  evaluators: [],
  documentation: { languageUrl: 'https://example.com/python_1/' },
};

type StoreOptions = {
  workspaceLocation?: 'assessment' | 'playground';
  isTabSelected?: boolean;
  language?: ILanguageDefinition;
};

function createDocumentation({
  workspaceLocation = 'playground',
  isTabSelected = true,
  language = pythonLanguage,
}: StoreOptions = {}) {
  const store = mockInitialStore({
    sideContent: {
      [workspaceLocation]: {
        alerts: [],
        selectedTab: isTabSelected ? SideContentType.documentation : SideContentType.introduction,
      },
    },
    languageDirectory: {
      selectedLanguageId: language.id,
      languageMap: { [language.id]: language },
    },
  });

  return (
    <Provider store={store}>
      <MemoryRouter>
        <SideContentDocumentation workspaceLocation={workspaceLocation} />
      </MemoryRouter>
    </Provider>
  );
}

function renderDocumentation(options?: StoreOptions) {
  return render(createDocumentation(options));
}

describe('SideContentDocumentation', () => {
  test.each([
    ['SICPy', '/sicpy', 'python1'],
    ['SICP JS', '/sicpjs', 'javascript1'],
  ])(
    'reads %s inside the assessment and returns to the reference',
    async (name, route, id) => {
      const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
      const python = route === '/sicpy';
      const { sicp } = queries;
      client.setQueryData((python ? sicp.tocPy : sicp.tocJs).queryKey, [
        { id: 1, label: 'Chapter one', nodeData: '1' },
      ]);
      client.setQueryData((python ? sicp.tocNavigationPy : sicp.tocNavigationJs).queryKey, {
        '1': { next: '2' },
        '2': { prev: '1' },
      });
      client.setQueryData((python ? sicp.sectionPy('2') : sicp.sectionJs('2')).queryKey, [
        { tag: 'TITLE', body: 'Chapter two' },
      ]);
      client.setQueryData((python ? sicp.sectionPy('1') : sicp.sectionJs('1')).queryKey, [
        { tag: 'TITLE', body: 'Building abstractions' },
        { tag: 'SNIPPET', body: '42', eval: true },
      ]);
      render(
        <QueryClientProvider client={client}>
          {createDocumentation({
            workspaceLocation: 'assessment',
            language: {
              ...pythonLanguage,
              id,
              name: 'Language reference',
              textbook: { route, name, url: '' },
            } as ILanguageDefinition,
          })}
        </QueryClientProvider>,
      );
      fireEvent.click(screen.getByText(name));
      fireEvent.click(await screen.findByText('Chapter one', {}, { timeout: 10000 }));
      expect(await screen.findByText('Building abstractions')).toBeTruthy();
      expect((await screen.findByText('42')).closest('.sicp-code-snippet')).toBeNull();
      fireEvent.click(screen.getByText('Next'));
      expect(await screen.findByText('Chapter two')).toBeTruthy();
      fireEvent.click(screen.getByText('Previous'));
      expect(await screen.findByText('Building abstractions')).toBeTruthy();
      fireEvent.click(screen.getByText('Language reference'));
      expect(screen.getByTitle('Language reference').classList).not.toContain('hidden');
      client.clear();
    },
    15000,
  );

  test('offers SICPy in Playground documentation for the selected Python language', () => {
    renderDocumentation({
      language: {
        ...pythonLanguage,
        textbook: {
          route: '/sicpy',
          name: 'SICPy',
          url: 'https://sicp.sourceacademy.org/json_py/',
        },
      } as ILanguageDefinition,
    });
    expect(screen.getByText('SICPy')).toBeTruthy();
    expect(screen.queryByText('SICP JS')).toBeNull();
  });

  test('loads nothing until the tab is selected', () => {
    renderDocumentation({ isTabSelected: false });
    expect(screen.queryByTitle('Python §1')).toBeNull();
  });

  test('uses the documentation URLs from the language directory', () => {
    renderDocumentation({
      language: {
        ...pythonLanguage,
        documentation: {
          languageUrl: 'https://example.com/python_1/',
          modulesUrl: 'https://example.com/modules/',
        },
      },
    });
    expect(screen.getByTitle('Python §1').getAttribute('src')).toBe(
      'https://example.com/python_1/',
    );

    fireEvent.click(screen.getByText('Modules'));
    expect(screen.getByTitle('Modules').getAttribute('src')).toBe('https://example.com/modules/');
    expect(screen.getByTitle('Python §1').classList).toContain('hidden');
  });

  test('follows language changes while mounted', () => {
    const { rerender } = renderDocumentation();
    rerender(
      createDocumentation({
        language: {
          id: 'source1',
          name: 'Source §1',
          evaluators: [],
          documentation: { languageUrl: 'https://example.com/javascript_1/' },
        },
      }),
    );

    expect(screen.queryByTitle('Python §1')).toBeNull();
    expect(screen.getByTitle('Source §1').getAttribute('src')).toBe(
      'https://example.com/javascript_1/',
    );
  });

  test('has no Modules page when the language defines no modules documentation', () => {
    renderDocumentation();
    expect(screen.getByTitle('Python §1').getAttribute('src')).toBe(
      'https://example.com/python_1/',
    );
    expect(screen.queryByText('Modules')).toBeNull();
  });

  test('defaults to the selected language reference after viewing another language’s Modules', () => {
    const { rerender } = renderDocumentation({
      language: {
        ...pythonLanguage,
        documentation: {
          languageUrl: 'https://example.com/python_1/',
          modulesUrl: 'https://example.com/python-modules/',
        },
      },
    });
    fireEvent.click(screen.getByText('Modules'));

    rerender(
      createDocumentation({
        language: {
          id: 'source1',
          name: 'Source §1',
          evaluators: [],
          documentation: {
            languageUrl: 'https://example.com/javascript_1/',
            modulesUrl: 'https://example.com/source-modules/',
          },
        },
      }),
    );

    expect(screen.getByTitle('Source §1').getAttribute('src')).toBe(
      'https://example.com/javascript_1/',
    );
    expect(screen.getByTitle('Source §1').classList).not.toContain('hidden');
    expect(screen.queryByTitle('Python §1')).toBeNull();
    expect(screen.queryByTitle('Modules')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  test('shows the language page after switching from Modules to a language without them', () => {
    const { rerender } = renderDocumentation({
      language: {
        ...pythonLanguage,
        documentation: {
          languageUrl: 'https://example.com/python_1/',
          modulesUrl: 'https://example.com/modules/',
        },
      },
    });
    fireEvent.click(screen.getByText('Modules'));

    rerender(
      createDocumentation({
        language: {
          id: 'source1',
          name: 'Source §1',
          evaluators: [],
          documentation: { languageUrl: 'https://example.com/javascript_1/' },
        },
      }),
    );

    expect(screen.queryByTitle('Modules')).toBeNull();
    expect(screen.getByTitle('Source §1').classList).not.toContain('hidden');
  });

  test('renders nothing for a language without documentation', () => {
    const { container } = renderDocumentation({
      language: { id: 'python1', name: 'Python §1', evaluators: [] },
    });
    expect(container.innerHTML).toBe('');
  });

  test('Home button reloads the active frame', () => {
    renderDocumentation();
    const frameBeforeReset = screen.getByTitle('Python §1');

    fireEvent.click(screen.getByLabelText('Reset documentation'));
    expect(screen.getByTitle('Python §1')).not.toBe(frameBeforeReset);
  });
});
