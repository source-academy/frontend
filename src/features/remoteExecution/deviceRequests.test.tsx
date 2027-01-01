import { Classes } from '@blueprintjs/core';
import { act, fireEvent, screen } from '@testing-library/react';
import {
  answer,
  dispatch,
  resetBackend,
  sent,
  sentRequests,
  settle,
  store,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import SideContentRemoteExecution from 'src/commons/sideContent/content/remoteExecution/SideContentRemoteExecution';
import { actions } from 'src/commons/utils/ActionsHelper';
import { showSimpleConfirmDialog } from 'src/commons/utils/DialogHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('src/commons/utils/DialogHelper', () => ({ showSimpleConfirmDialog: vi.fn() }));
vi.mock('react-qr-reader', () => ({ QrReader: () => null }));

const ev3 = { id: 42, title: 'Robot', type: 'EV3', secret: 's3cret' };
const list = { request: 'GET devices', token: 'access' };
const devices = () => store.getState().session.remoteExecutionDevices;

beforeEach(() => {
  resetBackend();
  answer('GET devices', { json: [ev3] });
});

const open = async () => {
  renderWithBackend(<SideContentRemoteExecution workspace="playground" />);
  await act(settle);
};
const click = async (element: Element) => {
  fireEvent.click(element);
  await act(settle);
};
const button = (icon: string) =>
  document.querySelector(`[data-icon="${icon}"]`)!.closest('button')!;
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

test('the devices are fetched and listed', async () => {
  await open();

  expect(sentRequests()).toEqual([list]);
  expect(screen.getByText('Robot (EV3)')).toBeInTheDocument();
});

test('a new device is registered, and the list fetched again', async () => {
  answer('POST devices', { json: ev3 });
  await open();
  await click(screen.getByText('Add new device...'));
  type('Name', 'Second');
  type('Secret', 'hush');
  await click(screen.getByRole('button', { name: 'Add' }));

  expect(sentRequests()).toEqual([
    list,
    {
      request: 'POST devices',
      token: 'access',
      body: { title: 'Second', type: 'EV3', secret: 'hush' },
    },
    list,
  ]);
});

describe.each([
  ['registering', 'Add new device...', 'Add', 'POST devices'],
  ['renaming', 'edit', 'Edit', 'POST devices/42'],
])('%s a device that the backend refuses', (_, opener, submit, request) => {
  const tryIt = async () => {
    await open();
    await click(opener === 'edit' ? button('edit') : screen.getByText(opener));
    type('Name', 'Second');
    type('Secret', 'hush');
    await click(screen.getByRole('button', { name: submit }));
  };

  test('is reported, and the dialog stays open', async () => {
    answer(request, { status: 500 });
    await tryIt();

    expect(warnings()).toHaveLength(1);
    expect(screen.getByLabelText('Name')).toHaveValue('Second');
    // A closing dialog stays in the document until it has animated out
    expect(screen.getByRole('dialog').closest(`.${Classes.OVERLAY}`)).toHaveClass(
      Classes.OVERLAY_OPEN,
    );
    expect(sent()).toEqual(['GET devices', request]);
  });

  test('because of a conflict shows what the backend says', async () => {
    answer(request, { status: 409, text: 'That secret is taken' });
    await tryIt();

    expect(screen.getByText(/That secret is taken/)).toBeInTheDocument();
    expect(warnings()).toEqual([]);
    expect(sent()).toEqual(['GET devices', request]);
  });
});

test('devices that cannot be fetched are reported, and one can still be added', async () => {
  answer('GET devices', { status: 500 });
  await open();

  expect(warnings()).not.toEqual([]);
  expect(screen.getByText('Add new device...')).toBeInTheDocument();
});

test('a device is renamed, and the list fetched again', async () => {
  answer('POST devices/42', { text: 'OK' });
  await open();
  await click(button('edit'));
  type('Name', 'Renamed');
  await click(screen.getByRole('button', { name: 'Edit' }));

  expect(sentRequests()).toEqual([
    list,
    { request: 'POST devices/42', token: 'access', body: { title: 'Renamed' } },
    list,
  ]);
});

describe('deleting a device', () => {
  test('is sent once confirmed, and the list fetched again', async () => {
    vi.mocked(showSimpleConfirmDialog).mockResolvedValue(true);
    answer('DELETE devices/42', { text: '' });
    await open();
    await click(button('trash'));

    expect(warnings()).toEqual([]);
    expect(sent()).toEqual(['GET devices', 'DELETE devices/42', 'GET devices']);
  });

  test('is not sent if declined', async () => {
    vi.mocked(showSimpleConfirmDialog).mockResolvedValue(false);
    await open();
    await click(button('trash'));

    expect(sent()).toEqual(['GET devices']);
  });

  test('that fails is reported', async () => {
    vi.mocked(showSimpleConfirmDialog).mockResolvedValue(true);
    answer('DELETE devices/42', { status: 500 });
    await open();
    await click(button('trash'));

    expect(sent()).toEqual(['GET devices', 'DELETE devices/42']);
    expect(warnings()).not.toEqual([]);
    expect(devices()).toEqual([ev3]);
  });
});

test('connecting asks where the device is, and reports if that fails', async () => {
  answer('GET devices/42/ws_endpoint', { status: 500 });
  await dispatch(actions.remoteExecConnect('playground', ev3));

  expect(sentRequests()).toEqual([{ request: 'GET devices/42/ws_endpoint', token: 'access' }]);
  expect(store.getState().session.remoteExecutionSession?.connection.status).toBe('FAILED');
});
