import { Button, FormGroup, InputGroup } from '@blueprintjs/core';
import { useState } from 'react';

import classes from '../../styles/PauseAcademyOverlay.module.scss';

type Props = {
  onRetry?: () => void;
  sending: boolean;
  isPreview?: boolean;
  onSubmit: (resumeCode: string) => void;
};

function PauseAcademyOverlay({ onRetry, sending, onSubmit, isPreview = false }: Props) {
  const [resumeCode, setResumeCode] = useState('');

  return (
    <div className={classes['overlay']}>
      <p className={classes['title-label']}>Source Academy Paused</p>
      <p className={classes['reason-label']}>
        {onRetry && !sending
          ? 'The server has not confirmed the pause. Check your connection.'
          : 'Developer tools detected'}
      </p>
      <p className={classes['info-label']}>Please inform any of the invigilators</p>
      {!isPreview && !onRetry && (
        <FormGroup inline label="Course Resume Code" labelFor="courseResumeCode">
          <InputGroup
            id="courseResumeCode"
            defaultValue=""
            onChange={e => setResumeCode((e.target as HTMLInputElement).value)}
          />
        </FormGroup>
      )}
      {onRetry ? (
        <Button text="Retry pause" loading={sending} onClick={onRetry} />
      ) : (
        <Button
          text={isPreview ? 'Resume preview' : 'Submit'}
          onClick={() => onSubmit(resumeCode)}
        />
      )}
    </div>
  );
}

export default PauseAcademyOverlay;
