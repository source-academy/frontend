import { useQuery } from '@tanstack/react-query';
import { getNext, getPrev } from 'src/features/sicp/TableOfContentsHelper';
import { queries } from 'src/queryKeys';

import { type Textbook, textbookContentUrl } from '../textbooks';
import { fetchSearchData } from './autocomplete/query';
import SicpTextbookNavigationBar from './SicpTextbookNavigationBar';

type Props = {
  textbook: Textbook;
};

function TextbookNavigationBar({ textbook }: Props) {
  const contentUrl = textbookContentUrl(textbook);
  const { data: toc, isError: tocError } = useQuery(queries.sicp.toc(contentUrl));
  const { data: tocNavigation } = useQuery(queries.sicp.tocNavigation(contentUrl));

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
