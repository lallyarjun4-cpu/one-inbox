// Following the changes in one folder: /me/mailFolders/{id}/messages/delta.
import { randomBytes } from 'node:crypto';
import { badRequest, GraphError, notCovered } from './errors.ts';
import { compare, matches, queryOptions, readFilter, readNumber, readOrder, readSelect } from './odata.ts';
import type { Comparison, Preferences } from './odata.ts';
import { MESSAGE_PROPERTIES, messageId, messageJson } from './shapes.ts';
import type { Json } from './shapes.ts';
import type { Folder, Mailbox, Message } from './store.ts';

interface Options {
  select: string[] | null;
  top: number | null;
  since: Comparison | null;
  newestFirst: boolean;
  changeType: string | null;
}

/** `whole` has every chosen property, `read` only says read or unread, `gone` that it left the folder. */
interface Item { kind: 'whole' | 'read' | 'gone'; message: Message; id: string }

/** What a token in a link stands for. Tokens never change, so a link can be followed again. */
export interface SyncPoint {
  kind: 'skip' | 'delta';
  folder: Folder;
  options: Options;
  /** The mailbox's clock when this round began. Whatever happens after that belongs to the next round. */
  clock: number;
  /** What is left to hand out in this round, and how many pages it has had. */
  items: Item[];
  pages: number;
  forgotten: boolean;
}

/** With a $filter, Outlook stops at this many emails and does not say so. */
export const FILTER_LIMIT = 5000;
const DEFAULT_PAGE = 10;
const SUPPORTED = ['$select', '$top', '$expand', '$filter', '$orderby'];
const UNSUPPORTED = ['$search', '$skip', '$count', '$format', '$apply'];

export function deltaPage(mailbox: Mailbox, folder: Folder, url: URL, prefer: Preferences, origin: string): { json: Json; headers: Record<string, string> } {
  const point = readPoint(mailbox, folder, url, origin);
  const size = Math.min(prefer.pageSize ?? Infinity, point.options.top ?? (prefer.pageSize ? Infinity : DEFAULT_PAGE));
  // "There are more pages of data to retrieve, even if the current response contains an empty result."
  // Easy to forget, so here the second page of a longer round is always empty.
  const isEmpty = point.pages === 1 && point.items.length > 0;
  const page = isEmpty ? [] : point.items.slice(0, size);
  // A full page has a next link even with nothing left. Then the last page is the empty one.
  const more = isEmpty || page.length === size;
  const token = randomBytes(150).toString('base64url');
  mailbox.syncPoints.set(token, { ...point, kind: more ? 'skip' : 'delta', items: point.items.slice(page.length), pages: point.pages + 1 });
  const link = `${origin}/v1.0/me/mailfolders('${encodeURIComponent(folder.id)}')/messages/delta?${more ? '$skiptoken' : '$deltatoken'}=${token}`;
  return {
    headers: prefer.pageSize ? { 'Preference-Applied': `odata.maxpagesize=${prefer.pageSize}` } : {},
    json: {
      '@odata.context': `${origin}/v1.0/$metadata#Collection(message)`,
      [more ? '@odata.nextLink' : '@odata.deltaLink']: link,
      value: page.flatMap(item => itemJson(item, point, mailbox, prefer)),
    },
  };
}

function itemJson({ kind, message, id }: Item, { folder, options }: SyncPoint, mailbox: Mailbox, prefer: Preferences): Json[] {
  const isHere = mailbox.messages.has(message.immutableId) && message.folder === folder;
  const type = { '@odata.type': '#microsoft.graph.message' };
  if (kind === 'gone') {
    // Came back since: with ids that never change there is nothing to remove.
    if (isHere && prefer.immutableIds) return [];
    return [{ ...type, id: prefer.immutableIds ? message.immutableId : id, '@removed': { reason: 'deleted' } }];
  }
  // Left while somebody was still paging. The next round says so.
  if (!isHere) return [];
  if (kind === 'whole') return [{ ...type, ...messageJson(message, mailbox, prefer, options.select) }];
  const isRead = !options.select || options.select.includes('isRead') ? { isRead: message.isRead } : {};
  return [{ ...type, '@odata.etag': `W/"${message.changeKey}"`, id: messageId(message, prefer), ...isRead }];
}

function readPoint(mailbox: Mailbox, folder: Folder, url: URL, origin: string): SyncPoint {
  const options = queryOptions(url, [...SUPPORTED, ...UNSUPPORTED, '$skiptoken', '$deltatoken']);
  const refused = UNSUPPORTED.filter(name => options.has(name));
  if (refused.length) throw badRequest(`The following parameters are not supported with change tracking over the 'Messages' resource: '${refused.join(', ')}'.`, 'ErrorInvalidUrlQuery');
  const skip = options.get('$skiptoken');
  const delta = options.get('$deltatoken');

  // An empty $deltatoken means from the top. That is where a forgotten link sends people.
  if (skip === undefined && !delta) {
    const wanted = readOptions(options, url);
    return { kind: 'skip', folder, options: wanted, clock: mailbox.clock, items: everything(mailbox, folder, wanted), pages: 0, forgotten: false };
  }
  if (options.size > 1) {
    const others = [...options.keys()].filter(name => !name.endsWith('token')).join(', ') || '$skiptoken, $deltatoken';
    throw badRequest(`Delta queries with a token do not take other query options, they are already inside the token: '${others}'.`, 'ErrorInvalidUrlQuery');
  }
  const point = mailbox.syncPoints.get(skip ?? delta!);
  if (!point || point.folder !== folder || point.kind !== (skip === undefined ? 'delta' : 'skip')) {
    throw badRequest('The sync state data is invalid.', 'ErrorInvalidSyncStateData');
  }
  if (point.forgotten) {
    throw new GraphError(410, 'syncStateNotFound', 'The sync state generation is not found. Start again with a full synchronization.', {
      Location: `${origin}/v1.0/me/mailfolders('${encodeURIComponent(folder.id)}')/messages/delta?$deltatoken=`,
    });
  }
  if (point.kind === 'skip') return point;
  return { ...point, clock: mailbox.clock, items: news(mailbox, point), pages: 0 };
}

function readOptions(options: Map<string, string>, url: URL): Options {
  if (options.has('$expand')) throw notCovered('$expand with delta');
  const filter = options.has('$filter') ? readFilter(options.get('$filter')!) : [];
  if (filter.length > 1 || filter.some(({ path, operator }) => path !== 'receivedDateTime' || !['ge', 'gt'].includes(operator))) {
    throw badRequest("The only supported $filter expressions with change tracking over the 'Messages' resource are receivedDateTime ge {value} and receivedDateTime gt {value}.", 'ErrorInvalidUrlQueryFilter');
  }
  const order = options.has('$orderby') ? readOrder(options.get('$orderby')!) : [];
  if (order.length > 1 || order.some(({ path, descending }) => path !== 'receivedDateTime' || !descending)) {
    throw badRequest("The only supported $orderby expression with change tracking over the 'Messages' resource is receivedDateTime desc.", 'ErrorInvalidUrlQuery');
  }
  const changeType = url.searchParams.get('changeType');
  if (changeType !== null && !['created', 'updated', 'deleted'].includes(changeType)) {
    throw badRequest(`Invalid value '${changeType}' for changeType.`, 'ErrorInvalidUrlQuery');
  }
  return {
    select: readSelect(options.get('$select'), MESSAGE_PROPERTIES, 'microsoft.graph.message'),
    top: readNumber(options, '$top', 1), since: filter[0] ?? null, newestFirst: order.length > 0, changeType,
  };
}

const passes = (message: Message, { since }: Options) =>
  !since || matches({ receivedDateTime: message.receivedAt.toISOString() }, [since]);

/** Without $orderby no order is promised, so this gives the one people do not expect: oldest first. */
function inOrder(items: Item[], { newestFirst }: Options): Item[] {
  const received = (item: Item) => ({ receivedDateTime: item.message.receivedAt.toISOString() });
  return items.sort((a, b) => compare(received(a), received(b), [{ path: 'receivedDateTime', descending: newestFirst }]));
}

function everything(mailbox: Mailbox, folder: Folder, options: Options): Item[] {
  const items = mailbox.inFolder(folder).filter(message => passes(message, options))
    .map((message): Item => ({ kind: 'whole', message, id: message.id }));
  return inOrder(items, options).slice(0, options.since ? FILTER_LIMIT : undefined);
}

/** What happened in the folder since the last round, one line per email (and one per ordinary id that is gone). */
function news(mailbox: Mailbox, { folder, options, clock }: SyncPoint): Item[] {
  const items = new Map<string, Item>();
  for (const { at, folder: where, message, kind, id } of mailbox.diary) {
    if (at <= clock || where !== folder) continue;
    if (kind === 'gone') {
      items.delete(message.immutableId);
      items.set(id, { kind, message, id });
    } else if (kind === 'whole' || !items.has(message.immutableId)) {
      items.set(message.immutableId, { kind, message, id });
    }
  }
  const wanted = [...items.values()].filter(({ kind, message }) => {
    if (options.changeType === 'deleted') return kind === 'gone';
    if (options.changeType === 'created') return kind === 'whole';
    if (options.changeType === 'updated') return kind !== 'gone';
    // Leaving and being read are always told, whether the email passes the filter or not.
    return kind !== 'whole' || passes(message, options);
  });
  return inOrder(wanted, options);
}
