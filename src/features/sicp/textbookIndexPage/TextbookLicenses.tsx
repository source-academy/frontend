import type { FrontPage } from 'src/features/textbook/frontPage';
import classes from 'src/styles/Sicp.module.scss';

type Props = {
  licenses: NonNullable<FrontPage['licenses']>;
};

function TextbookLicenses({ licenses }: Props) {
  return (
    <div className={classes['sicp-licenses']}>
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

export default TextbookLicenses;
