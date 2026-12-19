import { Dialog, DialogBody, HTMLSelect } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { useNavigate } from 'react-router';
import { useExamModePreview } from 'src/commons/hooks/useExamModePreview';
import { useSession } from 'src/commons/hooks/useSession';

import { Role } from '../application/ApplicationTypes';
import type { UserCourse } from '../application/types/SessionTypes';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  courses: UserCourse[];
  courseId?: number;
};

function DropdownCourses({ isOpen, onClose, courses, courseId }: Props) {
  const navigate = useNavigate();
  const { isExamStudent } = useSession();
  const isExamModePreview = useExamModePreview();

  const options = courses.map(course => ({
    value: course.courseId,
    label: course.courseName.concat(!course.viewable ? ' - disabled' : ''),
    disabled: !course.viewable && course.role !== Role.Admin,
  }));

  const onChangeHandler = (e: React.ChangeEvent<HTMLSelectElement>) => {
    navigate(`/courses/${e.currentTarget.value}`);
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
          disabled={courses.length <= 1 || isExamModePreview || isExamStudent}
        />
      </DialogBody>
    </Dialog>
  );
}

export default DropdownCourses;
