import { Checkbox, H5, NonIdealState, Spinner } from '@blueprintjs/core';
import classNames from 'classnames';

type Props = {
  comments: string[];
  isLoading: boolean;
  selectedIndices: number[];
  onToggle: (index: number) => void;
};

function GradingCommentSelector(props: Props) {
  return (
    <div
      className={classNames(
        'text-center flex! flex-col justify-center',
        'text-sm rounded-sm bg-(--cadet-color-1)',
        'mt-1 mb-1 p-2',
      )}
    >
      <H5 className="mb-3">LLM Comment Suggestions:</H5>

      {props.isLoading ? (
        <NonIdealState icon={<Spinner />} />
      ) : (
        <div>
          {props.comments.length > 0 ? (
            props.comments.map((comment, index) => {
              const isSelected = props.selectedIndices.includes(index);

              return (
                <div
                  key={index}
                  className={classNames(
                    'm-0.5 p-1.5 w-full rounded border',
                    isSelected
                      ? 'bg-(--cadet-color-3) border-(--cadet-color-4)'
                      : 'bg-(--cadet-color-2) border-(--cadet-color-3)',
                  )}
                >
                  <div className="flex items-start gap-2 text-left">
                    <Checkbox
                      checked={isSelected}
                      onChange={() => props.onToggle(index)}
                      className="m-0"
                    />
                    <div className="flex-1 cursor-pointer" onClick={() => props.onToggle(index)}>
                      {comment}
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <span>No Comments Generated</span>
          )}
        </div>
      )}
    </div>
  );
}

export default GradingCommentSelector;
