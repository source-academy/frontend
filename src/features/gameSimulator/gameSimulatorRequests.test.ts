import {
  answer,
  resetBackend,
  sent,
  sentRequests,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import {
  deleteChapterRequest,
  deleteS3File,
  fetchChapters,
  fetchTextAssets,
  updateChapterRequest,
  uploadAssetsToS3,
} from './GameSimulatorService';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('../game/SourceAcademyGame', () => ({
  default: {
    getInstance: () => ({
      getAccountInfo: () => ({ accessToken: 'access', refreshToken: 'refresh' }),
    }),
  },
}));

beforeEach(resetBackend);

const chapters = [
  { title: 'B', openAt: '2030-01-02', filenames: ['b'] },
  { title: 'A', openAt: '2030-01-01', filenames: ['a'] },
];

describe('the game simulator', () => {
  test('lists the text files of the stories', async () => {
    answer('GET courses/1/admin/assets/stories', {
      json: ['stories/a.txt', 'stories/b.png', 'other/c.txt'],
    });

    expect(await fetchTextAssets()).toEqual(['a.txt']);
  });

  test('lists nothing when the backend refuses', async () => {
    answer('GET courses/1/admin/assets/stories', { status: 400 });

    expect(await fetchTextAssets()).toEqual([]);
  });

  test('says what the backend says to a refused deletion or upload', async () => {
    answer('DELETE courses/1/admin/assets/ui/a.png', { status: 400, text: 'No such file' });
    answer('POST courses/1/admin/assets/ui/a.png', { status: 400, text: 'Too large' });

    expect(await deleteS3File('ui/a.png')).toBe('No such file');
    expect(await uploadAssetsToS3([new File(['x'], 'a.png')] as any, 'ui')).toBe(
      'a.png => Too large',
    );
  });

  test('lists the chapters, earliest first', async () => {
    answer('GET courses/1/stories/', { json: chapters });

    expect((await fetchChapters()).map(c => (c as any).title)).toEqual(['A', 'B']);
  });

  test.each([
    [200, '', 'Chapter successfully created/updated'],
    [400, 'Bad', 'Bad'],
  ])('reports a chapter saved with %i', async (status, text, message) => {
    answer('POST courses/1/admin/stories/3', { status, text });

    expect(await updateChapterRequest('3', { title: 'A' })).toBe(message);
    expect(sentRequests()[0].body).toEqual({ title: 'A' });
  });

  test('reports why a chapter was not deleted', async () => {
    answer('DELETE courses/1/admin/stories/3', { status: 400, text: 'No' });

    expect(await deleteChapterRequest('3')).toBe('No');
    expect(sent()).toEqual(['DELETE courses/1/admin/stories/3']);
  });
});
