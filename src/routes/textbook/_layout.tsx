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
import { ParseJsonError } from 'src/features/sicp/parser/ParseJson';
import { scrollRefIntoView } from 'src/features/sicp/utils/SicpUtils';
import {
  sectionCacheKey,
  TEXTBOOK_INDEX,
  useTextbookSectionQuery,
} from 'src/features/textbook/hooks/useTextbookSectionQuery';
import { orBundled, type Textbook, textbookAt } from 'src/features/textbook/textbooks';

import SicpErrorBoundary from '../../features/sicp/errors/SicpErrorBoundary';
import getSicpError, { SicpErrorType } from '../../features/sicp/errors/SicpErrors';
import Chatbot from '../../pages/sicp/subcomponents/chatbot/Chatbot';
import { Component as NotFound } from '../not-found';

const loadingComponent = <NonIdealState title="Loading Content" icon={<Spinner />} />;

const getText = () => {
  const divs = document.querySelectorAll('p.sicp-text');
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

function TextbookPages({ textbook }: { textbook: Textbook }) {
  const { route } = textbook;
  const { section } = useParams<{ section: string }>();
  const parentRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const { isLoggedIn } = useSession();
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

  if (!languageId) {
    return <Navigate to="/playground" replace />;
  }

  return (
    <div
      className={classNames('Sicp', Classes.RUNNING_TEXT, Classes.TEXT_LARGE, Classes.DARK)}
      ref={parentRef}
    >
      <SicpErrorBoundary>
        {/* A new page starts with its code snippets closed */}
        <CodeSnippetProvider key={section}>
          {isLoading ? (
            <div className="sicp-content">{loadingComponent}</div>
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

/** The pages of any textbook of the language directory, at the route that it names. */
function TextbookLayout() {
  const route = `/${useParams<{ textbook: string }>().textbook}`;
  const textbook = useAppSelector(s => textbookAt(orBundled(s.languageDirectory.languages), route));

  return textbook ? <TextbookPages key={route} textbook={textbook} /> : <NotFound />;
}

export const Component = TextbookLayout;
