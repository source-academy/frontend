import 'katex/dist/katex.min.css';

import { Button } from '@blueprintjs/core';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router';
import { getNext, getPrev } from 'src/features/sicp/TableOfContentsHelper';
import { TEXTBOOK_INDEX } from 'src/features/textbook/hooks/useTextbookSectionQuery';
import { type Textbook, textbookContentUrl } from 'src/features/textbook/textbooks';
import { queries } from 'src/queryKeys';
import classes from 'src/styles/Sicp.module.scss';

import TextbookIndexPage from '../../pages/sicp/subcomponents/textbookIndexPage/TextbookIndexPage';

function TextbookPage() {
  const { section } = useParams<{ section: string }>();
  const navigate = useNavigate();
  const { data, textbook } = useOutletContext<{ data: React.ReactNode; textbook: Textbook }>();
  const { data: tocNavigation } = useQuery(
    queries.sicp.tocNavigation(textbookContentUrl(textbook)),
  );

  // `section` is always defined due to the route configuration
  const prev = getPrev(tocNavigation ?? {}, section ?? '');
  const next = getNext(tocNavigation ?? {}, section ?? '');
  const handleNavigation = (sect: string) => navigate(`${textbook.route}/${sect}`);

  if (section === TEXTBOOK_INDEX) {
    return <TextbookIndexPage textbook={textbook} />;
  }

  return (
    <div className={classes['sicp-content']}>
      <Link id="begin" to="#begin" />
      {data}
      <div className={classes['sicp-navigation-buttons']}>
        {prev && <Button onClick={() => handleNavigation(prev)}>Previous</Button>}
        {next && <Button onClick={() => handleNavigation(next)}>Next</Button>}
      </div>
      <Link id="end" to="#end" />
    </div>
  );
}

export const Component = TextbookPage;
