import { apiClient, coursePath } from '../api/apiClient';
import type { CodeVersion, CodeVersionMetadata } from './WorkspaceTypes';

type VersionResponse = {
  id: number | null;
  name?: string;
  inserted_at: string | null;
  content?: { code?: unknown };
};

const versions = (questionId: number, path = '') =>
  coursePath(`assessments/question/${questionId}/versions${path}`);

export const getVersionHistory = async (questionId: number): Promise<CodeVersionMetadata[]> => {
  const response = await apiClient.get<VersionResponse[]>(versions(questionId));
  return response
    .filter(version => version.id != null && version.inserted_at != null)
    .map(version => ({
      id: String(version.id),
      name: version.name,
      timestamp: new Date(version.inserted_at!).getTime(),
    }));
};

/** Resolves with `null` for a version without code or date. */
export const getVersionCode = async (
  questionId: number,
  versionId: string,
): Promise<CodeVersion | null> => {
  const version = await apiClient.get<VersionResponse>(versions(questionId, `/${versionId}`));
  if (typeof version.content?.code !== 'string' || version.inserted_at == null) {
    return null;
  }
  return {
    id: String(version.id),
    name: version.name,
    code: version.content.code,
    // A date without a time zone is in UTC
    timestamp: new Date(
      /[Z+]/.test(version.inserted_at.slice(19)) ? version.inserted_at : version.inserted_at + 'Z',
    ).getTime(),
  };
};

export const updateVersionName = async (questionId: number, versionId: string, name: string) =>
  apiClient.putForStatus(versions(questionId, `/${versionId}/name`), { name });
