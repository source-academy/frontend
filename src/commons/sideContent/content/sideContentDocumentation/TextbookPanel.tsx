import 'katex/dist/katex.min.css';

import { Button, Classes } from '@blueprintjs/core';
import { useQuery } from '@tanstack/react-query';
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
import TextbookLoading from 'src/features/textbook/TextbookLoading';
import { TextbookNavigationContext } from 'src/features/textbook/TextbookNavigationContext';
import SicpToc from 'src/features/textbook/toc/SicpToc';
import { queries } from 'src/queryKeys';

type Props = { book: 'SICPy' | 'SICP JS' };

function TextbookPanel({ book }: Props) {
  const python = book === 'SICPy';
  const [section, setSection] = useState('');
  const [hash, setHash] = useState('');
  const [navigationId, setNavigationId] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const anchors = useRef<Record<string, HTMLElement | null>>({});
  const tocPy = useQuery({ ...queries.sicp.tocPy, enabled: python });
  const tocJs = useQuery({ ...queries.sicp.tocJs, enabled: !python });
  const toc = python ? tocPy : tocJs;
  const navPy = useQuery({ ...queries.sicp.tocNavigationPy, enabled: python });
  const navJs = useQuery({ ...queries.sicp.tocNavigationJs, enabled: !python });
  const navigation = python ? navPy : navJs;
  const select = (json: JsonType[]) =>
    parseArr(json, { current: anchors.current, readOnly: true }, python ? 'python' : 'javascript');
  const pagePy = useQuery({
    ...queries.sicp.sectionPy(section),
    enabled: python && !!section,
    select,
  });
  const pageJs = useQuery({
    ...queries.sicp.sectionJs(section),
    enabled: !python && !!section,
    select,
  });
  const page = python ? pagePy : pageJs;
  const resolve = (href: string) =>
    resolveEmbeddedTextbookLink(
      href,
      python ? '/sicpy' : '/sicpjs',
      section,
      window.location.origin,
    );
  const open = (destination: string) => {
    const resolved = resolve(destination);
    if (!resolved) {
      return;
    }
    const [slug, anchor] = resolved.split('#');
    setSection(slug === 'index' ? '' : slug);
    setHash(anchor ? '#' + anchor : '');
    setNavigationId(id => id + 1);
  };

  useEffect(() => {
    const container = panel.current;
    if (!container) {
      return;
    }
    let anchorId = hash.slice(1);
    try {
      anchorId = decodeURIComponent(anchorId);
    } catch {
      anchorId = hash.slice(1);
    }
    const anchor =
      hash &&
      (Array.from(container.querySelectorAll<HTMLElement>('[id]')).find(
        element => element.id === anchorId,
      ) ||
        anchors.current[hash] ||
        anchors.current[hash.slice(1)]);
    container.scrollTop = anchor
      ? anchor.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop
      : 0;
  }, [hash, section, page.isSuccess, navigationId]);

  return (
    <TextbookNavigationContext.Provider
      value={{ canNavigate: href => resolve(href) !== undefined, navigate: open }}
    >
      <div className="relative flex h-full min-h-0 flex-col">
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
            onRetryToc={() => void toc.refetch()}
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
            {(section ? page : toc).isError ? (
              <Button onClick={() => void (section ? page : toc).refetch()}>
                Retry loading {book}
              </Button>
            ) : section ? (
              <div className="sicp-content" style={{ padding: '1rem' }}>
                {page.data ?? <TextbookLoading />}
              </div>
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
              <div className="sicp-content">
                <TextbookLoading />
              </div>
            )}
          </SicpErrorBoundary>
        </div>
      </div>
    </TextbookNavigationContext.Provider>
  );
}

export default TextbookPanel;
