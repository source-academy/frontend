export type IndexSearchResult = {
  text: string;
  order: string;
  id: string;
  hasSubindex: boolean;
};

export type TrieNode<T> = {
  children: Record<string, TrieNode<T>>;
  value: T[];
  key: string;
};

export type SearchData = {
  indexTrie: TrieNode<IndexSearchResult>;
  textTrie: TrieNode<string>;
  idToContentMap: Record<string, string>;
};
