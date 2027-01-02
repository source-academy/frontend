import { H1, H2 } from '@blueprintjs/core';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { sicpQueries } from 'src/features/sicp/queries';
import { type Textbook, textbookContentUrl } from 'src/features/textbook/textbooks';
import SicpToc from 'src/features/textbook/toc/SicpToc';
import classes from 'src/styles/Sicp.module.scss';

import TextbookAuthors from './TextbookAuthors';
import TextbookLicenses from './TextbookLicenses';

// Covers come in very different sizes
const coverImageStyle: React.CSSProperties = {
  maxHeight: '460px',
  maxWidth: '100%',
  objectFit: 'contain',
  alignSelf: 'flex-start',
};

type Props = {
  textbook: Textbook;
};

function TextbookIndexPage({ textbook }: Props) {
  const contentUrl = textbookContentUrl(textbook);
  const { data: toc, isError: tocError } = useQuery(sicpQueries.toc(contentUrl));
  const { data: front, error: frontError } = useQuery(sicpQueries.frontPage(contentUrl));
  const navigate = useNavigate();

  return (
    <div className={classes['sicp-index-page']}>
      <div className={classes['sicp-cover']}>
        {textbook.titleImageUrl && (
          <img src={textbook.titleImageUrl} alt={textbook.name} style={coverImageStyle} />
        )}
        <div className={classes['sicp-cover-text']}>
          <div>
            <H1>{front?.title ?? textbook.name}</H1>
            {front?.subtitle && <H2>{front.subtitle}</H2>}
          </div>
          {front?.authors && <TextbookAuthors authors={front.authors} />}
        </div>
      </div>
      {/* A book may publish no title page of its own, which is no error */}
      {frontError && frontError.message !== 'Not Found' && (
        <p>Could not load the authors and licenses. Please try refreshing the page.</p>
      )}
      <br />
      <H2>Content</H2>
      {tocError ? (
        <p>Could not load the table of contents. Please try refreshing the page.</p>
      ) : (
        <SicpToc
          toc={toc ?? []}
          handleClick={node => navigate(`${textbook.route}/${node.nodeData}`)}
        />
      )}
      {front?.licenses && (
        <>
          <br />
          <H2>Licenses</H2>
          <TextbookLicenses licenses={front.licenses} />
        </>
      )}
    </div>
  );
}

export default TextbookIndexPage;
