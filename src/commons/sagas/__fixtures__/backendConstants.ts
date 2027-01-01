/** `Constants` for a test of `fakeBackend`: the backend is in use, at an address that is faked. */
export const withBackend = (original: any) => ({
  ...original,
  default: { ...original.default, useBackend: true, backendUrl: 'http://backend' },
});
