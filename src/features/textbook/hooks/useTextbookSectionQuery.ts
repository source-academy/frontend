import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { setLocalStorage } from 'src/commons/hooks/useLocalStorageState';
import { parseArr, ParseJsonError } from 'src/features/sicp/parser/ParseJson';
import { queries } from 'src/queryKeys';

import {
  SICP_SCHEME_ROUTE,
  SICPJS_ROUTE,
  SICPY_ROUTE,
  textbookHighlightLanguage,
} from '../textbooks';

export const SICP_INDEX = 'index';
export const SICP_CACHE_KEY = 'sicp-section';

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

// Prevent stale references by reusing a global default object
const defaultRefs: Record<'js' | 'py' | 'scm', Record<string, HTMLElement | null>> = {
  js: {},
  py: {},
  scm: {},
};

export function useSicpJsSectionQuery(section: string | undefined) {
  const refs = useRef<Record<string, HTMLElement | null>>(defaultRefs.js);
  const language = useAppSelector(s =>
    textbookHighlightLanguage(s.languageDirectory.languages, SICPJS_ROUTE),
  );
  const { data, error, isPending, isFetching } = useQuery({
    ...queries.sicp.sectionJs(section ?? ''),
    enabled: !!section && section !== SICP_INDEX,
    select: json => {
      try {
        return parseArr(json, refs, language);
      } catch (e) {
        throw new ParseJsonError('Failed to parse SICP JSON', { cause: e });
      }
    },
  });

  useTextbookSectionPersistence(section, data, error, {
    key: SICP_CACHE_KEY,
    defaultSection: SICP_INDEX,
  });

  return { data, error, isPending, isFetching, refs };
}

export const SICPY_INDEX = 'index';
export const SICPY_CACHE_KEY = 'sicPy-section';

export function useSicPySectionQuery(section: string | undefined) {
  const refs = useRef<Record<string, HTMLElement | null>>(defaultRefs.py);
  const language = useAppSelector(s =>
    textbookHighlightLanguage(s.languageDirectory.languages, SICPY_ROUTE),
  );
  const { data, error, isPending, isFetching } = useQuery({
    ...queries.sicp.sectionPy(section ?? ''),
    enabled: !!section && section !== SICPY_INDEX,
    select: json => {
      try {
        return parseArr(json, refs, language);
      } catch (e) {
        throw new ParseJsonError('Failed to parse SICPy JSON', { cause: e });
      }
    },
  });

  useTextbookSectionPersistence(section, data, error, {
    key: SICPY_CACHE_KEY,
    defaultSection: SICPY_INDEX,
  });

  return { data, error, isPending, isFetching, refs };
}

export const SICP_SCHEME_INDEX = 'index';
export const SICP_SCHEME_CACHE_KEY = 'sicp-scheme-section';

export function useSicpSchemeSectionQuery(section: string | undefined) {
  const refs = useRef<Record<string, HTMLElement | null>>(defaultRefs.scm);
  const language = useAppSelector(s =>
    textbookHighlightLanguage(s.languageDirectory.languages, SICP_SCHEME_ROUTE),
  );
  const { data, error, isPending, isFetching } = useQuery({
    ...queries.sicp.sectionScm(section ?? ''),
    enabled: !!section && section !== SICP_SCHEME_INDEX,
    select: json => {
      try {
        return parseArr(json, refs, language);
      } catch (e) {
        throw new ParseJsonError('Failed to parse SICP Scheme JSON', { cause: e });
      }
    },
  });

  useTextbookSectionPersistence(section, data, error, {
    key: SICP_SCHEME_CACHE_KEY,
    defaultSection: SICP_SCHEME_INDEX,
  });

  return { data, error, isPending, isFetching, refs };
}
