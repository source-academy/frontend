import { useContext } from 'react';
import { Link } from 'react-router';

import { TextbookNavigationContext } from './TextbookNavigationContext';

type Props = {
  href: string;
  children: React.ReactNode;
  router?: boolean;
  anchorRef?: React.RefCallback<HTMLAnchorElement>;
  className?: string;
  style?: React.CSSProperties;
};

function TextbookLink({ href, children, router, anchorRef, className, style }: Props) {
  const navigation = useContext(TextbookNavigationContext);
  const shared = { ref: anchorRef, className, style };
  if (!navigation) {
    return router ? (
      <Link {...shared} to={href}>
        {children}
      </Link>
    ) : (
      <a {...shared} href={href}>
        {children}
      </a>
    );
  }
  const enabled = navigation.canNavigate(href);
  return (
    <a
      {...shared}
      role="link"
      tabIndex={enabled ? 0 : undefined}
      aria-disabled={enabled ? undefined : true}
      title={enabled ? undefined : 'Only links within this textbook are available here.'}
      onClick={event => {
        event.preventDefault();
        if (enabled) {
          navigation.navigate(href);
        }
      }}
      onKeyDown={event => {
        if (enabled && event.key === 'Enter') {
          event.preventDefault();
          navigation.navigate(href);
        }
      }}
    >
      {children}
    </a>
  );
}

export default TextbookLink;
