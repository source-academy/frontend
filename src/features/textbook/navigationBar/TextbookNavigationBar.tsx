import { useQuery } from '@tanstack/react-query';
import { sicpQueries } from 'src/features/sicp/queries';
import { getNext, getPrev } from 'src/features/sicp/TableOfContentsHelper';

import { type Textbook, textbookContentUrl } from '../textbooks';
import { fetchSearchData } from './autocomplete/query';
import SicpTextbookNavigationBar from './SicpTextbookNavigationBar';

type Props = {
  textbook: Textbook;
};

function TextbookNavigationBar({ textbook }: Props) {
  const contentUrl = textbookContentUrl(textbook);
  const { data: toc, isError: tocError } = useQuery(sicpQueries.toc(contentUrl));
  const { data: tocNavigation } = useQuery(sicpQueries.tocNavigation(contentUrl));

  return (
    <SicpTextbookNavigationBar
      routePrefix={textbook.route}
      getPrev={section => getPrev(tocNavigation ?? {}, section)}
      getNext={section => getNext(tocNavigation ?? {}, section)}
      queryKey={`textbookSearchData:${contentUrl}`}
      fetchSearchData={() => fetchSearchData(contentUrl)}
      toc={toc ?? []}
      tocError={tocError}
    />
  );
}

export default TextbookNavigationBar;
