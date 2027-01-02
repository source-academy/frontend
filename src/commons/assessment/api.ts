import { z } from 'zod';

import { apiClient, coursePath } from '../api/apiClient';
import { assessmentOverviewSchema } from './schemas';

export const getAssessmentOverviews = async (courseId?: number) =>
  apiClient.getValidated(coursePath('assessments', courseId), z.array(assessmentOverviewSchema));
