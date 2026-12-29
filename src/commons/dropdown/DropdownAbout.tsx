import { Dialog, DialogBody } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';

import { Links } from '../utils/Constants';

type Props = {
  isOpen: boolean;
  onClose: () => void;
};

function DropdownAbout(props: Props) {
  return (
    <Dialog
      style={{ textAlign: 'justify' }}
      icon={IconNames.HELP}
      isCloseButtonShown
      isOpen={props.isOpen}
      onClose={props.onClose}
      title="About"
    >
      <DialogBody>
        <p>
          The <i>Source Academy</i> is an online experiential environment for computational
          thinking, originally developed for courses that use the book{' '}
          <a href={Links.textbook}>
            Structure and Interpretation of Computer Programs, JavaScript Edition
          </a>{' '}
          (SICP JS), supporting a wide range of programming languages and pedagogical approaches.
          Students write and run their programs in their web browser, in a language chosen for their
          course, such as <a href={Links.javascriptDocs}>Source</a>, a family of JavaScript
          sublanguages designed for SICP JS, or Python.
        </p>
        <p>
          The Source Academy is available under the Apache License 2.0 at the GitHub organisation{' '}
          <a href={Links.githubOrg}>source-academy</a>. More information and resources are available
          at the <a href={Links.about}>about pages</a> of the Source Academy.
        </p>
      </DialogBody>
    </Dialog>
  );
}

export default DropdownAbout;
