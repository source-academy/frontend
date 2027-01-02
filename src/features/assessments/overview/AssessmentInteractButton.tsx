import { Button } from '@blueprintjs/core';
import { type IconName, IconNames } from '@blueprintjs/icons';
import { NavLink } from 'react-router';
import {
  type AssessmentOverview,
  AssessmentStatuses,
} from 'src/commons/assessment/AssessmentTypes';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import { filterNotificationsByAssessment } from 'src/commons/notifications/NotificationBadgeHelper';
import { useAcknowledgeNotifications } from 'src/commons/notifications/useAcknowledgeNotifications';
import Constants from 'src/commons/utils/Constants';

type Props = {
  overview: AssessmentOverview;
};

function AssessmentInteractButton({ overview }: Props) {
  const courseId = useAppSelector(state => state.session.courseId);
  const acknowledge = useAcknowledgeNotifications();
  const { icon, label, optionalLabel } = createButtonConfiguration(overview.status);

  return (
    <NavLink
      to={coursePaths(courseId).assessment(overview.type, overview.id, Constants.defaultQuestionId)}
    >
      <Button
        icon={icon}
        variant="minimal"
        onClick={() => acknowledge(filterNotificationsByAssessment(overview.id))}
      >
        <span data-testid="Assessment-Attempt-Button">{label}</span>
        {optionalLabel && <span className="custom-hidden-xxxs">{optionalLabel}</span>}
      </Button>
    </NavLink>
  );
}

type ButtonConfiguration = {
  icon: IconName;
  label: string;
  optionalLabel?: string;
};

const createButtonConfiguration = (
  overviewStatus: AssessmentOverview['status'],
): ButtonConfiguration => {
  let icon: IconName;
  let label: string;
  let optionalLabel: string | undefined;

  switch (overviewStatus) {
    case AssessmentStatuses.not_attempted:
      icon = IconNames.PLAY;
      label = 'Attempt';
      break;
    case AssessmentStatuses.attempting:
      icon = IconNames.PLAY;
      label = 'Continue';
      optionalLabel = ' Attempt';
      break;
    case AssessmentStatuses.attempted:
      icon = IconNames.EDIT;
      label = 'Review';
      optionalLabel = ' Attempt';
      break;
    case AssessmentStatuses.submitted:
      icon = IconNames.EYE_OPEN;
      label = 'Review';
      optionalLabel = ' Submission';
      break;
    default:
      // If we reach this case, backend data did not fit IAssessmentOverview
      icon = IconNames.PLAY;
      label = 'Review';
      break;
  }

  return { icon, label, optionalLabel };
};

export default AssessmentInteractButton;
