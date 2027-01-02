import { z } from 'zod';

import { apiClient, coursePath } from '../api/apiClient';
import { codeVersionSchema, versionCodeSchema } from './versionSchemas';
import type { CodeVersionMetadata } from './WorkspaceTypes';

const versions = (questionId: number, courseId?: number, path = '') =>
  coursePath(`assessments/question/${questionId}/versions${path}`, courseId);

export async function getVersionHistory(
  questionId: number,
  courseId?: number,
): Promise<CodeVersionMetadata[]> {
  const fetched = await apiClient.getValidated(
    versions(questionId, courseId),
    z.array(codeVersionSchema),
  );
  return fetched.filter(version => version !== null);
}

export const getVersionCode = async (questionId: number, versionId: string, courseId?: number) =>
  apiClient.getValidated(versions(questionId, courseId, `/${versionId}`), versionCodeSchema);

export const updateVersionName = async (
  questionId: number,
  versionId: string,
  name: string,
  courseId?: number,
) => apiClient.putForStatus(versions(questionId, courseId, `/${versionId}/name`), { name });
