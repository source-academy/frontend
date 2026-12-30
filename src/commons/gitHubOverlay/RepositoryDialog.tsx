import {
  AnchorButton,
  Button,
  Classes,
  Dialog,
  DialogBody,
  DialogFooter,
  Intent,
  Radio,
  RadioGroup,
} from '@blueprintjs/core';
import classNames from 'classnames';
import { useState } from 'react';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';
import classes from 'src/styles/GitHubDialogs.module.scss';

import { showWarningMessage } from '../utils/notifications/NotificationsHelper';

export type RepositoryDialogProps = {
  userRepos: any[];
  onSubmit: (repoName: string) => void;
};

function RepositoryDialog(props: RepositoryDialogProps) {
  const [repoName, setRepoName] = useState('');

  return (
    <Dialog className={classes['dialog']} isOpen onClose={handleClose}>
      <div className={classNames(classes['dialogHeader'], Classes.DIALOG_HEADER)}>
        <h3>Select a Repository</h3>
      </div>
      <DialogBody>
        <RadioGroup className={classes['list']} onChange={handleSelect} selectedValue={repoName}>
          {props.userRepos.map((repo: any) => (
            <Radio label={repo.name} key={repo.id} value={repo.name} />
          ))}
        </RadioGroup>
      </DialogBody>
      <DialogFooter
        actions={
          <>
            <Button onClick={handleClose}>Close</Button>
            <AnchorButton onClick={handleSubmit} intent={Intent.PRIMARY}>
              Select
            </AnchorButton>
          </>
        }
      />
    </Dialog>
  );

  function handleSelect(e: any) {
    setRepoName(e.target.value);
  }

  function handleClose() {
    props.onSubmit('');
  }

  function handleSubmit() {
    if (repoName === '') {
      showWarningMessage('No repository selected!', BRIEF_NOTIFICATION_TIMEOUT_MS);
    } else {
      props.onSubmit(repoName);
    }
  }
}

export default RepositoryDialog;
