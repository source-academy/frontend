import { apiClient, coursePath } from 'src/commons/api/apiClient';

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
