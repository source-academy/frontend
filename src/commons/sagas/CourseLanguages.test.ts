import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import { describe, expect, it } from 'vitest';

import LanguageDirectoryActions from '../../features/directory/LanguageDirectoryActions';
import type { LanguageConfig } from '../../features/directory/languageMenu';
import PlaygroundActions from '../../features/playground/PlaygroundActions';
import SessionActions from '../application/actions/SessionActions';
import { createStore } from '../application/store';
import WorkspaceActions from '../workspace/WorkspaceActions';
import { languageDirectoryHandlers } from './LanguageDirectorySaga';

const language = (id: string, name: string) =>
  ({
    id,
    name,
    evaluators: [
      { id: `${id}A`, name: 'A' },
      { id: `${id}B`, name: 'B' },
    ],
    defaultProgram: `// ${name}`,
  }) as unknown as ILanguageDefinition;

const languages = [language('python1', 'Python §1'), language('scheme', 'Scheme')];

const configOf = (...ids: string[]): LanguageConfig => ({
  version: 1,
  languages: ids.map(id => ({
    id,
    name: id,
    textbook: false,
    evaluators: [{ id: `${id}B`, name: 'B' }],
    tools: [],
  })),
  groups: ids.length === 0 ? [] : [{ id: 'g_mine', name: 'Mine', languages: ids }],
});

function setUp() {
  localStorage.clear();
  const store = createStore(languageDirectoryHandlers);
  store.dispatch(LanguageDirectoryActions.setLanguages(languages));
  const configure = (languageConfig: LanguageConfig) =>
    store.dispatch(SessionActions.setCourseConfiguration({ languageConfig }));
  const selection = () => {
    const { selectedLanguageId, selectedEvaluatorId } = store.getState().languageDirectory;
    return [selectedLanguageId, selectedEvaluatorId];
  };
  const program = () => store.getState().workspaces.playground.editorTabs[0].value;
  const write = (value: string) =>
    store.dispatch(WorkspaceActions.updateEditorValue('playground', 0, value));
  return { store, configure, selection, program, write };
}

describe('the languages of a course', () => {
  it('starts with a language and evaluator that the course offers', () => {
    const { configure, selection } = setUp();
    configure(configOf('scheme'));

    expect(selection()).toEqual(['scheme', 'schemeB']);
  });

  it('selects nothing in a course without languages', () => {
    const { configure, selection } = setUp();
    configure(configOf());

    expect(selection()).toEqual([null, null]);
  });

  it('withdraws a remembered menu choice that the course does not offer', () => {
    const { store, configure, selection } = setUp();
    store.dispatch(LanguageDirectoryActions.chooseFromMenu('default:Python', 'python1'));
    store.dispatch(LanguageDirectoryActions.setSelectedLanguage('python1', undefined, false, true));
    configure(configOf('scheme'));

    expect(selection()).toEqual(['scheme', 'schemeB']);
  });

  it('leaves a language named by a link, though the course does not offer it', () => {
    const { store, configure, selection } = setUp();
    store.dispatch(LanguageDirectoryActions.setSelectedLanguage('python1', 'python1A'));
    configure(configOf('scheme'));

    expect(selection()).toEqual(['python1', 'python1A']);
  });

  it('leaves a linked language, though it was once chosen from the menu', () => {
    const { store, configure, selection } = setUp();
    store.dispatch(LanguageDirectoryActions.chooseFromMenu('default:Python', 'python1'));
    store.dispatch(LanguageDirectoryActions.setSelectedLanguage('python1', undefined, false, true));
    store.dispatch(LanguageDirectoryActions.setSelectedLanguage('python1', 'python1A'));
    configure(configOf('scheme'));

    expect(selection()).toEqual(['python1', 'python1A']);
  });

  it('starts a language named without an evaluator with that of the course', () => {
    const { store, configure, selection } = setUp();
    configure(configOf('python1', 'scheme'));
    store.dispatch(LanguageDirectoryActions.setSelectedLanguage('scheme'));

    expect(selection()).toEqual(['scheme', 'schemeB']);
  });

  it('keeps a linked program when the groups arrive, though its new group has one', () => {
    const { store, configure, program, write } = setUp();
    store.dispatch(
      PlaygroundActions.saveProgram('g_mine', { editorTabs: [], activeEditorTabIndex: null }),
    );
    store.dispatch(LanguageDirectoryActions.setSelectedLanguage('python1'));
    write('linked');
    configure(configOf('python1'));

    expect(program()).toBe('linked');
    expect(store.getState().playground.programKey).toBe('g_mine');
  });

  it('loads the new language rather than carry the program of another to its group', () => {
    const { configure, program, write } = setUp();
    configure(configOf('python1'));
    write('python code');
    configure({
      ...configOf('scheme'),
      groups: [{ id: 'g_other', name: 'Other', languages: ['scheme'] }],
    });

    expect(program()).toBe('// Scheme');
  });

  it('keeps the program in the editor when the groups of the course arrive', () => {
    const { store, configure, program, write } = setUp();
    store.dispatch(LanguageDirectoryActions.setSelectedLanguage('python1'));
    write('mine');
    configure(configOf('python1'));

    expect(program()).toBe('mine');
    expect(store.getState().playground.programKey).toBe('g_mine');
    expect(store.getState().playground.savedPrograms['default:Python']).toBeDefined();
  });
});
