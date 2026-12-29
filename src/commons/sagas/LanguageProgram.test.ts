import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import { describe, expect, it } from 'vitest';

import LanguageDirectoryActions from '../../features/directory/LanguageDirectoryActions';
import PlaygroundActions from '../../features/playground/PlaygroundActions';
import { createStore } from '../application/store';
import WorkspaceActions from '../workspace/WorkspaceActions';
import { languageDirectoryHandlers } from './LanguageDirectorySaga';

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
    yield* languageDirectoryHandlers();
  });
  store.dispatch(LanguageDirectoryActions.setLanguages(languages));
  const select = (id: string) => store.dispatch(LanguageDirectoryActions.setSelectedLanguage(id));
  const program = () => store.getState().workspaces.playground.editorTabs[0].value;
  const write = (value: string) =>
    store.dispatch(WorkspaceActions.updateEditorValue('playground', 0, value));
  return { store, select, program, write };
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

  it('is left alone during a live session', () => {
    const { store, select, program, write } = setUp();
    store.dispatch(WorkspaceActions.updateWorkspace('playground', { editorSessionId: 'abc' }));
    write('shared live');
    select('scheme');

    expect(program()).toBe('shared live');
  });
});
