import { z } from 'zod';

import { apiClient, coursePath } from '../api/apiClient';
import { courseUserSchema } from './schemas';

export const getCourseUsers = async () =>
  apiClient.getValidated(coursePath('admin/users'), z.array(courseUserSchema));
