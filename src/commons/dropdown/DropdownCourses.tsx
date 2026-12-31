import { Dialog, DialogBody, HTMLSelect } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { useNavigate } from 'react-router';
import { coursePaths } from 'src/commons/navigation/coursePaths';

import type { UserCourse } from '../application/types/SessionTypes';
import { permissionsFor } from '../permissions/permissions';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  courses: UserCourse[];
  courseId?: number;
};

function DropdownCourses({ isOpen, onClose, courses, courseId }: Props) {
  const navigate = useNavigate();

  const options = courses.map(course => ({
    value: course.courseId,
    label: course.courseName.concat(!course.viewable ? ' - disabled' : ''),
    disabled: !course.viewable && !permissionsFor(course.role).canManageCourse,
  }));

  const onChangeHandler = (e: React.ChangeEvent<HTMLSelectElement>) => {
    navigate(coursePaths(e.currentTarget.value).course);
    onClose();
  };

  return (
    <Dialog
      icon={IconNames.PROPERTIES}
      isCloseButtonShown
      isOpen={isOpen}
      onClose={onClose}
      title="My Courses"
    >
      <DialogBody>
        <p>Select a course to switch to:</p>
        <HTMLSelect
          value={courseId}
          options={options}
          fill
          onChange={onChangeHandler}
          disabled={courses.length <= 1}
        />
      </DialogBody>
    </Dialog>
  );
}

export default DropdownCourses;
