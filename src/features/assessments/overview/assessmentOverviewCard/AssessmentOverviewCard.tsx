import { Card, Elevation, H6, Icon, Text, Tooltip } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import classNames from 'classnames';
import defaultCoverImage from 'src/assets/default_cover_image.jpg';
import type { AssessmentOverview } from 'src/commons/assessment/AssessmentTypes';
import { useResponsive } from 'src/commons/hooks/useResponsive';
import { filterNotificationsByAssessment } from 'src/commons/notifications/NotificationBadgeHelper';
import NotificationBadge from 'src/commons/notifications/SessionNotificationBadge';
import Markdown from 'src/commons/ui/Markdown';
import { beforeNow, getPrettyDate, getPrettyDateAfterHours } from 'src/commons/utils/DateHelper';
import classes from 'src/styles/Assessment.module.scss';

import AssessmentInteractButton from '../AssessmentInteractButton';
import AssessmentOverviewCardTitle from './AssessmentOverviewCardTitle';

type Props = {
  /** The assessment overview to display */
  overview: AssessmentOverview;
  /** Will only render the attempt button if true, regardless of attempt status. */
  renderAttemptButton: boolean;
  renderGradingTooltip: boolean;
  makeSubmissionButton: (overview: AssessmentOverview) => React.ReactElement;
};

/** A card to display `AssessmentOverview`s. */
function AssessmentOverviewCard({
  overview,
  renderAttemptButton,
  renderGradingTooltip,
  makeSubmissionButton,
}: Props) {
  const { isMobileBreakpoint } = useResponsive();
  return (
    <div>
      <Card className={classNames('row', classes['listing'])} elevation={Elevation.ONE}>
        <div className={classNames(classes['listing-picture'], !isMobileBreakpoint && 'col-xs-3')}>
          <NotificationBadge
            className="badge"
            notificationFilter={filterNotificationsByAssessment(overview.id)}
            large
          />
          <img
            alt="Assessment"
            className={`cover-image-${overview.status}`}
            src={overview.coverImage ? overview.coverImage : defaultCoverImage}
          />
        </div>
        <div className={classNames(classes['listing-text'], !isMobileBreakpoint && 'col-xs-9')}>
          <AssessmentOverviewCardTitle
            overview={overview}
            renderProgressStatus={renderGradingTooltip}
            makeSubmissionButton={makeSubmissionButton}
          />
          <div className="flex gap-2">
            <H6>
              {overview.isGradingPublished
                ? `XP: ${overview.xp} / ${overview.maxXp}`
                : `Max XP: ${overview.maxXp}`}
            </H6>
            {overview.earlySubmissionXp > 0 && (
              <Tooltip
                content={`Max XP ends on ${getPrettyDateAfterHours(overview.openAt, overview.hoursBeforeEarlyXpDecay)}`}
              >
                <Icon icon={IconNames.INFO_SIGN} />
              </Tooltip>
            )}
          </div>
          <div className={classes['listing-description']}>
            <Markdown content={overview.shortSummary} />
          </div>
          {overview.maxTeamSize > 1 ? (
            <div className="listing-team_information">
              <H6> This is a team assessment. </H6>
            </div>
          ) : (
            <div>
              <H6> This is an individual assessment. </H6>
            </div>
          )}
          <div className={classes['listing-footer']}>
            <div>
              <Text className={classes['listing-due-date']}>
                <Icon className={classes['listing-due-icon']} size={12} icon={IconNames.CALENDAR} />
                {`${beforeNow(overview.openAt) ? 'Opened' : 'Opens'}: ${getPrettyDate(
                  overview.openAt,
                )}`}
              </Text>
              {beforeNow(overview.openAt) && (
                <Text className={classes['listing-due-date']}>
                  <Icon className={classes['listing-due-icon']} size={12} icon={IconNames.TIME} />
                  {`Due: ${getPrettyDate(overview.closeAt)}`}
                </Text>
              )}
            </div>
            <div className={classes['listing-button']}>
              {renderAttemptButton ? <AssessmentInteractButton overview={overview} /> : null}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default AssessmentOverviewCard;
