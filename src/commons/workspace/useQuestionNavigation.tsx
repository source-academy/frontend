import { useNavigate } from 'react-router';

import ControlBarNextButton from '../controlBar/ControlBarNextButton';
import ControlBarPreviousButton from '../controlBar/ControlBarPreviousButton';
import ControlBarQuestionViewButton from '../controlBar/ControlBarQuestionViewButton';

type Options = {
  /** Counted from 0. */
  questionId: number;
  questionCount: number;
  questionPath: (questionId: number) => string;
  listPath: string;
  onChangeQuestion?: () => void;
  /** Wraps what leads onwards, so that it can be refused. Going back is never refused. */
  guard?: (leave: () => void) => () => void;
  /** Takes the place of the return to the list on the last question. */
  onSubmit?: () => void;
};

/**
 * The buttons that lead between the questions of a workspace. They are made by a function, since a
 * page knows its questions only after it has loaded them.
 */
export function useQuestionNavigation() {
  const navigate = useNavigate();

  return ({
    questionId,
    questionCount,
    questionPath,
    listPath,
    onChangeQuestion,
    guard = leave => leave,
    onSubmit,
  }: Options) => {
    const questionProgress: [number, number] = [questionId + 1, questionCount];
    const goToQuestion = (id: number) => {
      navigate(questionPath(id));
      onChangeQuestion?.();
    };

    return [
      <ControlBarPreviousButton
        onClick={() => goToQuestion(questionId - 1)}
        questionProgress={questionProgress}
        key="previous_question"
      />,
      <ControlBarQuestionViewButton questionProgress={questionProgress} key="question_view" />,
      <ControlBarNextButton
        onClickNext={guard(() => goToQuestion(questionId + 1))}
        onClickReturn={guard(() => navigate(listPath))}
        onClickSubmit={onSubmit && guard(onSubmit)}
        submitOnFinish={onSubmit !== undefined}
        questionProgress={questionProgress}
        key="next_question"
      />,
    ];
  };
}
