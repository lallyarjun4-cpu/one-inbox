// Made-up mail, and a few steps every test of the mail side takes.

import { expect } from 'vitest';
import type { MessageSummary, Page, SyncResult } from '../../lib/types.ts';
import type { FakeEmail } from '../fake-microsoft/types.ts';
import type { Browser } from './world.ts';

export const ALEX = 'alex@outlook.example';
export const WORK = 'alex.morgan@harbourworks.example';
export const SAM = 'sam@outlook.example';

export const JO = { name: 'Jo Fairweather', address: 'jo@fairweather.example' };
export const SHOP = { name: 'Northway Outdoor', address: 'offers@northway-outdoor.example' };

const HOUR = 3_600_000;
export const NOON = Date.UTC(2026, 10, 20, 12);

/** `count` letters from Jo, the newest first, an hour apart. Every other one has been read. */
export function letters(count: number, newest = NOON): FakeEmail[] {
  return Array.from({ length: count }, (_, index) => ({
    from: JO,
    subject: `Letter ${index + 1}`,
    html: `<p>Hello Alex,</p><p>This is letter number ${index + 1}. The garden is doing well. See you soon, Jo</p>`,
    receivedAt: new Date(newest - index * HOUR),
    isRead: index % 2 === 0,
  }));
}

/** An advert nobody could take for anything else. */
export function advert(code: string, { ends = '', receivedAt = NOON, from = SHOP, percent = 20 } = {}): FakeEmail {
  return {
    from,
    subject: `${percent}% off everything this week`,
    html: `<html><body><h1>${percent}% off everything</h1>
      <p>Use code <b>${code}</b> at the checkout for ${percent}% off everything in our shop.${ends && ` Ends ${ends}.`}</p>
      <p><a href="https://www.${from.address.split('@')[1]}/sale">Shop now</a></p>
      <p>You get this email because you signed up for our newsletter. <a href="https://www.${from.address.split('@')[1]}/unsubscribe">Unsubscribe</a></p>
      </body></html>`,
    receivedAt: new Date(receivedAt),
  };
}

export async function sync(person: Browser): Promise<SyncResult> {
  const { status, body } = await person.post<SyncResult>('/api/sync');
  expect(status).toBe(200);
  return body;
}

/** Checks until there is nothing more to load. Answers with how the last check went. */
export async function syncAll(person: Browser): Promise<SyncResult['accounts']> {
  for (let tries = 0; tries < 50; tries++) {
    const { accounts, more } = await sync(person);
    if (!more) return accounts;
  }
  throw new Error('Loading never came to an end.');
}

export async function list(person: Browser, query = ''): Promise<MessageSummary[]> {
  const { status, body } = await person.get<Page<MessageSummary>>(`/api/messages?limit=100&${query}`);
  expect(status).toBe(200);
  return body.items;
}

export const subjects = async (person: Browser, query = '') => (await list(person, query)).map((message) => message.subject);

/** All pages, one after the other. */
export async function listAll(person: Browser, query = ''): Promise<MessageSummary[]> {
  const all: MessageSummary[] = [];
  let cursor: string | null = '';
  while (cursor !== null) {
    const { body }: { body: Page<MessageSummary> } = await person.get(`/api/messages?limit=100&${query}&cursor=${cursor}`);
    all.push(...body.items);
    cursor = body.nextCursor;
  }
  return all;
}

export async function find(person: Browser, subject: string, query = 'box=all'): Promise<MessageSummary> {
  const found = (await listAll(person, query)).find((message) => message.subject === subject);
  if (!found) throw new Error(`There is no email called "${subject}".`);
  return found;
}

const realFetch = globalThis.fetch;

/** Changes what Outlook answers, for things the pretend one never does by itself. One at a time. */
export function interfere(change: (url: string, init: RequestInit | undefined, answer: () => Promise<Response>) => Promise<Response>): void {
  globalThis.fetch = (input, init) => change(String(input instanceof Request ? input.url : input), init, () => realFetch(input, init));
}

export function leaveAlone(): void {
  globalThis.fetch = realFetch;
}
