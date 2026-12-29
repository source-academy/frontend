import { H1, H2, H4 } from '@blueprintjs/core';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import type { FrontPage } from 'src/features/textbook/frontPage';
import { type Textbook, textbookContentUrl } from 'src/features/textbook/textbooks';
import SicpToc from 'src/features/textbook/toc/SicpToc';
import { queries } from 'src/queryKeys';

function Authors({ authors }: { authors: NonNullable<FrontPage['authors']> }) {
  return (
    <div className="sicp-authors">
      {authors.map(author => (
        <div key={author.name}>
          <H4>{author.name}</H4>
          <p>
            {author.with}
            <i>— {author.role}</i>
          </p>
        </div>
      ))}
    </div>
  );
}

function Licenses({ licenses }: { licenses: NonNullable<FrontPage['licenses']> }) {
  return (
    <div className="sicp-licenses">
      {licenses.map(({ badge, text }, index) => (
        <div key={index}>
          {badge && (
            <a href={badge.href} rel="nofollow">
              <img src={badge.src} alt={badge.alt} />
            </a>
          )}
          <p>
            {text.map((part, i) =>
              typeof part === 'string' ? (
                part
              ) : (
                <a key={i} href={part.href} rel="nofollow">
                  {part.text}
                </a>
              ),
            )}
          </p>
          <br />
        </div>
      ))}
    </div>
  );
}

// Covers come in very different sizes
const coverImageStyle: React.CSSProperties = {
  maxHeight: '460px',
  maxWidth: '100%',
  objectFit: 'contain',
  alignSelf: 'flex-start',
};

function TextbookIndexPage({ textbook }: { textbook: Textbook }) {
  const contentUrl = textbookContentUrl(textbook);
  const { data: toc, isError: tocError } = useQuery(queries.sicp.toc(contentUrl));
  const { data: front } = useQuery(queries.sicp.frontPage(contentUrl));
  const navigate = useNavigate();

  return (
    <div className="sicp-index-page">
      <div className="sicp-cover">
        {textbook.titleImageUrl && (
          <img src={textbook.titleImageUrl} alt={textbook.name} style={coverImageStyle} />
        )}
        <div className="sicp-cover-text">
          <div>
            <H1>{front?.title ?? textbook.name}</H1>
            {front?.subtitle && <H2>{front.subtitle}</H2>}
          </div>
          {front?.authors && <Authors authors={front.authors} />}
        </div>
      </div>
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
          <Licenses licenses={front.licenses} />
        </>
      )}
    </div>
  );
}

export default TextbookIndexPage;
