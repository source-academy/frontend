import { apiClient, coursePath } from 'src/commons/api/apiClient';

import { gradingSummarySchema } from './schemas';

export const getGradingSummary = async () =>
  apiClient.getValidated(coursePath('admin/grading/summary'), gradingSummarySchema);
