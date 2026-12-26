// The whole site in the browser, over made-up mail: nothing is sent anywhere, and a reload starts afresh.
// It has to do what the real server does, so the rules here are the ones in docs/ARCHITECTURE.md. Which
// box an email goes in, and its codes, come from the real promo finder.

import { ApiFailure, today, type Api } from '../client/api.ts';
import { emailText, readPromos } from '../promo/index.ts';
import type { FoundOffer } from '../promo/types.ts';
import type { Account, Box, MessageDetail, MessageSummary, Offer, OfferStatus, Settings } from '../types.ts';
import { demoMailboxes, spareMailboxes } from './mail.ts';
import type { DemoEmail, DemoMailbox } from './types.ts';

interface Email {
  summary: MessageSummary;
  source: DemoEmail;
  store: string;
  storeKey: string;
  offers: FoundOffer[];
  why: string | null;
  place: 'inbox' | 'archive' | 'trash';
}

const DAY = 86_400_000;

export function demoApi({ now = () => new Date(), wait = pause }: { now?: () => Date; wait?: (ms: number) => Promise<void> } = {}): Api {
  let accounts: Account[] = [];
  let emails: Email[] = [];
  let spares: DemoMailbox[] = [];
  let arriving: Email[] = [];
  const settings: Settings = { showPictures: false };
  const marks = new Map<string, OfferStatus>();
  const shared = new Set<string>();
  const rules = new Map<string, Box>(); // by the sender's address

  function start(): void {
    const boxes = demoMailboxes(now());
    spares = spareMailboxes(now());
    accounts = boxes.map((box) => toAccount(box, 'ok'));
    emails = boxes.flatMap((box) => box.emails.map((email) => read(box, email)));
    arriving = [];
    settings.showPictures = false;
    for (const kept of [marks, shared, rules]) kept.clear();
  }

  function toAccount({ id, email, nickname, color, emails: all }: DemoMailbox, status: Account['status']): Account {
    return { id, kind: 'outlook', closesAt: null, email, nickname, color, status, problem: null, unread: 0, loaded: 0, total: all.length, syncedAt: now().toISOString() };
  }

  function read(box: DemoMailbox, email: DemoEmail): Email {
    const receivedAt = new Date(now().getTime() - email.minutesAgo * 60_000).toISOString();
    const { box: sorted, why, store, storeKey, offers } = readPromos({
      fromName: email.from.name, fromAddress: email.from.address, subject: email.subject, html: email.html, receivedAt,
    });
    return {
      source: email, store, storeKey, offers, why, place: 'inbox',
      summary: {
        id: email.id, accountId: box.id, from: email.from, subject: email.subject, preview: firstWords(email.html), receivedAt,
        isRead: email.isRead, hasAttachments: Boolean(email.attachments?.length), box: rules.get(email.from.address) ?? sorted,
        codes: offers.flatMap(({ code }) => code ?? []), deal: offers[0]?.headline ?? null,
      },
    };
  }

  const here = () => emails.filter(({ place }) => place === 'inbox');
  const newest = (a: Email, b: Email) => b.summary.receivedAt.localeCompare(a.summary.receivedAt) || b.summary.id.localeCompare(a.summary.id);

  function find(id: string): Email {
    const email = emails.find(({ summary }) => summary.id === id);
    if (!email) throw new ApiFailure('not-found', 'That email is not here any more.');
    return email;
  }

  function account(id: string): Account {
    const found = accounts.find((one) => one.id === id);
    if (!found) throw new ApiFailure('not-found', 'That mailbox is not connected here any more.');
    const mine = here().filter(({ summary }) => summary.accountId === id);
    return { ...found, loaded: mine.length, unread: mine.filter(({ summary }) => !summary.isRead && summary.box === 'inbox').length };
  }

  /** One line per store and code, however many emails and mailboxes it came in. */
  function codes(): Offer[] {
    const found = new Map<string, Offer>();
    for (const { summary, store, storeKey, offers, place } of [...emails].sort(newest)) {
      if (place === 'trash') continue;
      for (const { code, headline, expiresOn, url } of offers) {
        if (!code) continue;
        const id = `${storeKey} ${code.toUpperCase()}`;
        const known = found.get(id);
        if (!known) {
          found.set(id, {
            id, messageId: summary.id, accountIds: [summary.accountId], store, code, headline, expiresOn, url,
            subject: summary.subject, receivedAt: summary.receivedAt, status: marks.get(id) ?? 'active', shared: shared.has(id),
          });
        } else {
          if (!known.accountIds.includes(summary.accountId)) known.accountIds.push(summary.accountId);
          known.expiresOn ??= expiresOn && expiresOn >= known.receivedAt.slice(0, 10) ? expiresOn : null;
        }
      }
    }
    return [...found.values()];
  }

  function offer(id: string): Offer {
    const found = codes().find((one) => one.id === id);
    if (!found) throw new ApiFailure('not-found', 'That code is not here any more.');
    return found;
  }

  function usable({ status, expiresOn, receivedAt }: Offer): boolean {
    if (status !== 'active') return false;
    return expiresOn ? expiresOn >= today(now()) : now().getTime() - Date.parse(receivedAt) < 90 * DAY;
  }

  start();

  return {
    demo: true,

    async me() {
      await wait(60);
      const unread = (box: Box) => here().filter(({ summary }) => !summary.isRead && summary.box === box).length;
      return {
        user: { id: 'demo', name: 'Alex' },
        accounts: accounts.map(({ id }) => account(id)),
        settings: { ...settings },
        counts: { inboxUnread: unread('inbox'), promosUnread: unread('promos'), codes: codes().filter(usable).length },
        canAdd: { outlook: true, own: !accounts.some(({ kind }) => kind === 'own') },
        sharing: true,
      };
    },

    async messages({ box, accountId, unread, q, cursor, limit = 50 }) {
      await wait(80);
      const words = split(q);
      const all = here().sort(newest).filter(({ summary, store }) => {
        if (box !== 'all' && summary.box !== box) return false;
        if ((accountId && summary.accountId !== accountId) || (unread && summary.isRead)) return false;
        const { from, subject, preview, codes: inside } = summary;
        return has([from.name, from.address, subject, preview, store, ...inside], words);
      });
      const from = cursor ? all.findIndex(({ summary }) => summary.id === cursor) + 1 : 0;
      const page = all.slice(from, from + limit).map(({ summary }) => ({ ...summary }));
      return { items: page, nextCursor: from + limit < all.length ? page.at(-1)!.id : null };
    },

    async message(id): Promise<MessageDetail> {
      await wait(120);
      const { summary, source, why } = find(id);
      const owner = accounts.find((one) => one.id === summary.accountId)!;
      return {
        ...summary, html: source.html, why: summary.box === 'promos' ? (why ?? 'You moved it here.') : null, outlookUrl: null, canReply: true,
        to: source.to ?? [{ name: 'Alex Morgan', address: owner.email }], cc: source.cc ?? [],
        attachments: (source.attachments ?? []).map(({ name, contentType, size }, index) => ({
          id: String(index), name, contentType, size, isInline: false, contentId: null,
          url: `data:text/plain;charset=utf-8,${encodeURIComponent(`This is a demo, so there is no real ${name}.`)}`,
        })),
      };
    },

    async act({ ids, action, always }) {
      await wait(120);
      const done: string[] = [];
      for (const id of ids) {
        const email = emails.find(({ summary }) => summary.id === id);
        if (!email) continue;
        done.push(id);
        if (action === 'read' || action === 'unread') email.summary.isRead = action === 'read';
        else if (action === 'archive' || action === 'trash') email.place = action;
        else if (action === 'restore') email.place = 'inbox';
        else {
          const box = action === 'to-promos' ? 'promos' : 'inbox';
          const sender = email.summary.from.address;
          if (always) rules.set(sender, box);
          for (const one of emails) if (one === email || (always && one.summary.from.address === sender)) one.summary.box = box;
        }
      }
      return { done, failed: ids.filter((id) => !done.includes(id)).map((id) => ({ id, message: 'That email is not here any more.' })) };
    },

    async reply(id, text) {
      await wait(400);
      find(id);
      if (!text.trim()) throw new ApiFailure('bad-request', 'Write something first.');
    },

    async offers({ show, accountId, q }) {
      await wait(80);
      const words = split(q);
      const newestCode = (a: Offer, b: Offer) => b.receivedAt.localeCompare(a.receivedAt);
      return codes()
        .filter((one) => one.status !== 'hidden' && usable(one) === (show === 'active'))
        .filter((one) => (!accountId || one.accountIds.includes(accountId)) && has([one.store, one.code, one.headline, one.subject], words))
        .sort((a, b) => (show === 'past' ? 0 : (a.expiresOn ?? '9999').localeCompare(b.expiresOn ?? '9999')) || newestCode(a, b));
    },

    async markOffer(id, status) {
      await wait(80);
      offer(id);
      marks.set(id, status);
      return offer(id);
    },

    async shareOffer(id) {
      await wait(300);
      offer(id);
      shared.add(id);
      return offer(id);
    },

    async sync() {
      await wait(500);
      const some = arriving.splice(0, Math.ceil(arriving.length / 2));
      emails.push(...some);
      if (!arriving.length) for (const one of accounts) one.status = 'ok';
      for (const one of accounts) one.syncedAt = now().toISOString();
      return {
        accounts: accounts.map(({ id }) => {
          const more = arriving.some(({ summary }) => summary.accountId === id);
          return { id, state: more ? 'more' as const : 'done' as const, added: some.filter(({ summary }) => summary.accountId === id).length };
        }),
        more: arriving.length > 0,
      };
    },

    async connect() {
      await wait(600);
      const box = spares.shift();
      if (!box) throw new ApiFailure('bad-request', 'That was the last mailbox in this demo. On the real site you can add as many as you like.');
      accounts.push(toAccount(box, 'syncing'));
      arriving.push(...box.emails.map((email) => read(box, email)));
    },

    async getAddress() {
      await wait(400);
      const known = accounts.find(({ kind }) => kind === 'own');
      if (known) return account(known.id);
      const closes = now();
      closes.setMonth(closes.getMonth() + 6);
      accounts.push({
        id: 'own', kind: 'own', closesAt: closes.toISOString(), email: 'sunnyotter4821@inbox.example', nickname: null, color: 6,
        status: 'ok', problem: null, unread: 0, loaded: 0, total: null, syncedAt: null,
      });
      return account('own');
    },

    async updateAccount(id, { nickname, color }) {
      await wait(80);
      account(id);
      const found = accounts.find((one) => one.id === id)!;
      if (nickname !== undefined) found.nickname = nickname?.trim() || null;
      if (color !== undefined) found.color = color;
      return account(id);
    },

    async disconnect(id) {
      await wait(200);
      account(id);
      accounts = accounts.filter((one) => one.id !== id);
      for (const list of [emails, arriving]) list.splice(0, list.length, ...list.filter(({ summary }) => summary.accountId !== id));
    },

    async rescan(id) {
      await wait(200);
      account(id);
    },

    async updateSettings(change) {
      await wait(60);
      return { ...Object.assign(settings, change) };
    },

    async signOut() {
      start();
    },

    async deleteMe() {
      start();
    },
  };
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const split = (q = '') => q.toLowerCase().split(/\s+/).filter(Boolean);
const has = (texts: string[], words: string[]) => words.every((word) => texts.join(' ').toLowerCase().includes(word));

function firstWords(html: string): string {
  return emailText(html).text.replace(/\s+/g, ' ').trim().slice(0, 200);
}
