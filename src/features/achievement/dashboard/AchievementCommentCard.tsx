import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import type { Assessment } from 'src/commons/assessment/AssessmentTypes';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import { showWarningMessage } from 'src/commons/utils/notifications/NotificationsHelper';

type Props = {
  assessment: Assessment;
  showToQuestion: boolean;
};

function AchievementCommentCard({ assessment, showToQuestion }: Props) {
  const navigate = useNavigate();
  const courseId = useAppSelector(store => store.session.courseId);
  const toMission = useMemo(
    () => (questionId: number) => {
      if (!courseId) {
        showWarningMessage('Course ID not found');
        return;
      }

      navigate(coursePaths(courseId).assessment(assessment?.type, assessment?.id, questionId));
    },
    [assessment?.id, assessment?.type, courseId, navigate],
  );

  return (
    <div>
      <h1 className="pl-8">Feedback</h1>
      <div className="pl-8 pr-8">
        {assessment &&
          assessment.questions.map((question, index) => (
            <div className="flex mb-2" key={index}>
              <span>
                <h2 className="mt-0">{'Q' + (index + 1)}</h2>
              </span>

              <div className="grow block px-4 whitespace-pre-wrap [word-break:break-word]">
                <p>{question.comments === null ? 'No Comments' : question.comments}</p>
                <p className="font-bold text-[orange]">
                  {'XP: ' + question.xp + '/' + question.maxXp}
                </p>
              </div>

              {showToQuestion && (
                <button
                  className="flex-none h-8 w-24 mb-4 rounded"
                  onClick={() => toMission(index)}
                >
                  {'To Question'}
                </button>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}

export default AchievementCommentCard;
