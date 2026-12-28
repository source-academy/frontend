import { Button, FormGroup, InputGroup } from '@blueprintjs/core';
import { useState } from 'react';
import { useBeforeUnload } from 'react-router';

import classes from '../../styles/PauseAcademyOverlay.module.scss';
import { useAppSelector } from '../hooks/useAppSelector';

type Props = {
  awaitingPause: boolean;
  isPreview?: boolean;
  onSubmit: (resumeCode: string) => void;
};

function PauseAcademyOverlay({ awaitingPause, onSubmit, isPreview = false }: Props) {
  const [resumeCode, setResumeCode] = useState('');
  const hasUnsavedChanges = useAppSelector(state => state.workspaces.assessment.hasUnsavedChanges);

  useBeforeUnload(event => {
    if (hasUnsavedChanges) {
      event.preventDefault();
      event.returnValue = true;
    }
  });

  return (
    <div className={classes['overlay']}>
      <p className={classes['title-label']}>Source Academy Paused</p>
      <p className={classes['reason-label']}>Developer tools detected</p>
      <p className={classes['info-label']}>Please inform any of the invigilators</p>
      {!isPreview && (
        <FormGroup inline label="Course Resume Code" labelFor="courseResumeCode">
          <InputGroup
            id="courseResumeCode"
            disabled={awaitingPause}
            value={resumeCode}
            onChange={e => setResumeCode(e.currentTarget.value)}
          />
        </FormGroup>
      )}
      <Button
        disabled={awaitingPause}
        text={isPreview ? 'Resume preview' : 'Submit'}
        onClick={() => onSubmit(resumeCode)}
      />
    </div>
  );
}

export default PauseAcademyOverlay;
