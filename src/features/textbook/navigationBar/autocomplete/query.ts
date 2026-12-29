import type { SearchData, TrieNode } from './types';

const emptyTrieNode: TrieNode = { children: {}, value: [] as any, key: '' };

export const emptySearchData: SearchData = {
  indexTrie: emptyTrieNode,
  textTrie: emptyTrieNode,
  idToContentMap: {},
};

export async function fetchSearchData(contentUrl: string) {
  if (process.env.NODE_ENV === 'test') {
    return emptySearchData;
  }

  const url = contentUrl + 'searchData.json';
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Unable to get search data. Error code = ${resp.status} url is ${url}`);
  }
  const searchData: SearchData = await resp.json();
  return searchData;
}
