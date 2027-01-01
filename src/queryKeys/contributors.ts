import { createQueryKeys } from '@lukemorales/query-key-factory';

import { fetchContributors, fetchRepos } from '../features/contributors/ContributorsGithubApi';
import type { Contributor, Repo } from '../features/contributors/ContributorsTypes';

export const contributors = createQueryKeys('contributors', {
  repos: {
    queryKey: null,
    queryFn: async (): Promise<Repo[]> => {
      return fetchRepos();
    },
  },
  contributors: (repos: Repo[]) => ({
    queryKey: [repos.map(r => r.key).sort()],
    queryFn: async (): Promise<Contributor[][]> => {
      return fetchContributors(repos);
    },
  }),
});
