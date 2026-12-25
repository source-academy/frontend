import { Icon } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import TextbookLink from 'src/features/textbook/TextbookLink';

type Props = {
  children: React.ReactNode;
  id: string | undefined;
  onAnchor: React.RefCallback<HTMLAnchorElement>;
  top: number;
};

function AnchorLink({ id, onAnchor, children, top }: Props) {
  return (
    <div className="sicp-anchor-link-container">
      {id && (
        <TextbookLink
          router
          className="sicp-anchor-link"
          style={{ top }}
          anchorRef={onAnchor}
          href={id}
        >
          <Icon icon={IconNames.LINK} />
        </TextbookLink>
      )}
      {children}
    </div>
  );
}

export default AnchorLink;
