import { Button, ButtonGroup, Tooltip } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import classNames from 'classnames';
import { lazy, Suspense, useState } from 'react';
import { useResponsive } from 'src/commons/hooks/useResponsive';
import TextbookLoading from 'src/features/textbook/TextbookLoading';
import { SICPJS_ROUTE, SICPY_ROUTE } from 'src/features/textbook/textbooks';

import { useLanguageDocumentation } from '../../../../features/directory/useLanguageDocumentation';
import { useSideContent } from '../../SideContentHelper';
import { type SideContentLocation, SideContentType } from '../../SideContentTypes';

const TextbookPanel = lazy(() => import('./TextbookPanel'));

type DocumentationPage = 'language' | 'modules' | 'textbook';

const buttonClass = 'px-4 py-1.5 text-[15px]';

type Props = {
  workspaceLocation: SideContentLocation;
};

function SideContentDocumentation({ workspaceLocation }: Props) {
  const documentation = useLanguageDocumentation();
  const { selectedTab } = useSideContent(workspaceLocation);
  const { isMobileBreakpoint } = useResponsive();

  const route = documentation?.textbookRoute;
  const book = route === SICPY_ROUTE ? 'SICPy' : route === SICPJS_ROUTE ? 'SICP JS' : undefined;
  const [selectedPage, setActivePage] = useState<DocumentationPage>('language');
  const activePage =
    (selectedPage === 'modules' && !documentation?.modulesDocsUrl) ||
    (selectedPage === 'textbook' && !book)
      ? 'language'
      : selectedPage;
  const [shownPages, setShownPages] = useState<DocumentationPage[]>([]);
  const [resetCounts, setResetCounts] = useState({ language: 0, modules: 0, textbook: 0 });
  const documentationKey = JSON.stringify(documentation);
  const [previousDocumentationKey, setPreviousDocumentationKey] = useState(documentationKey);

  // A newly selected language always opens its reference, even after viewing Modules.
  if (previousDocumentationKey !== documentationKey) {
    setPreviousDocumentationKey(documentationKey);
    setActivePage('language');
    setShownPages([]);
    setResetCounts({ language: 0, modules: 0, textbook: 0 });
  }

  // Frames load only once first shown, then stay mounted so each keeps its current page
  const isTabSelected = selectedTab === SideContentType.documentation;
  if (isTabSelected && !shownPages.includes(activePage)) {
    setShownPages([...shownPages, activePage]);
  }

  // Remounting returns the frame to its start page without adding a browser history entry
  const resetActivePage = () => {
    setResetCounts(counts => ({ ...counts, [activePage]: counts[activePage] + 1 }));
  };

  if (!documentation) {
    return null;
  }
  const { languageName, languageDocsUrl, modulesDocsUrl } = documentation;

  const frameClassName = (page: DocumentationPage) =>
    classNames('w-full flex-1 border-none bg-white', { hidden: page !== activePage });

  return (
    <div className={classNames('flex w-full flex-col', isMobileBreakpoint ? 'h-full' : 'h-[75vh]')}>
      <div className="mb-2 flex flex-wrap justify-between gap-1">
        <ButtonGroup style={{ flexWrap: 'wrap' }}>
          <Button
            className={buttonClass}
            active={activePage === 'language'}
            onClick={() => setActivePage('language')}
            text={languageName}
          />
          {modulesDocsUrl && (
            <Button
              className={buttonClass}
              active={activePage === 'modules'}
              onClick={() => setActivePage('modules')}
              text="Modules"
            />
          )}
          {book && (
            <Button
              className={buttonClass}
              active={activePage === 'textbook'}
              onClick={() => setActivePage('textbook')}
              text={book}
            />
          )}
        </ButtonGroup>
        <Tooltip content="Reset documentation">
          <Button
            icon={IconNames.HOME}
            aria-label="Reset documentation"
            onClick={resetActivePage}
          />
        </Tooltip>
      </div>
      {book && shownPages.includes('textbook') && (
        <div className={frameClassName('textbook') + ' min-h-0'}>
          <Suspense fallback={<TextbookLoading />}>
            <TextbookPanel key={resetCounts.textbook} book={book} />
          </Suspense>
        </div>
      )}
      {shownPages.includes('language') && (
        <iframe
          key={`${languageDocsUrl}-${resetCounts.language}`}
          title={languageName}
          src={languageDocsUrl}
          className={frameClassName('language')}
        />
      )}
      {modulesDocsUrl && shownPages.includes('modules') && (
        <iframe
          key={`${modulesDocsUrl}-${resetCounts.modules}`}
          title="Modules"
          src={modulesDocsUrl}
          className={frameClassName('modules')}
        />
      )}
    </div>
  );
}

export default SideContentDocumentation;
