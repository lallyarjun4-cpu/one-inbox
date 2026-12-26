// Everything the screens can ask for. There are two of these: the real one below, which talks to /api,
// and the demo one (lib/demo/api.ts), which keeps everything in the browser. The screens can't tell.

import type {
  Account, ActionRequest, ActionResult, ApiError, ErrorCode, Me, MessageDetail, MessageQuery, MessageSummary, Offer,
  OfferQuery, OfferStatus, Page, Settings, SyncResult,
} from '../types.ts';

export interface Api {
  readonly demo: boolean;
  me(): Promise<Me>;
  messages(query: MessageQuery): Promise<Page<MessageSummary>>;
  message(id: string): Promise<MessageDetail>;
  act(request: ActionRequest): Promise<ActionResult>;
  reply(id: string, text: string, all: boolean): Promise<void>;
  offers(query: Omit<OfferQuery, 'today'>): Promise<Offer[]>;
  markOffer(id: string, status: OfferStatus): Promise<Offer>;
  /** Posts a code in the Discord channel. */
  shareOffer(id: string): Promise<Offer>;
  sync(): Promise<SyncResult>;
  /** Connects one more mailbox, or signs in again to the one given. The real one leaves for Microsoft. */
  connect(accountId?: string): Promise<void>;
  /** A brand new address on the site's own domain. */
  getAddress(): Promise<Account>;
  updateAccount(id: string, change: { nickname?: string | null; color?: number }): Promise<Account>;
  disconnect(id: string): Promise<void>;
  rescan(id: string): Promise<void>;
  updateSettings(change: Partial<Settings>): Promise<Settings>;
  signOut(everywhere: boolean): Promise<void>;
  /** Deletes the person and everything about them here. Outlook is not touched. */
  deleteMe(): Promise<void>;
}

/** A call that did not work. The message can be shown as it is. */
export class ApiFailure extends Error {
  readonly code: ErrorCode | 'offline';
  constructor(code: ErrorCode | 'offline', message: string) {
    super(message);
    this.code = code;
  }
}

/** Today where the person is, as YYYY-MM-DD. */
export function today(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function webApi(): Api {
  const id = encodeURIComponent;
  return {
    demo: false,
    me: () => call('GET', `/api/me${query({ today: today() })}`),
    messages: (q) => call('GET', `/api/messages${query({ ...q, unread: q.unread ? 1 : undefined })}`),
    message: (message) => call('GET', `/api/messages/${id(message)}`),
    act: (request) => call('POST', '/api/messages/actions', request),
    reply: async (message, text, all) => void (await call('POST', `/api/messages/${id(message)}/reply`, { text, all })),
    offers: async (q) => (await call<{ items: Offer[] }>('GET', `/api/offers${query({ ...q, today: today() })}`)).items,
    markOffer: (offer, status) => call('PATCH', `/api/offers/${id(offer)}`, { status }),
    shareOffer: (offer) => call('POST', `/api/offers/${id(offer)}/share`, {}),
    sync: () => call('POST', '/api/sync', {}),
    connect: async (accountId) => {
      location.assign(`/api/auth/microsoft${query({ account: accountId })}`);
      // The page is on its way out. Never finishing keeps the button busy until it is gone.
      await new Promise(() => undefined);
    },
    getAddress: () => call('POST', '/api/accounts', {}),
    updateAccount: (account, change) => call('PATCH', `/api/accounts/${id(account)}`, change),
    disconnect: async (account) => void (await call('DELETE', `/api/accounts/${id(account)}`)),
    rescan: async (account) => void (await call('POST', `/api/accounts/${id(account)}/rescan`, {})),
    updateSettings: (change) => call('PATCH', '/api/settings', change),
    signOut: async (everywhere) => void (await call('POST', '/api/auth/signout', { everywhere })),
    deleteMe: async () => void (await call('DELETE', '/api/me')),
  };
}

function query(values: Record<string, string | number | null | undefined>): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') params.set(name, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiFailure('offline', 'No connection. Check your internet and try again.');
  }
  const answer: unknown = await response.json().catch(() => null);
  if (response.ok && answer !== null) return answer as T;
  const error = (answer as ApiError | null)?.error;
  throw new ApiFailure(error?.code ?? 'server', error?.message ?? 'Something went wrong. Try again in a minute.');
}
