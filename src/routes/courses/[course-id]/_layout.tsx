import { Card, Classes, NonIdealState, Spinner, SpinnerSize } from '@blueprintjs/core';
import classNames from 'classnames';
import { useEffect } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useSession } from 'src/commons/hooks/useSession';
import { assessmentTypeLink } from 'src/commons/utils/ParamParseHelper';
import Academy from 'src/pages/academy/Academy';
import classes from 'src/pages/academy/Academy.module.scss';

import SessionActions from '../../../commons/application/actions/SessionActions';
import { numberRegExp } from '../../../features/academy/AcademyTypes';

function CourseLayoutPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { courseId, isExamStudent, assessmentConfigurations } = useSession();
  const { pathname } = useLocation();
  // Students cannot switch courses during an exam
  const isExamLocked = isExamStudent;
  const { courseId: routeCourseIdStr } = useParams<{ courseId?: string }>();
  const routeCourseId = routeCourseIdStr != null ? parseInt(routeCourseIdStr, 10) : undefined;

  useEffect(() => {
    // Regex to handle case where routeCourseIdStr is not a number
    if (!routeCourseIdStr?.match(numberRegExp)) {
      navigate('/');
      return;
    }

    if (routeCourseId !== undefined && !Number.isNaN(routeCourseId) && courseId !== routeCourseId) {
      if (isExamLocked && courseId !== undefined) {
        navigate(`/courses/${courseId}`, { replace: true });
      } else {
        dispatch(SessionActions.updateLatestViewedCourse(routeCourseId));
      }
    }
  }, [courseId, dispatch, routeCourseId, navigate, routeCourseIdStr, isExamLocked]);

  const coursePath = `/courses/${courseId}`;
  const section = pathname.slice(coursePath.length).split('/')[1];
  if (
    isExamLocked &&
    routeCourseId === courseId &&
    section &&
    section !== 'not-found' &&
    !assessmentConfigurations?.some(config => assessmentTypeLink(config.type) === section)
  ) {
    return <Navigate to={coursePath} replace />;
  }

  return Number.isNaN(routeCourseId) ? (
    <Navigate to="/" />
  ) : routeCourseId === courseId ? (
    <Academy />
  ) : (
    <div className={classNames(classes['Academy-switching-courses'], Classes.DARK)}>
      <Card className={Classes.ELEVATION_4}>
        <NonIdealState
          description="Switching courses..."
          icon={<Spinner size={SpinnerSize.LARGE} />}
        />
      </Card>
    </div>
  );
}

export const Component = CourseLayoutPage;

export default CourseLayoutPage;
