// Everything the screens show, and how it changes. There is one of these per open page.
//
// Buttons act at once: the screen changes first, Outlook is told next, and if that fails the change is
// taken back with a message. Moves can be undone from the message at the bottom of the screen.

import type {
  Account, Box, Me, MessageAction, MessageDetail, MessageQuery, MessageSummary, Offer, OfferStatus, Settings,
} from '../types.ts';
import { ApiFailure, type Api } from './api.ts';
import { count } from './format.ts';

export type ListQuery = Pick<MessageQuery, 'box' | 'accountId' | 'unread' | 'q'>;

export interface List {
  query: ListQuery;
  ids: string[] | null; // null until the first answer
  cursor: string | null; // where older mail carries on; null: that was all
  tail: string | null; // the cursor the last page was asked with
  loading: boolean;
  failure: string | null;
  arrived: string[]; // new on top, held back while the person is reading further down
}

export interface ToastButton {
  label: string;
  run(): void;
}

export interface Toast {
  id: number;
  text: string;
  bad: boolean;
  buttons: ToastButton[];
}

export interface State {
  me: Me | null;
  problem: string | null; // why `me` could not be loaded
  messages: Readonly<Record<string, MessageSummary>>;
  lists: Readonly<Record<string, List>>;
  details: Readonly<Record<string, MessageDetail>>;
  detailProblems: Readonly<Record<string, string>>;
  offers: { active: Offer[] | null; past: Offer[] | null; problem: string | null };
  checking: boolean;
  checkedAt: number | null;
  offline: boolean;
  toasts: Toast[];
}

const PAGE = 50;
const MOST_IDS = 200; // per call, see ActionRequest
const EVERY = 60_000; // between checks for new mail
const KEEP_DETAILS = 40;

export function listKey(query: ListQuery): string {
  return [query.box, query.accountId ?? '', query.unread ? 'unread' : '', (query.q ?? '').trim().toLowerCase()].join('|');
}

export class Store {
  readonly api: Api;
  /** The list of emails on the screen, set by the list itself. */
  showing: ListQuery | null = null;

  #state: State = {
    me: null, problem: null, messages: {}, lists: {}, details: {}, detailProblems: {},
    offers: { active: null, past: null, problem: null },
    checking: false, checkedAt: null, offline: false, toasts: [],
  };
  #atTop = true;
  readonly #listeners = new Set<() => void>();
  readonly #watched = new Map<string, number>(); // lists on the screen right now
  readonly #stale = new Set<string>(); // lists to read again the next time they are shown
  readonly #gone = new Set<string>(); // archived or deleted from here
  // Answers can be older than what the person has just done. Every question and every action gets the
  // next number, and an answer never overrules an action with a higher one.
  #clock = 0;
  readonly #touched = new Map<string, number>();
  #underWay = 0; // actions Outlook hasn't confirmed yet
  #toastId = 0;
  #failures = 0;

  constructor(api: Api) {
    this.api = api;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  snapshot = (): State => this.#state;

  #set(change: Partial<State>): void {
    this.#state = { ...this.#state, ...change };
    for (const listener of this.#listeners) listener();
  }

  // Starting, and checking for new mail

  /** Loads everything and keeps checking for new mail. Returns a function that stops it. */
  start(): () => void {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const again = () => {
      clearTimeout(timer);
      // Slower after each failure in a row, up to eight minutes.
      if (!stopped) timer = setTimeout(tick, EVERY * 2 ** Math.min(this.#failures, 3));
    };
    const tick = async () => {
      if (!document.hidden) await this.check();
      again();
    };
    const wake = () => {
      const resting = Date.now() - (this.#state.checkedAt ?? 0) > 20_000;
      if (!document.hidden && resting) void tick();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    void this.refreshMe().then(tick);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }

  async refreshMe(): Promise<void> {
    const asked = ++this.#clock;
    try {
      const me = await this.api.me();
      // Counts from before the last button press would jump back and forth. The next answer is right.
      if (this.#underWay > 0 || this.#lastTouch() > asked) this.#set({ me: { ...me, counts: this.#state.me?.counts ?? me.counts }, problem: null });
      else this.#set({ me, problem: null });
    } catch (error) {
      if (!this.#signedOut(error)) this.#set({ problem: words(error) });
    }
  }

  /** Asks Outlook for new mail, for as long as there is older mail to load. */
  async check(): Promise<void> {
    if (this.#state.checking || !this.#state.me?.accounts.length) return;
    this.#set({ checking: true });
    try {
      let more = true;
      while (more && !document.hidden) {
        const result = await this.api.sync();
        this.#failures = 0;
        this.#set({ checkedAt: Date.now(), offline: false });
        await Promise.all([this.refreshMe(), this.refreshAll()]);
        more = result.more;
      }
    } catch (error) {
      this.#failures++;
      if (!this.#signedOut(error)) this.#set({ offline: error instanceof ApiFailure && error.code === 'offline' });
    } finally {
      this.#set({ checking: false });
    }
  }

  // Lists of emails

  /** Call while a list is on the screen: loads it, and keeps it fresh. Returns a function that lets go of it. */
  watch(query: ListQuery): () => void {
    const key = listKey(query);
    this.#watched.set(key, (this.#watched.get(key) ?? 0) + 1);
    if (!this.#state.lists[key]) void this.load(query);
    else if (this.#stale.has(key)) void this.refresh(query);
    return () => {
      const left = (this.#watched.get(key) ?? 1) - 1;
      if (left > 0) this.#watched.set(key, left);
      else this.#watched.delete(key);
    };
  }

  /** The first page, or the next one. */
  async load(query: ListQuery): Promise<void> {
    const key = listKey(query);
    const before = this.#state.lists[key] ?? { query, ids: null, cursor: null, tail: null, loading: false, failure: null, arrived: [] };
    if (before.loading || (before.ids && before.cursor === null)) return;
    const cursor = before.ids ? before.cursor : null;
    this.#setList(key, { ...before, loading: true, failure: null });
    const asked = ++this.#clock;
    try {
      const page = await this.api.messages({ ...query, cursor, limit: PAGE });
      this.#keep(page.items, asked);
      const now = this.#state.lists[key]!;
      const known = new Set([...(now.ids ?? []), ...now.arrived]);
      const added = page.items.map((item) => item.id).filter((id) => !known.has(id) && this.#fits(query, id));
      this.#setList(key, { ...now, ids: [...(now.ids ?? []), ...added], cursor: page.nextCursor, tail: cursor, loading: false });
    } catch (error) {
      if (this.#signedOut(error)) return;
      this.#setList(key, { ...this.#state.lists[key]!, loading: false, failure: words(error) });
    }
  }

  /** Reads the top of a list again: new mail, and changes made in other apps. */
  async refresh(query: ListQuery): Promise<void> {
    const key = listKey(query);
    const before = this.#state.lists[key];
    if (!before?.ids) return this.load(query);
    if (before.loading) return;
    const asked = ++this.#clock;
    try {
      const page = await this.api.messages({ ...query, limit: Math.min(100, Math.max(PAGE, before.ids.length)) });
      if (this.#underWay > 0 || this.#lastTouch() > asked) {
        this.#stale.add(key); // the person did something in the meantime: this answer is out of date
        return;
      }
      this.#stale.delete(key);
      this.#keep(page.items, asked);
      const now = this.#state.lists[key]!;
      const got = page.items.map((item) => item.id).filter((id) => this.#fits(query, id));
      const inPage = new Set(got);
      const oldest = page.items.at(-1);
      // Anything older than what came back is still as it was.
      const older =
        page.nextCursor === null || !oldest
          ? []
          : (now.ids ?? []).filter((id) => !inPage.has(id) && this.#fits(query, id) && isOlder(this.#state.messages[id]!, oldest));
      const known = new Set(now.ids);
      const first = got.findIndex((id) => known.has(id));
      const arrived = this.#atTop ? [] : got.slice(0, first === -1 ? 0 : first);
      const held = new Set(arrived);
      this.#setList(key, {
        ...now,
        ids: [...got.filter((id) => !held.has(id)), ...older],
        arrived,
        // With everything loaded, older mail can still turn up below: ask for the last page once more.
        cursor: older.length ? (now.cursor ?? now.tail) : page.nextCursor,
        failure: null,
      });
    } catch (error) {
      this.#signedOut(error); // anything else: what is on the screen stays, and the next check tries again
    }
  }

  /** Call while scrolling. New emails are held back until the person is at the top again. */
  scrolled(atTop: boolean): void {
    if (atTop && !this.#atTop && this.showing) this.showArrived(this.showing);
    this.#atTop = atTop;
  }

  /** The email below this one in the list on the screen, or the one above when it is the last. */
  neighbour(id: string): string | null {
    const ids = (this.showing && this.#state.lists[listKey(this.showing)]?.ids) || [];
    const at = ids.indexOf(id);
    return at === -1 ? null : (ids[at + 1] ?? ids[at - 1] ?? null);
  }

  /** Shows the new emails that were held back. */
  showArrived(query: ListQuery): void {
    const key = listKey(query);
    const list = this.#state.lists[key];
    if (list?.arrived.length) this.#setList(key, { ...list, ids: [...list.arrived, ...(list.ids ?? [])], arrived: [] });
  }

  /** What is on the screen now, the rest when it is shown again. */
  async refreshAll(): Promise<void> {
    const work: Promise<void>[] = [];
    for (const [key, list] of Object.entries(this.#state.lists)) {
      if (this.#watched.has(key)) work.push(this.refresh(list.query));
      else this.#stale.add(key);
    }
    if (this.#state.offers.active) work.push(this.loadOffers('active'));
    if (this.#state.offers.past) work.push(this.loadOffers('past'));
    await Promise.all(work);
  }

  // One email

  async open(id: string): Promise<void> {
    if (!this.#state.details[id]) {
      const { [id]: _, ...detailProblems } = this.#state.detailProblems;
      this.#set({ detailProblems });
      const asked = ++this.#clock;
      try {
        const detail = await this.api.message(id);
        const kept = Object.entries(this.#state.details).slice(-(KEEP_DETAILS - 1));
        this.#set({ details: { ...Object.fromEntries(kept), [id]: detail } });
        this.#keep([summaryOf(detail)], asked);
      } catch (error) {
        if (!this.#signedOut(error)) this.#set({ detailProblems: { ...this.#state.detailProblems, [id]: words(error) } });
        return;
      }
    }
    if (this.#state.messages[id]?.isRead === false) await this.act([id], 'read');
  }

  async reply(id: string, text: string, all: boolean): Promise<boolean> {
    return this.#try(async () => {
      await this.api.reply(id, text, all);
      this.toast(this.api.demo ? 'This is the demo, so nothing was sent' : 'Sent');
    });
  }

  // Buttons

  /** Reads, moves, archives or deletes emails. `always`: from now on, everything from these senders. */
  async act(ids: string[], action: MessageAction, options: { always?: boolean; silent?: boolean } = {}): Promise<void> {
    const before = ids.map((id) => this.#state.messages[id]).filter((message) => message !== undefined);
    if (!before.length) return;
    this.#apply(before, action);
    this.#underWay++;
    if (!options.silent && !options.always) this.#offerUndo(before, action);
    try {
      const failed = new Map<string, string>();
      for (let at = 0; at < before.length; at += MOST_IDS) {
        const part = before.slice(at, at + MOST_IDS).map((message) => message.id);
        const result = await this.api.act({ ids: part, action, ...(options.always ? { always: true } : {}) });
        for (const failure of result.failed) failed.set(failure.id, failure.message);
      }
      if (failed.size) {
        this.#takeBack(before.filter((message) => failed.has(message.id)));
        const reason = [...failed.values()][0]!;
        this.toast(failed.size === 1 ? reason : `${count(failed.size, 'email', 'emails')} could not be changed. ${reason}`, { bad: true });
      }
    } catch (error) {
      this.#takeBack(before);
      if (!this.#signedOut(error)) this.toast(words(error), { bad: true });
    } finally {
      this.#underWay--;
    }
    if (this.#underWay > 0) return;
    // A rule moves other emails too, and offers follow their emails.
    if (options.always || action !== 'read') await Promise.all([this.refreshMe(), this.refreshAll()]);
    else await this.refreshMe();
  }

  /** From now on, everything from this sender goes to that box. */
  async always(message: MessageSummary, box: Box): Promise<void> {
    await this.act([message.id], box === 'promos' ? 'to-promos' : 'to-inbox', { always: true });
    this.toast(`Everything from ${message.from.name} now goes to ${box === 'promos' ? 'Promos' : 'your inbox'}`);
  }

  #apply(messages: MessageSummary[], action: MessageAction): void {
    const all = { ...this.#state.messages };
    const moved: string[] = [];
    let counts = this.#state.me?.counts;
    const accounts = new Map(this.#state.me?.accounts.map((account) => [account.id, account]));
    const stamp = ++this.#clock;

    for (const old of messages) {
      const wasGone = this.#gone.has(old.id);
      const next = changed(old, action);
      all[old.id] = next;
      this.#touched.set(old.id, stamp);
      if (action === 'archive' || action === 'trash') this.#gone.add(old.id);
      if (action === 'restore') this.#gone.delete(old.id);
      if (action === 'restore' || next.box !== old.box) moved.push(old.id);

      const unread = (message: MessageSummary, gone: boolean, box: Box) => (!gone && !message.isRead && message.box === box ? 1 : 0);
      const isGone = this.#gone.has(old.id);
      const inbox = unread(next, isGone, 'inbox') - unread(old, wasGone, 'inbox');
      const promos = unread(next, isGone, 'promos') - unread(old, wasGone, 'promos');
      if (counts) counts = { ...counts, inboxUnread: Math.max(0, counts.inboxUnread + inbox), promosUnread: Math.max(0, counts.promosUnread + promos) };
      const account = accounts.get(old.accountId);
      if (account && inbox) accounts.set(account.id, { ...account, unread: Math.max(0, account.unread + inbox) });
    }

    const details = { ...this.#state.details };
    for (const { id } of messages) if (details[id]) details[id] = { ...details[id], ...all[id]! };
    const me = this.#state.me && counts ? { ...this.#state.me, counts, accounts: [...accounts.values()] } : this.#state.me;
    this.#set({ messages: all, details, me });
    this.#arrange(moved);
  }

  /** Puts emails back the way they were. */
  #takeBack(messages: MessageSummary[]): void {
    const all = { ...this.#state.messages };
    const stamp = ++this.#clock;
    for (const message of messages) {
      all[message.id] = message;
      this.#touched.set(message.id, stamp);
      this.#gone.delete(message.id);
    }
    this.#set({ messages: all });
    this.#arrange(messages.map((message) => message.id));
  }

  /** Takes emails out of the lists they no longer belong in, and slots `added` into the ones they do. */
  #arrange(added: string[]): void {
    const { messages } = this.#state;
    const lists: Record<string, List> = {};
    for (const [key, list] of Object.entries(this.#state.lists)) {
      if (!list.ids) {
        lists[key] = list;
        continue;
      }
      const ids = list.ids.filter((id) => this.#fits(list.query, id));
      const oldest = messages[ids.at(-1) ?? ''];
      for (const id of added) {
        const message = messages[id]!;
        const { query } = list;
        const wanted = this.#fits(query, id) && !ids.includes(id) && !query.q && (!query.accountId || query.accountId === message.accountId) && !(query.unread && message.isRead);
        const loadedThisFar = list.cursor === null || (oldest !== undefined && !isOlder(message, oldest));
        if (!wanted || !loadedThisFar) continue;
        const at = ids.findIndex((other) => isOlder(messages[other]!, message));
        ids.splice(at === -1 ? ids.length : at, 0, id);
      }
      lists[key] = { ...list, ids, arrived: list.arrived.filter((id) => this.#fits(list.query, id)) };
    }
    this.#set({ lists });
  }

  #offerUndo(messages: MessageSummary[], action: MessageAction): void {
    const ids = messages.map((message) => message.id);
    const many = messages.length > 1 ? `${count(messages.length, 'email', 'emails')} ` : '';
    const undo = (back: MessageAction) => ({ label: 'Undo', run: () => void this.act(ids, back, { silent: true }) });
    const text = (words: string) => (many ? many + words : words.charAt(0).toUpperCase() + words.slice(1));

    if (action === 'archive') this.toast(text('archived'), { buttons: [undo('restore')] });
    if (action === 'trash') this.toast(text('moved to Deleted Items'), { buttons: [undo('restore')] });
    if (action === 'to-promos' || action === 'to-inbox') {
      const box: Box = action === 'to-promos' ? 'promos' : 'inbox';
      const [first] = messages;
      const oneSender = messages.every((message) => message.from.address === first!.from.address);
      this.toast(text(box === 'promos' ? 'moved to Promos' : 'moved to your inbox'), {
        buttons: [
          ...(oneSender ? [{ label: 'Always do this', run: () => void this.always({ ...first!, box }, box) }] : []),
          undo(box === 'promos' ? 'to-inbox' : 'to-promos'),
        ],
      });
    }
  }

  // Promo codes

  async loadOffers(show: 'active' | 'past'): Promise<void> {
    const asked = ++this.#clock;
    try {
      const offers = await this.api.offers({ show });
      if (this.#lastTouch() > asked || this.#underWay > 0) {
        if (this.#state.offers[show]) return; // out of date, and there is something to show already
      }
      this.#set({ offers: { ...this.#state.offers, [show]: offers, problem: null } });
    } catch (error) {
      if (!this.#signedOut(error) && !this.#state.offers[show]) this.#set({ offers: { ...this.#state.offers, problem: words(error) } });
    }
  }

  async markOffer(offer: Offer, status: OfferStatus, options: { silent?: boolean } = {}): Promise<void> {
    const before = this.#state.offers;
    const without = (list: Offer[] | null) => list?.filter((other) => other.id !== offer.id) ?? null;
    const next = { ...offer, status };
    const active = without(before.active);
    const past = without(before.past);
    this.#touched.set(offer.id, ++this.#clock);
    this.#set({
      offers: {
        ...before,
        active: status === 'active' && active ? [next, ...active] : active,
        past: status === 'used' && past ? [next, ...past] : past,
      },
    });
    this.#underWay++;
    if (!options.silent && status !== 'active') {
      const undo = { label: 'Undo', run: () => void this.markOffer(next, offer.status, { silent: true }) };
      this.toast(status === 'used' ? `${offer.code} marked as used` : `${offer.code} removed`, { buttons: [undo] });
    }
    const worked = await this.#try(() => this.api.markOffer(offer.id, status));
    this.#underWay--;
    if (!worked) this.#set({ offers: before });
    await Promise.all([this.refreshMe(), this.loadOffers('active'), before.past ? this.loadOffers('past') : null]);
  }

  /** Posts a code in the Discord channel, where everybody can see it. */
  async shareOffer(offer: Offer): Promise<boolean> {
    return this.#try(async () => {
      const shared = await this.api.shareOffer(offer.id);
      const swap = (list: Offer[] | null) => list?.map((other) => (other.id === shared.id ? shared : other)) ?? null;
      const { active, past, problem } = this.#state.offers;
      this.#set({ offers: { active: swap(active), past: swap(past), problem } });
      this.toast(`${offer.code} is in the Discord channel now`);
    });
  }

  // Mailboxes and settings. These answer true when it worked; when not, a message is already showing.

  async connect(accountId?: string): Promise<boolean> {
    return this.#try(async () => {
      await this.api.connect(accountId);
      await this.refreshMe();
      void this.check();
    });
  }

  async getAddress(): Promise<boolean> {
    return this.#try(async () => {
      const { email } = await this.api.getAddress();
      await this.refreshMe();
      this.toast(`${email} is yours. What is sent there shows up here.`);
    });
  }

  async updateAccount(id: string, change: { nickname?: string | null; color?: number }): Promise<boolean> {
    return this.#try(async () => {
      const account = await this.api.updateAccount(id, change);
      this.#replaceAccount(account);
    });
  }

  async disconnect(account: Account): Promise<boolean> {
    return this.#try(async () => {
      await this.api.disconnect(account.id);
      this.#set({ lists: {}, offers: { active: null, past: null, problem: null } });
      await this.refreshMe();
      this.toast(`${account.nickname || account.email} ${account.kind === 'own' ? 'closed' : 'disconnected'}`);
    });
  }

  async rescan(account: Account): Promise<boolean> {
    return this.#try(async () => {
      await this.api.rescan(account.id);
      this.#replaceAccount({ ...account, status: 'syncing', problem: null });
      void this.check();
    });
  }

  async updateSettings(change: Partial<Settings>): Promise<boolean> {
    const { me } = this.#state;
    if (!me) return false;
    this.#set({ me: { ...me, settings: { ...me.settings, ...change } } });
    const worked = await this.#try(() => this.api.updateSettings(change));
    if (!worked && this.#state.me) this.#set({ me: { ...this.#state.me, settings: me.settings } });
    return worked;
  }

  async signOut(everywhere: boolean): Promise<boolean> {
    return this.#try(async () => {
      await this.api.signOut(everywhere);
      location.replace(location.pathname);
    });
  }

  async deleteMe(): Promise<boolean> {
    return this.#try(async () => {
      await this.api.deleteMe();
      location.replace(location.pathname);
    });
  }

  #replaceAccount(account: Account): void {
    const { me } = this.#state;
    if (me) this.#set({ me: { ...me, accounts: me.accounts.map((other) => (other.id === account.id ? account : other)) } });
  }

  // Messages at the bottom of the screen

  toast(text: string, options: { bad?: boolean; buttons?: ToastButton[] } = {}): void {
    const toast: Toast = { id: ++this.#toastId, text, bad: options.bad ?? false, buttons: options.buttons ?? [] };
    this.#set({ toasts: [...this.#state.toasts.filter((other) => other.bad), toast].slice(-2) });
  }

  dismiss = (id: number): void => {
    this.#set({ toasts: this.#state.toasts.filter((toast) => toast.id !== id) });
  };

  // Small helpers

  async #try(work: () => Promise<unknown>): Promise<boolean> {
    try {
      await work();
      return true;
    } catch (error) {
      if (!this.#signedOut(error)) this.toast(words(error), { bad: true });
      return false;
    }
  }

  /** Signed out in another tab, or the session ran out: the front page explains what to do. */
  #signedOut(error: unknown): boolean {
    if (!(error instanceof ApiFailure) || error.code !== 'signed-out') return false;
    location.replace(location.pathname);
    return true;
  }

  #lastTouch(): number {
    return Math.max(0, ...this.#touched.values());
  }

  #fits(query: ListQuery, id: string): boolean {
    const message = this.#state.messages[id];
    return message !== undefined && !this.#gone.has(id) && (query.box === 'all' || message.box === query.box);
  }

  #setList(key: string, list: List): void {
    this.#set({ lists: { ...this.#state.lists, [key]: list } });
  }

  /** Remembers what the server said about these emails, except where the person has changed them since. */
  #keep(items: MessageSummary[], asked: number): void {
    const messages = { ...this.#state.messages };
    for (const item of items) {
      if ((this.#touched.get(item.id) ?? 0) > asked) continue;
      const old = messages[item.id];
      // The same object as before when nothing changed, so the row doesn't have to be drawn again.
      if (!old || JSON.stringify(old) !== JSON.stringify(item)) messages[item.id] = item;
      if (this.#underWay === 0) this.#gone.delete(item.id);
    }
    this.#set({ messages });
  }
}

function changed(message: MessageSummary, action: MessageAction): MessageSummary {
  if (action === 'read') return { ...message, isRead: true };
  if (action === 'unread') return { ...message, isRead: false };
  if (action === 'to-promos') return { ...message, box: 'promos' };
  if (action === 'to-inbox') return { ...message, box: 'inbox' };
  return message;
}

/** Lists run from new to old, and by id where the time is the same, like the server's. */
function isOlder(a: MessageSummary, b: MessageSummary): boolean {
  return a.receivedAt === b.receivedAt ? a.id < b.id : a.receivedAt < b.receivedAt;
}

function summaryOf(detail: MessageDetail): MessageSummary {
  const { to, cc, html, attachments, outlookUrl, canReply, why, ...summary } = detail;
  return summary;
}

function words(error: unknown): string {
  return error instanceof ApiFailure ? error.message : 'Something went wrong. Try again in a minute.';
}
