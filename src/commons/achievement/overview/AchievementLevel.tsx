import { ProgressBar } from '@blueprintjs/core';
import { useState } from 'react';
import classes from 'src/styles/AchievementDashboard.module.scss';

import { xpPerLevel } from '../../../features/achievement/AchievementConstants';
import Constants from '../../utils/Constants';
import AchievementMilestone from './AchievementMilestone';

type Props = {
  studentXp: number;
};

function AchievementLevel({ studentXp }: Props) {
  const [showMilestone, setShowMilestone] = useState(false);
  const displayMilestone = () => setShowMilestone(true);
  const hideMilestone = () => setShowMilestone(false);

  // start at level 1
  const level = Math.floor(studentXp / xpPerLevel) + 1;
  const progress = studentXp % xpPerLevel;
  const progressFrac = progress / xpPerLevel;

  return (
    <div className={classes['level']} onMouseEnter={displayMilestone} onMouseLeave={hideMilestone}>
      <div className={classes['level-badge']}>
        <span className={classes['level-icon']} />
        <p>{`Level ${level}`}</p>
      </div>
      <span className={classes['level-progress']}>
        <ProgressBar
          animate={false}
          className={classes['progress-bar']}
          stripes={false}
          value={progressFrac}
        />
        <p>
          {progress} / {xpPerLevel} XP
        </p>
      </span>
      {Constants.caFulfillmentLevel !== 0 && showMilestone && (
        <AchievementMilestone studentXp={studentXp} />
      )}
    </div>
  );
}

export default AchievementLevel;
