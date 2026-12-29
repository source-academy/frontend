import type { TreeNodeInfo } from '@blueprintjs/core';
import { createQueryKeys } from '@lukemorales/query-key-factory';
import { HTTP_STATUS } from 'src/commons/utils/httpStatus';
import type { JsonType } from 'src/features/sicp/parser/ParseJson';
import type { TocNavigation } from 'src/features/sicp/TableOfContentsHelper';
import type { FrontPage } from 'src/features/textbook/frontPage';

// A textbook publishes these next to each other, at the `url` that the language directory gives.
async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    // statusText is blank on HTTP/2 responses (no reason phrase), which is how
    // GitHub Pages serves this content, so status is checked directly instead.
    throw new Error(
      res.status === HTTP_STATUS.NOT_FOUND ? 'Not Found' : `Error code = ${res.status}`,
    );
  }
  return res.json();
}

// Table of contents, prev/next index and title page are generated content, so they are fetched
// instead of being snapshotted into this repo, where they would go stale (see #1316).
const fetchUnlessTesting = <T>(url: string, empty: T): Promise<T> =>
  process.env.NODE_ENV === 'test' ? Promise.resolve(empty) : fetchJson<T>(url);

export const sicp = createQueryKeys('sicp', {
  section: (baseUrl: string, section: string) => ({
    queryKey: [baseUrl, section],
    queryFn: ({ signal }) => fetchJson<JsonType[]>(baseUrl + section + '.json', signal),
  }),
  toc: (baseUrl: string) => ({
    queryKey: [baseUrl],
    queryFn: () => fetchUnlessTesting<TreeNodeInfo[]>(baseUrl + 'toc.json', []),
  }),
  tocNavigation: (baseUrl: string) => ({
    queryKey: [baseUrl],
    queryFn: () => fetchUnlessTesting<TocNavigation>(baseUrl + 'toc-navigation.json', {}),
  }),
  frontPage: (baseUrl: string) => ({
    queryKey: [baseUrl],
    queryFn: () => fetchUnlessTesting<FrontPage | null>(baseUrl + 'front.json', null),
  }),
});
