/**
 * The application with its real store and sagas, and only `fetch` faked, so that a test sees what
 * goes to the backend and what comes of the answer, however the requests are organised. The test
 * file has to set `useBackend` and `backendUrl` in a mock of `Constants`.
 */
import { queryClient } from 'src/queryClient';
import { vi } from 'vitest';

import { startApplicationSagas } from '../../../bootstrap/sagas';
import { Role } from '../../application/ApplicationTypes';
import { store } from '../../application/store';
import { actions } from '../../utils/ActionsHelper';
import { notification } from '../../utils/notifications/createNotification';

const BACKEND = 'http://backend';

type Sent = { request: string; body?: any; token?: string };

/** With `after`, the reply waits for that. */
type Reply = { status?: number; json?: unknown; text?: string; after?: Promise<unknown> };

const requests: Sent[] = [];
const replies = new Map<string, Reply[]>();
let open = 0;

async function fakeFetch(url: string, init: RequestInit): Promise<Response> {
  // The backend's address alone is the health check
  if (url !== BACKEND && !url.startsWith(`${BACKEND}/v2/`)) {
    // Directories and the like, which are not the subject here
    return new Promise(() => {});
  }
  const path = url === BACKEND ? '/' : url.slice(`${BACKEND}/v2/`.length);
  const request = `${init.method} ${path}`;
  const token = new Headers(init.headers).get('Authorization')?.replace('Bearer ', '');
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : (init.body ?? undefined);
  requests.push({ request, ...(body !== undefined && { body }), ...(token && { token }) });

  const queue = replies.get(request) ?? [];
  const reply = (queue.length > 1 ? queue.shift() : queue[0]) ?? {};
  open++;
  // Later, as over a network, so that React renders what the request has changed before the answer
  await new Promise(resolve => setTimeout(resolve, 0));
  await reply.after;
  open--;
  const text = reply.text ?? JSON.stringify(reply.json ?? {});
  return new Response(text, { status: reply.status ?? 200 });
}

/** The answers to a request, in turn. The last one stays. */
export const answer = (request: string, ...answers: Reply[]) => replies.set(request, answers);

export const sent = () => requests.map(r => r.request);
export const sentRequests = () => [...requests];

const shown = (intent: string) =>
  vi
    .mocked(notification.show)
    .mock.calls.filter(([toast]) => toast.intent === intent)
    .map(([toast]) => toast.message);
export const warnings = () => shown('warning');
export const successes = () => shown('success');

/** Waits until there is nothing more to send, or to do with an answer. */
export async function settle() {
  let quiet = 0;
  let seen = -1;
  while (quiet < 5) {
    await new Promise(resolve => setTimeout(resolve, 0));
    quiet = open === 0 && requests.length === seen ? quiet + 1 : 0;
    seen = requests.length;
  }
}

export async function dispatch(action: { type: string }) {
  store.dispatch(action as any);
  await settle();
}

let started = false;

/** To be called before each test: signed in as staff of course 1, with nothing sent yet. */
export function resetBackend() {
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
  if (!started) {
    startApplicationSagas();
    started = true;
  }
  store.dispatch(actions.logOut());
  store.dispatch(actions.setTokens({ accessToken: 'access', refreshToken: 'refresh' }));
  store.dispatch(actions.setCourseRegistration({ courseId: 1, courseRegId: 5, role: Role.Staff }));
  queryClient.clear();
  requests.length = 0;
  replies.clear();
  vi.clearAllMocks();
}

export { store };
