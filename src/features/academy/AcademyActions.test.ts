import type { UpdateCourseConfiguration } from 'src/commons/application/types/SessionTypes';
import { expect, test } from 'vitest';

import AcademyActions from './AcademyActions';

test('createCourse generates correct action object', () => {
  const courseConfig: UpdateCourseConfiguration = {
    courseName: 'CS1101S Programming Methodology (AY20/21 Sem 1)',
    courseShortName: 'CS1101S',
    viewable: true,
    enableGame: true,
    enableAchievements: true,
    enableOverallLeaderboard: true,
    enableContestLeaderboard: true,
    sourceChapter: 1,
    moduleHelpText: 'Help Text',
  };

  const action = AcademyActions.createCourse(courseConfig);
  expect(action).toEqual({
    type: AcademyActions.createCourse.type,
    payload: courseConfig,
  });
});
