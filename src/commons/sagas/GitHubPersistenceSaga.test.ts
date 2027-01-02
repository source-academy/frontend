import { expectSaga } from 'redux-saga-test-plan';
import GitHubActions from 'src/features/github/GitHubActions';
import * as GitHubUtils from 'src/features/github/GitHubUtils';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import SessionActions from '../application/actions/SessionActions';
import { defaultState } from '../application/ApplicationTypes';
import { store } from '../application/store';
import { actions } from '../utils/ActionsHelper';
import { promisifyDialog } from '../utils/DialogHelper';
import { showSuccessMessage } from '../utils/notifications/NotificationsHelper';
import GitHubPersistenceSaga from './GitHubPersistenceSaga';

vi.mock('src/features/github/GitHubUtils', () => ({
  getGitHubOctokitInstance: vi.fn(),
  performOverwritingSave: vi.fn(),
}));
vi.mock('../application/store', () => ({
  store: {
    dispatch: vi.fn(),
    getState: () => ({
      playground: { githubSaveInfo: { repoName: 'repo', filePath: 'a.js' } },
    }),
  },
}));
vi.mock('../utils/DialogHelper', () => ({ promisifyDialog: vi.fn() }));
vi.mock('../utils/notifications/NotificationsHelper', () => ({ showSuccessMessage: vi.fn() }));

const octokit = {
  paginate: vi.fn(async () => [{ name: 'repo' }]),
  repos: { listForAuthenticatedUser: {} },
  users: {
    getAuthenticated: vi.fn(async () => ({
      data: { login: 'ann', email: 'ann@example.com', name: 'Ann' },
    })),
  },
};

const state = {
  ...defaultState,
  workspaces: {
    ...defaultState.workspaces,
    playground: {
      ...defaultState.workspaces.playground,
      activeEditorTabIndex: 0,
      editorTabs: [{ value: '1;', highlightedLines: [], breakpoints: [] }],
    },
  },
};

const dispatch = (action: { type: string }) =>
  expectSaga(GitHubPersistenceSaga).withState(state).dispatch(action).silentRun();

/** The props that each dialog was opened with */
const dialogs = () =>
  vi.mocked(promisifyDialog).mock.calls.map(([, props]) => (props as any)(() => {}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(GitHubUtils.getGitHubOctokitInstance).mockReturnValue(octokit);
});

describe('GitHub', () => {
  test('is signed in to in a new window, which reports back', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const channels: any[] = [];
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        constructor() {
          channels.push(this);
        }
      },
    );
    await dispatch(SessionActions.loginGitHub());
    channels[0].onmessage({ data: 'token' });

    expect(open).toHaveBeenCalledWith(expect.any(String), 'Connect With OAuth', expect.any(String));
    expect(store.dispatch).toHaveBeenCalledWith(actions.setGitHubAccessToken('token'));
    expect(showSuccessMessage).toHaveBeenCalledWith('Logged in to GitHub', expect.any(Number));
    vi.unstubAllGlobals();
  });

  test('is signed out of', async () => {
    const { effects } = await dispatch(SessionActions.logoutGitHub());

    expect(effects.put[0].payload.action).toEqual(
      actions.removeGitHubOctokitObjectAndAccessToken(),
    );
  });

  test.each([
    ['Open', GitHubActions.githubOpenFile(), ''],
    ['Save', GitHubActions.githubSaveFileAs(), '1;'],
  ])('asks for a repository and then a file to %s', async (pickerType, action, editorContent) => {
    vi.mocked(promisifyDialog).mockResolvedValueOnce('repo').mockResolvedValueOnce('');
    await dispatch(action);

    expect(dialogs()).toEqual([
      expect.objectContaining({ userRepos: [{ name: 'repo' }] }),
      expect.objectContaining({ repoName: 'repo', pickerType, editorContent }),
    ]);
  });

  test('asks for no file when no repository is chosen', async () => {
    vi.mocked(promisifyDialog).mockResolvedValueOnce('');
    await dispatch(GitHubActions.githubOpenFile());

    expect(promisifyDialog).toHaveBeenCalledTimes(1);
  });

  test('saves the editor over the file that is open', async () => {
    await dispatch(GitHubActions.githubSaveFile());

    expect(GitHubUtils.performOverwritingSave).toHaveBeenCalledWith(
      octokit,
      'ann',
      'repo',
      'a.js',
      'ann@example.com',
      'Ann',
      'Changes made from Source Academy',
      '1;',
    );
  });

  test('does nothing without a sign-in', async () => {
    vi.mocked(GitHubUtils.getGitHubOctokitInstance).mockReturnValue(undefined);
    await dispatch(GitHubActions.githubOpenFile());
    await dispatch(GitHubActions.githubSaveFile());
    await dispatch(GitHubActions.githubSaveFileAs());

    expect(promisifyDialog).not.toHaveBeenCalled();
    expect(GitHubUtils.performOverwritingSave).not.toHaveBeenCalled();
  });
});
