import { Button, FormGroup, InputGroup } from '@blueprintjs/core';
import { useState } from 'react';

import classes from '../../styles/PauseAcademyOverlay.module.scss';

type Props = {
  reason?: string;
  isPreview?: boolean;
  onSubmit: (resumeCode: string) => void;
};

function PauseAcademyOverlay({ reason, onSubmit, isPreview = false }: Props) {
  const [resumeCode, setResumeCode] = useState('');

  return (
    <div className={classes['overlay']}>
      <p className={classes['title-label']}>Source Academy Paused</p>
      {reason && <p className={classes['reason-label']}>Reason: {reason}</p>}
      <p className={classes['info-label']}>Please inform any of the invigilators</p>
      {!isPreview && (
        <FormGroup inline label="Course Resume Code" labelFor="courseResumeCode">
          <InputGroup
            id="courseResumeCode"
            defaultValue=""
            onChange={e => setResumeCode((e.target as HTMLInputElement).value)}
          />
        </FormGroup>
      )}
      <Button text={isPreview ? 'Resume preview' : 'Submit'} onClick={() => onSubmit(resumeCode)} />
    </div>
  );
}

export default PauseAcademyOverlay;
