import 'katex/dist/katex.min.css';

import { Classes, NonIdealState, Spinner } from '@blueprintjs/core';
import classNames from 'classnames';
import { useEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { readLocalStorage } from 'src/commons/hooks/useLocalStorageState';
import { useSession } from 'src/commons/hooks/useSession';
import Constants from 'src/commons/utils/Constants';
import { offersTextbook } from 'src/features/directory/courseLanguages';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import type { SicpSection } from 'src/features/sicp/chatCompletion/chatCompletion';
import { CodeSnippetProvider } from 'src/features/sicp/CodeSnippetProvider';
import SicpErrorBoundary from 'src/features/sicp/errors/SicpErrorBoundary';
import getSicpError, { SicpErrorType } from 'src/features/sicp/errors/SicpErrors';
import { ParseJsonError } from 'src/features/sicp/parser/ParseJson';
import { scrollRefIntoView } from 'src/features/sicp/utils/SicpUtils';
import {
  sectionCacheKey,
  TEXTBOOK_INDEX,
  useTextbookSectionQuery,
} from 'src/features/textbook/hooks/useTextbookSectionQuery';
import { orBundled, type Textbook } from 'src/features/textbook/textbooks';
import Chatbot from 'src/pages/sicp/subcomponents/chatbot/Chatbot';
import classes from 'src/styles/Sicp.module.scss';

const loadingComponent = <NonIdealState title="Loading Content" icon={<Spinner />} />;

const getText = () => {
  const divs = document.querySelectorAll(`p.${classes['sicp-text']}`);
  let visibleParagraphs = '';

  divs.forEach(div => {
    const rect = div.getBoundingClientRect();

    if (
      rect.top <= window.innerHeight &&
      rect.bottom >= 0 &&
      rect.left <= window.innerWidth &&
      rect.right >= 0
    ) {
      const text = div.textContent;
      visibleParagraphs += text + '\n';
    }
  });

  return visibleParagraphs;
};

const getSection = () => window.location.pathname.split('/')[2] as SicpSection;

type Props = {
  textbook: Textbook;
};

function TextbookReader({ textbook }: Props) {
  const { route } = textbook;
  const { section } = useParams<{ section: string }>();
  const parentRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const { isLoggedIn } = useSession();
  const isDirectoryLoaded = useAppSelector(s => s.languageDirectory.languages.length > 0);
  // The first language of the textbook that the course offers it with
  const languageId = useAppSelector(
    s =>
      orBundled(s.languageDirectory.languages).find(
        language =>
          language.textbook?.route === route &&
          offersTextbook(language.id, s.session.languageConfig),
      )?.id,
  );

  useEffect(() => {
    if (languageId) {
      dispatch(LanguageDirectoryActions.setSelectedLanguage(languageId));
    }
  }, [languageId, dispatch]);

  // Handle rerouting to the latest viewed section when clicking from the main
  // application navbar. Navigate replace logic is used to allow the user to
  // still use the browser back button to navigate the app.
  useEffect(() => {
    if (!section) {
      const cached = readLocalStorage<string>(sectionCacheKey(route), TEXTBOOK_INDEX);
      navigate(`${route}/${cached}`, { replace: true });
    }
  }, [route, section, navigate]);

  const { data, error, isPending, isFetching, refs } = useTextbookSectionQuery(textbook, section);
  // The index page fetches what it needs itself
  const isLoading = section !== TEXTBOOK_INDEX && (isPending || isFetching);

  useEffect(() => {
    if (isLoading) {
      return;
    }

    const hash = location.hash;
    const elem = (hash ? document.getElementById(hash.slice(1)) : null) ?? refs.current[hash];
    scrollRefIntoView(elem, parentRef);
  }, [isLoading, location.hash, refs]);

  // The bundled directory cannot tell what a course offers of another directory
  if (isDirectoryLoaded && !languageId) {
    return <Navigate to="/playground" replace />;
  }

  return (
    <div
      className={classNames(
        classes['Sicp'],
        Classes.RUNNING_TEXT,
        Classes.TEXT_LARGE,
        Classes.DARK,
      )}
      ref={parentRef}
    >
      <SicpErrorBoundary>
        {/* A new page starts with its code snippets closed */}
        <CodeSnippetProvider key={section}>
          {isLoading ? (
            <div className={classes['sicp-content']}>{loadingComponent}</div>
          ) : error ? (
            error.message === 'Not Found' ? (
              // A numbered section that a book does not have is one that it has not published yet
              getSicpError(
                /^\d/.test(section ?? '')
                  ? SicpErrorType.SECTION_IN_PREPARATION
                  : SicpErrorType.PAGE_NOT_FOUND_ERROR,
              )
            ) : error instanceof ParseJsonError ? (
              getSicpError(SicpErrorType.PARSING_ERROR)
            ) : (
              getSicpError(SicpErrorType.UNEXPECTED_ERROR)
            )
          ) : (
            <Outlet context={{ data, textbook }} />
          )}
        </CodeSnippetProvider>
      </SicpErrorBoundary>
      {textbook.chatbot && isLoggedIn && Constants.featureFlags.enableSicpChatbot && (
        <Chatbot getSection={getSection} getText={getText} />
      )}
    </div>
  );
}

export default TextbookReader;
