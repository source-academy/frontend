import { sortBy } from 'lodash-es';
import { apiClient, coursePath } from 'src/commons/api/apiClient';
import { showApiError } from 'src/commons/api/showApiError';

import { toTxtPath } from '../assets/TextAssets';
import type { GameChapter } from './GameChapterTypes';

/**
 * Fetches all chapters from the backend
 *
 * @returns {Promise<GameChapter[]>} - All the chapter objects in a list
 */
export async function fetchGameChapters(): Promise<GameChapter[]> {
  const chapterDetails = await apiClient.get<any[]>(coursePath('stories')).catch(showApiError);
  if (!chapterDetails) {
    return [];
  }
  const sortedChapters = sortBy(chapterDetails, chapterDetail => new Date(chapterDetail.openAt));
  sortedChapters.forEach(chapter => (chapter.filenames = chapter.filenames.map(toTxtPath)));
  return sortedChapters;
}
