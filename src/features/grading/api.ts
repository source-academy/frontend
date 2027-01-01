import { apiClient, coursePath } from 'src/commons/api/apiClient';

export const generateComments = async (answerId: number) =>
  apiClient.post<{ comments: string[] }>(coursePath(`admin/generate-comments/${answerId}`));

export const saveFinalComment = async (answerId: number, comment: string) =>
  apiClient.postForStatus(coursePath(`admin/save-final-comment/${answerId}`), { comment });
