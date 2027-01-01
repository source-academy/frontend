import { H4 } from '@blueprintjs/core';
import type { FrontPage } from 'src/features/textbook/frontPage';
import classes from 'src/styles/Sicp.module.scss';

type Props = {
  authors: NonNullable<FrontPage['authors']>;
};

function TextbookAuthors({ authors }: Props) {
  return (
    <div className={classes['sicp-authors']}>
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

export default TextbookAuthors;
