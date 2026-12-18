import { Card, Classes, NonIdealState, Spinner, SpinnerSize } from '@blueprintjs/core';
import classNames from 'classnames';
import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import { Role } from 'src/commons/application/ApplicationTypes';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useSession } from 'src/commons/hooks/useSession';
import ResearchAgreementPrompt from 'src/commons/researchAgreementPrompt/ResearchAgreementPrompt';
import Constants from 'src/commons/utils/Constants';
import { assessmentTypeLink } from 'src/commons/utils/ParamParseHelper';
import classes from 'src/pages/academy/Academy.module.scss';

import SessionActions from '../../../commons/application/actions/SessionActions';
import { numberRegExp } from '../../../features/academy/AcademyTypes';

function Academy() {
  const dispatch = useAppDispatch();
  useEffect(() => {
    dispatch(SessionActions.fetchStudents());
    dispatch(SessionActions.fetchNotifications());
    dispatch(SessionActions.fetchTeamFormationOverviews(false));
  }, [dispatch]);

  const { agreedToResearch } = useSession();

  return (
    <div className={classes['Academy']}>
      {/* agreedToResearch has a default value of undefined in the store.
            It will take on null/true/false when the backend returns. */}
      {Constants.showResearchPrompt && agreedToResearch === null && <ResearchAgreementPrompt />}
      <Outlet />
    </div>
  );
}

function CourseSelectingAcademy() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { courseId, enableExamMode, role, assessmentConfigurations } = useSession();
  const { pathname } = useLocation();
  // Students cannot switch courses during an exam
  const isExamLocked = enableExamMode && role === Role.Student;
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

export const Component = CourseSelectingAcademy;
