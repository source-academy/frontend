import { apiClient, coursePath } from 'src/commons/api/apiClient';

import type { GradingSummary } from './DashboardTypes';

export const getGradingSummary = async () =>
  apiClient.get<GradingSummary>(coursePath('admin/grading/summary'));
