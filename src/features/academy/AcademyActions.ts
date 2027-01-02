import type { UpdateCourseConfiguration } from 'src/commons/application/types/SessionTypes';
import { createActions } from 'src/commons/redux/utils';

const AcademyActions = createActions('academy', {
  createCourse: (courseConfig: UpdateCourseConfiguration) => courseConfig,
});

// For compatibility with existing code (actions helper)
export default AcademyActions;
