import { act, fireEvent, screen } from '@testing-library/react';
import {
  answer,
  resetBackend,
  sent,
  sentRequests,
  settle,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { showSimpleConfirmDialog } from 'src/commons/utils/DialogHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import PixelbotDocumentsPanel from './subcomponents/PixelbotDocumentsPanel';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('src/commons/utils/DialogHelper', () => ({ showSimpleConfirmDialog: vi.fn() }));

const INDEX = 'GET courses/1/admin/pixelbot_documents';
const notes = {
  id: 7,
  categoryId: 3,
  docKey: 'k',
  title: 'Notes',
  description: 'About streams',
  releaseDate: '2026-01-01',
  filename: 'notes.pdf',
  mediaType: 'application/pdf',
};
const index = {
  categories: [
    { id: 3, name: 'Lectures' },
    { id: 4, name: 'Empty' },
  ],
  documents: [notes],
};

beforeEach(() => {
  resetBackend();
  answer(INDEX, { json: index });
});

const open = async () => {
  renderWithBackend(<PixelbotDocumentsPanel />);
  await act(settle);
};
const click = async (element: Element) => {
  fireEvent.click(element);
  await act(settle);
};
const button = (name: string | RegExp, nth = 0) => screen.getAllByRole('button', { name })[nth];
const typeAndLeave = async (element: Element, value: string) => {
  fireEvent.change(element, { target: { value } });
  fireEvent.blur(element);
  await act(settle);
};
/** What was sent after the list was first fetched */
const changes = () => sentRequests().slice(1);
const put = (request: string, body?: unknown) => ({
  request,
  token: 'access',
  ...(body !== undefined && { body }),
});

test('the directory is fetched and listed', async () => {
  await open();

  expect(sentRequests()).toEqual([put(INDEX)]);
  expect(screen.getByText('Lectures')).toBeInTheDocument();
});

test('a failure to fetch the directory is shown', async () => {
  answer(INDEX, { status: 500 });
  await open();

  expect(screen.getByText('Failed to load pixelbot documents.')).toBeInTheDocument();
});

describe('a change to the directory is sent, and the directory fetched again', () => {
  test('creating a category', async () => {
    await open();
    await click(button('New category'));
    await typeAndLeave(screen.getByPlaceholderText('Category name'), 'Labs');

    expect(changes()).toEqual([
      put('POST courses/1/admin/pixelbot_categories', { name: 'Labs' }),
      put(INDEX),
    ]);
  });

  test('renaming a category', async () => {
    await open();
    await click(button('Rename category'));
    await typeAndLeave(screen.getByDisplayValue('Lectures'), 'Talks');

    expect(changes()).toEqual([
      put('PUT courses/1/admin/pixelbot_categories/3', { name: 'Talks' }),
      put(INDEX),
    ]);
  });

  test('deleting an empty category', async () => {
    await open();
    await click(button('Delete category', 1));

    expect(changes()).toEqual([put('DELETE courses/1/admin/pixelbot_categories/4'), put(INDEX)]);
  });

  test('editing a document', async () => {
    await open();
    await click(button('Expand Lectures'));
    await click(button('Edit document'));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Streams' } });
    await click(button('Save changes'));

    expect(changes()).toEqual([
      put('PUT courses/1/admin/pixelbot_documents', {
        entries: [
          {
            id: 7,
            categoryId: 3,
            title: 'Streams',
            description: 'About streams',
            releaseDate: '2026-01-01',
          },
        ],
      }),
      put(INDEX),
    ]);
  });

  test('deleting a document', async () => {
    vi.mocked(showSimpleConfirmDialog).mockResolvedValue(true);
    await open();
    await click(button('Expand Lectures'));
    await click(button('Delete document'));

    expect(changes()).toEqual([put('DELETE courses/1/admin/pixelbot_documents/7'), put(INDEX)]);
  });
});

test('a change that the backend refuses is reported, and nothing is fetched again', async () => {
  answer('DELETE courses/1/admin/pixelbot_categories/4', { status: 400 });
  await open();
  await click(button('Delete category', 1));

  expect(sent()).toEqual([INDEX, 'DELETE courses/1/admin/pixelbot_categories/4']);
  expect(warnings()).not.toEqual([]);
});

test('the document map is fetched when asked for', async () => {
  answer(`${INDEX}/map_preview`, { json: { documentMap: ['streams'] } });
  await open();
  await click(button('View document map'));

  expect(changes()).toEqual([put(`${INDEX}/map_preview`)]);
  expect(screen.getByDisplayValue(/"streams"/)).toBeInTheDocument();
});

const addFile = async () => {
  await click(button('Add documents'));
  const file = new File(['%PDF'], 'new.pdf', { type: 'application/pdf' });
  fireEvent.drop(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
  await act(settle);
  return file;
};
const UPLOAD = 'POST courses/1/admin/pixelbot_documents/upload';
const uploaded = {
  status: 'ready',
  s3Key: 's3/new',
  filename: 'new.pdf',
  mediaType: 'application/pdf',
  title: 'Trees',
  description: 'About trees',
  releaseDate: '2026-02-01',
};

test('a failed upload is reported, and can be retried', async () => {
  answer(UPLOAD, { status: 500 }, { json: { entries: [uploaded] } });
  await open();
  await addFile();

  expect(screen.getByText('Upload failed. Please retry.')).toBeInTheDocument();
  expect(warnings()).not.toEqual([]);

  await click(button('Retry processing'));

  expect(screen.getByDisplayValue('Trees')).toBeInTheDocument();
});

test('documents that cannot be saved stay in the dialog', async () => {
  answer(UPLOAD, { json: { entries: [uploaded] } });
  answer('PUT courses/1/admin/pixelbot_documents', { status: 500 });
  await open();
  await addFile();
  fireEvent.change(screen.getByLabelText('Category *'), { target: { value: '3' } });
  await click(button(/Save all documents/));

  expect(warnings()).not.toEqual([]);
  expect(screen.getByDisplayValue('Trees')).toBeInTheDocument();
  expect(sent().filter(request => request === INDEX)).toHaveLength(1);
});

test('a document map that cannot be fetched is reported', async () => {
  answer(`${INDEX}/map_preview`, { status: 500 });
  await open();
  await click(button('View document map'));

  expect(screen.getByDisplayValue('Failed to load document map.')).toBeInTheDocument();
  expect(warnings()).not.toEqual([]);
});

test('added files are uploaded, then saved as documents', async () => {
  answer(UPLOAD, { json: { entries: [uploaded] } });
  await open();
  const file = await addFile();

  const [upload] = changes();
  expect(upload.request).toBe(UPLOAD);
  expect((upload.body as FormData).getAll('files[]')).toEqual([file]);

  fireEvent.change(screen.getByLabelText('Category *'), { target: { value: '3' } });
  await click(button(/Save all documents/));

  expect(changes().slice(1)).toEqual([
    put('PUT courses/1/admin/pixelbot_documents', {
      entries: [
        {
          categoryId: 3,
          title: 'Trees',
          description: 'About trees',
          releaseDate: '2026-02-01',
          s3Key: 's3/new',
          filename: 'new.pdf',
          mediaType: 'application/pdf',
        },
      ],
    }),
    put(INDEX),
  ]);
});
