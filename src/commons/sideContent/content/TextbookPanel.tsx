import 'katex/dist/katex.min.css';

import { Button, Classes } from '@blueprintjs/core';
import { useQueries } from '@tanstack/react-query';
import classNames from 'classnames';
import { useEffect, useRef, useState } from 'react';
import SicpErrorBoundary from 'src/features/sicp/errors/SicpErrorBoundary';
import { type JsonType, parseArr } from 'src/features/sicp/parser/ParseJson';
import {
  fetchSicpSearchData,
  fetchSicpySearchData,
} from 'src/features/textbook/navigationBar/autocomplete/query';
import SicpTextbookNavigationBar from 'src/features/textbook/navigationBar/SicpTextbookNavigationBar';
import { resolveEmbeddedTextbookLink } from 'src/features/textbook/resolveEmbeddedTextbookLink';
import SicpToc from 'src/features/textbook/toc/SicpToc';
import { queries } from 'src/queryKeys';

type Props = { book: 'SICPy' | 'SICP JS' };

function TextbookPanel({ book }: Props) {
  const python = book === 'SICPy';
  const [destination, setDestination] = useState({ section: '', hash: '' });
  const { section } = destination;
  const panel = useRef<HTMLDivElement>(null);
  const anchors = useRef<Record<string, HTMLElement | null>>({});

  const { sicp } = queries;
  const [toc, navigation, page] = useQueries({
    queries: [
      python ? sicp.tocPy : sicp.tocJs,
      python ? sicp.tocNavigationPy : sicp.tocNavigationJs,
      {
        ...(python ? sicp.sectionPy(section) : sicp.sectionJs(section)),
        enabled: !!section,
        select: (json: JsonType[]) =>
          parseArr(
            json,
            { current: anchors.current, readOnly: true },
            python ? 'python' : 'javascript',
          ),
      },
    ],
  });
  const content = section ? page : toc;

  const open = (href: string) => {
    const resolved = resolveEmbeddedTextbookLink(
      href,
      python ? '/sicpy' : '/sicpjs',
      section,
      window.location.origin,
    );
    if (!resolved) {
      return;
    }
    const [slug, anchor] = resolved.split('#');
    setDestination({ section: slug === 'index' ? '' : slug, hash: anchor ? '#' + anchor : '' });
  };

  useEffect(() => {
    const container = panel.current;
    if (!container) {
      return;
    }
    const anchor = anchors.current[destination.hash];
    container.scrollTop = anchor
      ? anchor.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop
      : 0;
  }, [destination, page.isSuccess]);

  const handleLink = (event: React.MouseEvent<HTMLDivElement>) => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.type === 'click') {
      open(link.getAttribute('href')!);
    }
  };

  return (
    <div
      className="relative flex h-full min-h-0 flex-col"
      onClickCapture={handleLink}
      onAuxClickCapture={handleLink}
      onContextMenuCapture={handleLink}
    >
      <div className="shrink-0 overflow-x-auto [&_.SicpNavigationBar]:min-w-[34rem]">
        <SicpTextbookNavigationBar
          section={section}
          onNavigate={open}
          getPrev={slug => navigation.data?.[slug]?.prev}
          getNext={slug => navigation.data?.[slug]?.next}
          queryKey={python ? 'sicpPySearchData' : 'sicpSearchData'}
          fetchSearchData={python ? fetchSicpySearchData : fetchSicpSearchData}
          toc={toc.data ?? []}
          tocError={toc.isError}
        />
      </div>
      <div
        className={classNames(
          'Sicp min-h-0 flex-1',
          Classes.RUNNING_TEXT,
          Classes.TEXT_LARGE,
          Classes.DARK,
        )}
        ref={panel}
      >
        <SicpErrorBoundary key={section}>
          {navigation.isError && (
            <Button onClick={() => void navigation.refetch()}>Retry chapter navigation</Button>
          )}
          {content.isError ? (
            <Button onClick={() => void content.refetch()}>Retry loading {book}</Button>
          ) : section ? (
            <div className="sicp-content">{page.data ?? 'Loading section…'}</div>
          ) : toc.data ? (
            <SicpToc
              toc={toc.data}
              handleClick={node => {
                if (typeof node.nodeData === 'string') {
                  open(node.nodeData);
                }
              }}
            />
          ) : (
            'Loading contents…'
          )}
        </SicpErrorBoundary>
      </div>
    </div>
  );
}

export default TextbookPanel;
