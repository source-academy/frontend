import Constants from 'src/commons/utils/Constants';
import classes from 'src/styles/AchievementDashboard.module.scss';

type Props = {
  studentXp: number;
};

// 36k XP = Level 37
function AchievementMilestone({ studentXp }: Props) {
  return (
    <div className={classes['milestone']}>
      <h3>Your Total XP</h3>
      <div className={classes['user-xp']}>{studentXp} XP</div>

      <h3>CA Achievement Level</h3>
      <div className={classes['details']}>
        <div className={classes['level-badge']}>
          <span className={classes['level-icon']} />
          <p>{Constants.caFulfillmentLevel}</p>
        </div>
        <p className={classes['description']}>Complete CS1101S CA Component</p>
      </div>
      <div className={classes['footer']}>
        <p>Full CA level of {Constants.caFulfillmentLevel} is subjected to change.</p>
      </div>
    </div>
  );
}

export default AchievementMilestone;
