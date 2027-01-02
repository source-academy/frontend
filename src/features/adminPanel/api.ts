import { apiClient, coursePath } from 'src/commons/api/apiClient';
import type { Role } from 'src/commons/application/ApplicationTypes';
import type {
  AdminPanelCourseRegistration,
  CourseConfiguration,
  UpdateCourseConfiguration,
} from 'src/commons/application/types/SessionTypes';
import type { AssessmentConfiguration } from 'src/commons/assessment/AssessmentTypes';

import type { UsernameRoleGroup } from './subcomponents/AddUserPanel';
import type {
  PixelbotCategory,
  PixelbotDocumentSaveEntry,
  PixelbotDocumentsIndex,
  PixelbotDocumentUploadEntry,
} from './subcomponents/PixelbotDocumentsTypes';

const documents = (path = '') => coursePath(`admin/pixelbot_documents${path}`);
const categories = (path = '') => coursePath(`admin/pixelbot_categories${path}`);

export const getPixelbotDocuments = async () => apiClient.get<PixelbotDocumentsIndex>(documents());

export const getPixelbotDocumentMapPreview = async () =>
  apiClient
    .get<{ documentMap: unknown[] }>(documents('/map_preview'))
    .then(data => data.documentMap);

export const uploadPixelbotDocuments = async (files: File[]) => {
  const body = new FormData();
  files.forEach(file => body.append('files[]', file));
  return apiClient
    .post<{ entries: PixelbotDocumentUploadEntry[] }>(documents('/upload'), body)
    .then(data => data.entries);
};

export const savePixelbotDocuments = async (entries: PixelbotDocumentSaveEntry[]) =>
  apiClient.put<PixelbotDocumentsIndex>(documents(), { entries });

export const deletePixelbotDocument = async (documentId: number) =>
  apiClient.delete(documents(`/${documentId}`));

export const createPixelbotCategory = async (name: string) =>
  apiClient.post<PixelbotCategory>(categories(), { name });

export const renamePixelbotCategory = async (categoryId: number, name: string) =>
  apiClient.put<PixelbotCategory>(categories(`/${categoryId}`), { name });

export const deletePixelbotCategory = async (categoryId: number) =>
  apiClient.delete(categories(`/${categoryId}`));

export const getCourseConfig = async () =>
  apiClient.get<{ config: CourseConfiguration | null }>(coursePath('config'));

export const updateCourseConfig = async (config: UpdateCourseConfiguration) =>
  apiClient.putForStatus(coursePath('admin/config'), { ...config, enableStories: false });

/** Resolves with the text of the reply. */
export const createCourse = async (config: UpdateCourseConfiguration) =>
  apiClient.postForText('config/create', { ...config, enableStories: false });

export const getAssessmentConfigs = async () =>
  apiClient.get<AssessmentConfiguration[]>(coursePath('admin/config/assessment_configs'));

/** `courseId` is for a course that is not the selected one yet. */
export const updateAssessmentConfigs = async (
  assessmentConfigs: AssessmentConfiguration[],
  courseId?: number,
) =>
  apiClient.putForStatus(
    courseId === undefined
      ? coursePath('admin/config/assessment_configs')
      : `courses/${courseId}/admin/config/assessment_configs`,
    { assessmentConfigs },
  );

export const deleteAssessmentConfig = async (assessmentConfigId: number) =>
  apiClient.delete(coursePath(`admin/config/assessment_config/${assessmentConfigId}`));

export const getUserCourseRegistrations = async () =>
  apiClient.get<AdminPanelCourseRegistration[]>(coursePath('admin/users'));

export const addUsers = async (users: UsernameRoleGroup[], provider: string) =>
  apiClient.putForStatus(coursePath('admin/users'), { users, provider });

export const updateUserRole = async (courseRegId: number, role: Role) =>
  apiClient.putForStatus(coursePath(`admin/users/${courseRegId}/role`), { role });

export const removeUser = async (courseRegId: number) =>
  apiClient.delete(coursePath(`admin/users/${courseRegId}`));

export const updateResearchAgreement = async (agreedToResearch: boolean) =>
  apiClient.putForStatus(coursePath('user/research_agreement'), { agreedToResearch });
