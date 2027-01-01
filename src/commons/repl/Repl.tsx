import { Card, Pre } from '@blueprintjs/core';
import { Ace } from 'ace-builds';
import classNames from 'classnames';
import classes from 'src/styles/Repl.module.scss';

import type { InterpreterOutput, ResultOutput } from '../application/ApplicationTypes';
import { formatErrors } from '../errors/InterpreterError';
import { ReplInput } from './ReplInput';
import type { OutputProps } from './ReplTypes';

export type ReplProps = {
  output: readonly InterpreterOutput[];
  replValue: string;
  browseIndex: number | null;
  hidden?: boolean;
  inputHidden?: boolean;
  disableScrolling?: boolean;
  handleBrowseHistoryDown: () => void;
  handleBrowseHistoryUp: () => void;
  handleReplEval: () => void;
  handleReplValueChange: (newCode: string) => void;
  onFocus?: (editor: Ace.Editor) => void;
  onBlur?: () => void;
  replButtons: Array<React.ReactElement | null>;
};

function Repl(props: ReplProps) {
  const cards = props.output.map((slice, index) => <Output output={slice} key={index} />);
  return (
    <div className="Repl" style={{ display: props.hidden ? 'none' : undefined }}>
      <div className="repl-output-parent">
        {cards}
        <Card className={classNames(classes['repl-input-parent'], 'row')}>
          <ReplInput {...props} />
        </Card>
      </div>
    </div>
  );
}

function ResultOutputDisplay({ output: { value, consoleLogs } }: { output: ResultOutput }) {
  if (consoleLogs.length === 0) {
    return (
      <Card>
        <Pre className="result-output">{value}</Pre>
      </Card>
    );
  } else {
    return (
      <Card>
        <Pre className={classes['log-output']}>{consoleLogs.join('\n')}</Pre>
        <Pre className="result-output">{value}</Pre>
      </Card>
    );
  }
}

export function Output(props: OutputProps) {
  switch (props.output.type) {
    case 'code':
      return (
        <Card>
          <Pre className={classes['code-output']}>{props.output.value}</Pre>
        </Card>
      );
    case 'running':
      return (
        <Card>
          <Pre className={classes['log-output']}>{props.output.consoleLogs.join('\n')}</Pre>
        </Card>
      );
    case 'result':
      return <ResultOutputDisplay output={props.output} />;
    case 'errors':
      if (props.output.consoleLogs.length === 0) {
        return (
          <Card>
            <Pre className={classes['error-output']}>{formatErrors(props.output.errors)}</Pre>
          </Card>
        );
      } else {
        return (
          <Card>
            <Pre className={classes['log-output']}>{props.output.consoleLogs.join('\n')}</Pre>
            <br />
            <Pre className={classes['error-output']}>{formatErrors(props.output.errors)}</Pre>
          </Card>
        );
      }
    case 'notification':
      return (
        <Card className={classes['notification-output-container']}>
          <Pre className={classes['notification-output']}>{'💡 ' + props.output.consoleLog}</Pre>
        </Card>
      );
    default:
      return <Card>&apos;&apos;</Card>;
  }
}

export default Repl;
