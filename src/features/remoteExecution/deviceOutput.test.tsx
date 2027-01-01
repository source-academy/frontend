import { cleanup } from '@testing-library/react';
import { serveEvaluators } from 'src/commons/sagas/__fixtures__/executionApp';
import { setUpWithPlayground } from 'src/commons/sagas/__fixtures__/executionPages';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('src/features/conductor/createConductor', () => ({ createConductor: vi.fn() }));
const device = vi.hoisted(() => ({
  listeners: new Map<string, (...args: unknown[]) => void>(),
}));
vi.mock('@sourceacademy/sling-client', () => ({
  SlingClient: class {
    on(event: string, listener: (...args: unknown[]) => void) {
      device.listeners.set(event, listener);
    }
    once() {}
    connect() {}
    disconnect() {}
  },
}));
vi.mock('src/commons/sagas/RequestsSaga', async importOriginal => ({
  ...(await importOriginal<object>()),
  getDeviceWSEndpoint: () => ({ clientNamePrefix: 'c', thingName: 't', endpoint: 'wss://e.test' }),
}));
vi.mock('@blueprintjs/core', async importOriginal => ({
  ...(await importOriginal()),
  // Its first state gives CSS that the test environment rejects.
  Slider: () => null,
}));

vi.setConfig({ testTimeout: 30_000 });

beforeEach(serveEvaluators);
afterEach(cleanup);

test('output from a remote device is shown in the REPL', async () => {
  const app = await setUpWithPlayground();
  const [{ default: RemoteExecutionSaga }, { store }] = await Promise.all([
    import('./RemoteExecutionSaga'),
    import('src/commons/application/store'),
  ]);
  // The device's messages go to the application's one store, which here is the test's.
  vi.spyOn(store, 'dispatch').mockImplementation(app.store.dispatch);
  app.store.runSaga(RemoteExecutionSaga);
  app.store.dispatch(app.RemoteExecutionActions.remoteExecConnect('playground', { id: 1 } as any));
  await vi.waitFor(() => expect(device.listeners.get('display')).toBeDefined());

  device.listeners.get('display')!('from the robot', 'output');
  device.listeners.get('display')!('and again', 'output');

  await app.screenShows(['from the robot\nand again']);
});
