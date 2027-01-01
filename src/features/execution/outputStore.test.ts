import { getContext, takeEvery } from 'redux-saga/effects';
import { describe, expect, test, vi } from 'vitest';

import { logOut } from '../../commons/application/actions/CommonsActions';
import InterpreterActions from '../../commons/application/actions/InterpreterActions';
import { createStore } from '../../commons/application/store';
import WorkspaceActions from '../../commons/workspace/WorkspaceActions';
import type { WorkspaceLocation } from '../../commons/workspace/WorkspaceTypes';
import type { OutputStore } from './outputStore';

const locations: WorkspaceLocation[] = ['assessment', 'grading', 'playground', 'sicp'];

function setUp(location: WorkspaceLocation = 'playground') {
  const store = createStore();
  const output = () => store.outputs.get(location);
  const print = (...lines: string[]) =>
    store.dispatch(InterpreterActions.handleConsoleLog(location, ...lines));
  return { store, output, print };
}

describe.each(locations)('the output of the %s workspace', location => {
  test('collects printed lines in one entry', () => {
    const { output, print } = setUp(location);

    print('a', 'b');
    print('c');

    expect(output()).toEqual([{ type: 'running', consoleLogs: ['a', 'b', 'c'] }]);
  });

  test('starts a new entry for lines printed after other output', () => {
    const { store, output, print } = setUp(location);

    store.dispatch(WorkspaceActions.sendReplInputToOutput('code', location));
    print('a');

    expect(output()).toEqual([
      { type: 'code', workspaceLocation: location, value: 'code' },
      { type: 'running', consoleLogs: ['a'] },
    ]);
  });

  test.each([
    ['evalInterpreterSuccess', InterpreterActions.evalInterpreterSuccess],
    ['appendInterpreterResult', InterpreterActions.appendInterpreterResult],
  ])('closes the entry with the result of %s', (_, result) => {
    const { store, output, print } = setUp(location);
    print('a');

    store.dispatch(result(42, location));
    store.dispatch(result(undefined, location));

    expect(output()).toEqual([
      { type: 'result', value: '42', consoleLogs: ['a'] },
      { type: 'result', value: 'undefined', consoleLogs: [] },
    ]);
  });

  test.each([
    ['evalInterpreterError', InterpreterActions.evalInterpreterError],
    ['appendInterpreterError', InterpreterActions.appendInterpreterError],
  ])('closes the entry with the errors of %s', (_, errors) => {
    const { store, output, print } = setUp(location);
    print('a');

    store.dispatch(errors([], location));
    store.dispatch(errors([], location));

    expect(output()).toEqual([
      { type: 'errors', errors: [], consoleLogs: ['a'] },
      { type: 'errors', errors: [], consoleLogs: [] },
    ]);
  });

  test('can be cleared', () => {
    const { store, output, print } = setUp(location);
    print('a');

    store.dispatch(WorkspaceActions.clearReplOutput(location));

    expect(output()).toEqual([]);
  });

  test('keeps a new section apart, which can be read and dropped by itself', () => {
    const { store, output, print } = setUp(location);
    print('before');

    store.dispatch(WorkspaceActions.startReplOutputSection(location));
    expect(store.outputs.getSection(location)).toEqual([]);
    print('a');
    print('b');
    expect(store.outputs.getSection(location)).toEqual([
      { type: 'running', consoleLogs: ['a', 'b'] },
    ]);

    store.dispatch(WorkspaceActions.clearReplOutputSection(location));
    expect(output()).toEqual([{ type: 'running', consoleLogs: ['before'] }]);
  });

  test('takes all that follows a clearing as part of the section', () => {
    const { store, print } = setUp(location);
    print('a');
    store.dispatch(WorkspaceActions.startReplOutputSection(location));

    store.dispatch(WorkspaceActions.clearReplOutput(location));
    print('b');

    expect(store.outputs.getSection(location)).toEqual([{ type: 'running', consoleLogs: ['b'] }]);
  });

  test('is cleared when the workspace is reset', () => {
    const { store, output, print } = setUp(location);
    print('a');

    store.dispatch(WorkspaceActions.resetWorkspace(location));

    expect(output()).toEqual([]);
  });
});

describe('the output store', () => {
  test('keeps a result that contains itself, as text', () => {
    const { store, output } = setUp();
    const circular: unknown[] = [];
    circular[0] = circular;

    store.dispatch(InterpreterActions.appendInterpreterResult(circular, 'playground'));

    expect(output()).toEqual([{ type: 'result', value: '[...<circular>]', consoleLogs: [] }]);
  });

  test('says how many tokens a program has before its result', () => {
    const { store, output, print } = setUp('assessment');
    store.dispatch(WorkspaceActions.enableTokenCounter('assessment'));
    store.dispatch(WorkspaceActions.setTokenCount('assessment', 7));
    print('a');

    store.dispatch(InterpreterActions.evalInterpreterSuccess(1, 'assessment'));

    expect(output()).toEqual([
      { type: 'notification', consoleLog: 'This program has 7 tokens.' },
      { type: 'result', value: '1', consoleLogs: ['a'] },
    ]);
  });

  test('keeps only the output of the Playground after a log out', () => {
    const { store } = setUp();
    locations.forEach(location =>
      store.dispatch(InterpreterActions.handleConsoleLog(location, location)),
    );

    store.dispatch(logOut());

    expect(locations.map(location => store.outputs.get(location).length)).toEqual([0, 0, 1, 0]);
  });

  test('is changed by an action before a saga takes it', () => {
    const seen: unknown[] = [];
    const store = createStore(function* () {
      yield takeEvery(InterpreterActions.handleConsoleLog.type, function* () {
        const outputs: OutputStore = yield getContext('outputs');
        seen.push(outputs.get('playground'));
      });
    });

    store.dispatch(InterpreterActions.handleConsoleLog('playground', 'a'));

    expect(seen).toEqual([[{ type: 'running', consoleLogs: ['a'] }]]);
  });

  test('tells its listeners of changes only, until they leave', () => {
    const { store, output, print } = setUp();
    const listener = vi.fn();
    const leave = store.outputs.subscribe(listener);

    const before = output();
    store.dispatch(WorkspaceActions.updateReplValue('x', 'playground'));
    expect(listener).not.toHaveBeenCalled();
    expect(output()).toBe(before);

    print('a');
    expect(listener).toHaveBeenCalledTimes(1);

    leave();
    print('b');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
