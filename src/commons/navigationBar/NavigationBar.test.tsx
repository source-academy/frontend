import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import { EditorBinding, WorkspaceSettingsContext } from 'src/commons/WorkspaceSettingsContext';
import { describe, expect, it, test, vi } from 'vitest';

import { Role } from '../application/ApplicationTypes';
import NavigationBar from './NavigationBar';

const renderNav = (store: any) =>
  render(
    <Provider store={store}>
      <QueryClientProvider client={new QueryClient()}>
        <WorkspaceSettingsContext.Provider value={[{ editorBinding: EditorBinding.NONE }, vi.fn()]}>
          <MemoryRouter initialEntries={['/courses/1/game']}>
            <NavigationBar />
          </MemoryRouter>
        </WorkspaceSettingsContext.Provider>
      </QueryClientProvider>
    </Provider>,
  );

describe('NavigationBar', () => {
  it('Renders "Not logged in" correctly', () => {
    const store = mockInitialStore({
      session: {
        role: undefined,
        name: undefined,
      },
    });

    const tree = renderNav(store);
    expect(tree.asFragment()).toMatchSnapshot();
  });

  it('Renders correctly for student with course', () => {
    const store = mockInitialStore({
      session: {
        role: Role.Student,
        name: 'Bob',
        courseId: 1,
        courseShortName: 'CS1101S',
        assessmentConfigurations: [
          {
            type: 'Missions',
          } as any,
          {
            type: 'Quests',
          } as any,
          {
            type: 'Paths',
          } as any,
          {
            type: 'Contests',
          } as any,
        ],
      },
    });

    const tree = renderNav(store);
    expect(tree.asFragment()).toMatchSnapshot();
  });

  test('Renders correctly for student without course', () => {
    const store = mockInitialStore({
      session: {
        role: undefined,
        name: 'Bob',
        courseId: undefined,
      },
    });

    const tree = renderNav(store);
    expect(tree.asFragment()).toMatchSnapshot();
  });

  test('links to the pages of the course', () => {
    renderNav(
      mockInitialStore({
        session: {
          role: Role.Student,
          name: 'Bob',
          courseId: 1,
          courseShortName: 'CS1101S',
          enableAchievements: true,
          enableOverallLeaderboard: true,
        },
      }),
    );
    const hrefs = screen.getAllByRole('link').map(link => link.getAttribute('href'));
    expect(hrefs).toEqual(
      expect.arrayContaining(['/courses/1', '/courses/1/achievements', '/courses/1/leaderboard']),
    );
  });

  describe('textbook button', () => {
    it('is absent for a language without a textbook', () => {
      renderNav(
        mockInitialStore({
          session: { role: Role.Student, name: 'Bob', courseId: 1, courseShortName: 'CS1101S' },
          languageDirectory: {
            selectedLanguageId: 'python1',
            languageMap: { python1: { id: 'python1', name: 'Python §1', evaluators: [] } },
          },
        }),
      );
      expect(screen.queryByText('SICP JS')).toBeNull();
    });
  });
});
