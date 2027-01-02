import { decompressFromEncodedURIComponent } from 'lz-string';
import qs from 'query-string';
import { expectSaga } from 'redux-saga-test-plan';
import { retrieveFilesInWorkspaceAsRecord } from 'src/commons/fileSystem/utils';
import PlaygroundActions from 'src/features/playground/PlaygroundActions';
import { describe, expect, test, vi } from 'vitest';

import { defaultState } from '../application/ApplicationTypes';
import PlaygroundSaga from './PlaygroundSaga';

// BrowserFS does not run here
vi.mock('src/commons/fileSystem/utils', () => ({ retrieveFilesInWorkspaceAsRecord: vi.fn() }));

describe('the share link', () => {
  test('encodes the files and the tabs of the Playground', async () => {
    const files = { '/playground/a.js': '1;' };
    vi.mocked(retrieveFilesInWorkspaceAsRecord).mockResolvedValue(files);
    const state = {
      ...defaultState,
      workspaces: {
        ...defaultState.workspaces,
        playground: {
          ...defaultState.workspaces.playground,
          activeEditorTabIndex: 0,
          editorTabs: [
            { filePath: '/playground/a.js', value: '1;', highlightedLines: [], breakpoints: [] },
          ],
        },
      },
    };
    const { effects } = await expectSaga(PlaygroundSaga)
      .withState(state)
      .dispatch(PlaygroundActions.generateLzString())
      .silentRun();

    const query = qs.parse(effects.put[0].payload.action.payload);
    expect(qs.parse(decompressFromEncodedURIComponent(query.files as string))).toEqual(files);
    expect(decompressFromEncodedURIComponent(query.tabs as string)).toBe('/playground/a.js');
    expect(query.tabIdx).toBe('0');
  });
});
