import { Divider, HTMLTable, Text } from '@blueprintjs/core';
import Markdown from 'src/commons/ui/Markdown';
import { getPrettyDate } from 'src/commons/utils/DateHelper';
import classes from 'src/styles/GradingResult.module.scss';

type Props = {
  graderName: string;
  gradedAt: string;
  xp: number;
  maxXp: number;
  comments?: string;
};

function AssessmentWorkspaceGradingResult(props: Props) {
  return (
    <div className="GradingResult">
      <div className={classes['grading-result-table']}>
        <HTMLTable>
          <tbody>
            <tr>
              <th>XP:</th>
              <td>
                <Text>
                  {props.xp} / {props.maxXp}
                </Text>
              </td>
            </tr>

            <tr>
              <th>Comments:</th>
              <td>{!props.comments && <Text>None</Text>}</td>
            </tr>
          </tbody>
        </HTMLTable>

        {props.comments && (
          <HTMLTable>
            <tbody>
              <tr>
                <td>
                  <Divider />
                  <Markdown
                    content={props.comments}
                    simplifiedAutoLink
                    strikethrough
                    tasklists
                    openLinksInNewWindow
                  />
                  <Divider />
                </td>
              </tr>
            </tbody>
          </HTMLTable>
        )}

        <br />

        <div className="grading-result-info">
          <Text>
            Graded by <b>{props.graderName}</b> on {getPrettyDate(props.gradedAt)}
          </Text>
        </div>
      </div>
    </div>
  );
}

export default AssessmentWorkspaceGradingResult;
