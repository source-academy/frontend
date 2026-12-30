import { Card, Elevation, Pre } from '@blueprintjs/core';
import classNames from 'classnames';
import classes from 'src/styles/Autograder.module.scss';

import type { AutogradingError, AutogradingResult } from '../../assessment/AssessmentTypes';

const buildErrorString = (errors: AutogradingError[]) => {
  return errors
    .map(error => {
      switch (error.errorType) {
        case 'timeout':
          return '[TIMEOUT] Submission exceeded time limit for this test case.';
        case 'syntax':
          return `[SYNTAX] Line ${error.line}: ${error.errorExplanation}`;
        case 'runtime':
          return `[RUNTIME] Line ${error.line}: ${error.errorExplanation}`;
        case 'systemError':
          return `[SYSTEM] ${error.errorMessage}`;
        default:
          return `[UNKNOWN] Autograder error: type ${error.errorType}`;
      }
    })
    .join('\n\n');
};

type Props = {
  index: number;
  result: AutogradingResult;
};

function SideContentResultCard({ index, result }: Props) {
  return (
    <div
      className={classNames(
        classes['ResultCard'],
        classes[result.resultType === 'pass' ? 'correct' : 'wrong'],
      )}
      data-testid="ResultCard"
    >
      <Card elevation={Elevation.ONE}>
        <div className={classes['result-data']}>
          <div className={classes['result-idx']} data-testid="result-idx">
            {index + 1}
          </div>
          <div className={classes['result-status']} data-testid="result-status">
            {result.resultType.toUpperCase()}
          </div>
        </div>
        <Pre className={classes['result-expected']} data-testid="result-expected">
          {result.expected!}
        </Pre>
        <Pre className={classes['result-actual']} data-testid="result-actual">
          {result.resultType === 'error' ? buildErrorString(result.errors!) : result.actual!}
        </Pre>
      </Card>
    </div>
  );
}

export default SideContentResultCard;
