import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import { all, fork } from 'redux-saga/effects';
import { describe, expect, it, vi } from 'vitest';

import LanguageDirectoryActions from '../../features/directory/LanguageDirectoryActions';
import PlaygroundActions from '../../features/playground/PlaygroundActions';
import { createStore } from '../application/store';
import { setInBrowserFileSystem } from '../fileSystem/FileSystemActions';
import WorkspaceActions from '../workspace/WorkspaceActions';
import { languageDirectoryHandlers } from './LanguageDirectorySaga';
import { openFileInPlaygroundSaga } from './openFileInPlaygroundSaga';
import WorkspaceSaga from './WorkspaceSaga';

const language = (id: string, name: string) =>
  ({ id, name, evaluators: [], defaultProgram: `// ${name}` }) as unknown as ILanguageDefinition;

const languages = [
  language('python1', 'Python §1'),
  language('python2', 'Python §2'),
  language('scheme', 'Scheme'),
];

function setUp() {
  localStorage.clear();
  const store = createStore(function* () {
    yield all([fork(languageDirectoryHandlers), fork(WorkspaceSaga)]);
  });
  const openFile = (contents: string, language: string) =>
    store.runSaga(openFileInPlaygroundSaga, contents, { id: 'f', name: 'file' }, { language });
  store.dispatch(LanguageDirectoryActions.setLanguages(languages));
  const select = (id: string) => store.dispatch(LanguageDirectoryActions.setSelectedLanguage(id));
  const program = () => store.getState().workspaces.playground.editorTabs[0].value;
  const write = (value: string) =>
    store.dispatch(WorkspaceActions.updateEditorValue('playground', 0, value));
  return { store, select, program, write, openFile };
}

describe('the Playground program of a language group', () => {
  it('stays when the language changes within the group', () => {
    const { select, program, write } = setUp();
    write('mine');
    select('python2');

    expect(program()).toBe('mine');
  });

  it('is put away and brought back when the group changes', () => {
    const { select, program, write } = setUp();
    write('in Python');
    select('scheme');
    expect(program()).toBe('// Scheme');

    write('in Scheme');
    select('python2');
    expect(program()).toBe('in Python');
    select('scheme');
    expect(program()).toBe('in Scheme');
  });

  it('is replaced by a program from outside only in the group that receives it', () => {
    const { store, select, program, write } = setUp();
    write('in Python');

    store.dispatch(PlaygroundActions.releaseProgram());
    write('shared Scheme program');
    select('scheme');

    expect(program()).toBe('shared Scheme program');
    select('python1');
    expect(program()).toBe('in Python');
  });

  it.each(['scheme', 'python2'])(
    'takes no save target along when a program from outside replaces it (%s)',
    languageId => {
      const { store, select } = setUp();
      store.dispatch(
        PlaygroundActions.playgroundUpdatePersistenceFile({ id: 'f', name: 'mine.py' }),
      );
      store.dispatch(PlaygroundActions.playgroundUpdateGitHubSaveInfo('repo', 'a.py', new Date()));

      store.dispatch(PlaygroundActions.releaseProgram());
      select(languageId);

      expect(store.getState().playground.persistenceFile).toBeUndefined();
      expect(store.getState().playground.githubSaveInfo.filePath).toBe('');
    },
  );

  it('brings the files that sharing reads up to date', () => {
    const { store, select, write } = setUp();
    const writeFile = vi.fn();
    store.dispatch(setInBrowserFileSystem({ writeFile } as any));
    write('in Python');
    select('scheme');
    write('in Scheme');
    select('python1');

    expect(writeFile).toHaveBeenLastCalledWith(
      '/playground/program.js',
      'in Python',
      expect.any(Function),
    );
  });

  it('takes a file that is opened into the group of its language', () => {
    const { store, select, program, write, openFile } = setUp();
    write('in Python');
    openFile('from a Scheme file', 'scheme');

    expect(program()).toBe('from a Scheme file');
    expect(store.getState().playground.persistenceFile?.id).toBe('f');
    select('python1');
    expect(program()).toBe('in Python');
    select('scheme');
    expect(program()).toBe('from a Scheme file');
  });

  it('is left alone during a live session', () => {
    const { store, select, program, write } = setUp();
    store.dispatch(WorkspaceActions.updateWorkspace('playground', { editorSessionId: 'abc' }));
    write('shared live');
    select('scheme');

    expect(program()).toBe('shared live');
  });
});
