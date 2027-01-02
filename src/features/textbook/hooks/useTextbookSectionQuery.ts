import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { setLocalStorage } from 'src/commons/hooks/useLocalStorageState';
import { type JsonType, parseArr, ParseJsonError } from 'src/features/sicp/parser/ParseJson';
import { sicpQueries } from 'src/features/sicp/queries';

import { type Textbook, textbookContentUrl, textbookHighlightLanguage } from '../textbooks';

export const TEXTBOOK_INDEX = 'index';

// Keys that readers' browsers already hold
const legacyKeys: Record<string, string> = { '/sicpjs': 'sicp-section', '/sicpy': 'sicPy-section' };
export const sectionCacheKey = (route: string) => legacyKeys[route] ?? `textbook-section:${route}`;

function useTextbookSectionPersistence(
  section: string | undefined,
  data: unknown,
  error: unknown,
  opts: { key: string; defaultSection: string },
) {
  // Store the latest viewed section. Reset to default on error so a stale or
  // broken URL doesn't pin the redirect to a dead section.
  useEffect(() => {
    if (!section) {
      return;
    }
    if (section === opts.defaultSection) {
      setLocalStorage(opts.key, opts.defaultSection);
      return;
    }
    if (error) {
      setLocalStorage(opts.key, opts.defaultSection);
    } else if (data) {
      setLocalStorage(opts.key, section);
    }
  }, [data, error, section, opts.key, opts.defaultSection]);
}

// Prevent stale references by reusing one object per textbook
const defaultRefs: Record<string, Record<string, HTMLElement | null>> = {};

// A textbook names its images relative to the folder above its JSON
function withImageUrls(nodes: JsonType[], contentUrl: string): JsonType[] {
  const visit = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map(visit);
    }
    if (value === null || typeof value !== 'object') {
      return value;
    }
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [
        key,
        key === 'src' && typeof child === 'string'
          ? new URL(child, new URL('../', contentUrl)).href
          : visit(child),
      ]),
    );
  };
  return visit(nodes) as JsonType[];
}

export function useTextbookSectionQuery(textbook: Textbook, section: string | undefined) {
  const { route } = textbook;
  const contentUrl = textbookContentUrl(textbook);
  const refs = useRef<Record<string, HTMLElement | null>>((defaultRefs[route] ??= {}));
  const language = useAppSelector(s =>
    textbookHighlightLanguage(s.languageDirectory.languages, route),
  );
  const { data, error, isPending, isFetching } = useQuery({
    ...sicpQueries.section(contentUrl, section ?? ''),
    enabled: !!section && section !== TEXTBOOK_INDEX,
    select: json => {
      try {
        return parseArr(withImageUrls(json, contentUrl), refs, language);
      } catch (e) {
        throw new ParseJsonError(`Failed to parse ${textbook.name} JSON`, { cause: e });
      }
    },
  });

  useTextbookSectionPersistence(section, data, error, {
    key: sectionCacheKey(route),
    defaultSection: TEXTBOOK_INDEX,
  });

  return { data, error, isPending, isFetching, refs };
}
