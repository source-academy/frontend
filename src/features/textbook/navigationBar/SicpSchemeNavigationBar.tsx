import { useQuery } from '@tanstack/react-query';
import { getNext, getPrev } from 'src/features/sicp/TableOfContentsHelper';
import { queries } from 'src/queryKeys';

import { fetchSicpSchemeSearchData } from './autocomplete/query';
import SicpTextbookNavigationBar from './SicpTextbookNavigationBar';

function SicpSchemeNavigationBar() {
  const { data: toc, isError: tocError } = useQuery(queries.sicp.tocScm);
  const { data: tocNavigation } = useQuery(queries.sicp.tocNavigationScm);

  return (
    <SicpTextbookNavigationBar
      routePrefix="/sicp"
      getPrev={section => getPrev(tocNavigation ?? {}, section)}
      getNext={section => getNext(tocNavigation ?? {}, section)}
      queryKey="sicpSchemeSearchData"
      fetchSearchData={fetchSicpSchemeSearchData}
      toc={toc ?? []}
      tocError={tocError}
    />
  );
}

export default SicpSchemeNavigationBar;
