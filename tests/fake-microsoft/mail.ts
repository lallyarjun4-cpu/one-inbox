// The mail addresses of Microsoft Graph: /me, /me/mailFolders and /me/messages.
import { attachmentId, attachmentJson, ATTACHMENT_PROPERTIES, folderJson, FOLDER_PROPERTIES, messageId, messageJson, MESSAGE_PROPERTIES, userJson, USER_PROPERTIES } from './shapes.ts';
import type { Json } from './shapes.ts';
import { deltaPage } from './delta.ts';
import { draftReply, editMessage, sendDraft } from './drafts.ts';
import { badRequest, GraphError, notCovered } from './errors.ts';
import { compare, matches, queryOptions, readFilter, readNumber, readOrder, readSelect } from './odata.ts';
import type { Preferences } from './odata.ts';
import type { Folder, Mailbox, Message } from './store.ts';

export interface GraphCall { method: string; url: URL; headers: Record<string, string | undefined>; body: Buffer }
export interface GraphAnswer { status: number; headers?: Record<string, string>; json?: Json; bytes?: Buffer }

interface Visit { mailbox: Mailbox; scopes: Set<string>; call: GraphCall; prefer: Preferences; origin: string }

/** Real parts of Graph that have nothing to do with this app. */
const ELSEWHERE = ['users', 'groups', 'sites', 'drives', 'drive', 'subscriptions', 'applications', 'organization', 'domains', 'search', 'teams', 'planner', '$metadata'];
const ELSEWHERE_IN_ME = ['calendar', 'calendars', 'calendarview', 'calendargroups', 'contacts', 'contactfolders', 'events', 'drive', 'photo', 'photos', 'manager', 'memberof', 'mailboxsettings', 'inferenceclassification', 'outlook', 'people', 'todo', 'onenote', 'sendmail', 'extensions', 'translateexchangeids'];
const OTHER_FOLDERS = ['clutter', 'conflicts', 'conversationhistory', 'localfailures', 'scheduled', 'searchfolders', 'serverfailures', 'syncissues'];
const OTHER_MESSAGE_ACTIONS = ['copy', 'forward', 'createforward', 'permanentdelete', 'extensions', '$value', 'reportmessage'];

const unknownSegment = (name: string) => badRequest(`Resource not found for the segment '${name}'.`);

export function answerMe(visit: Visit, [first, second, ...path]: string[]): GraphAnswer {
  if (first !== 'me') throw ELSEWHERE.includes(first ?? '') ? notCovered(`/${first}`) : unknownSegment(first ?? '');
  if (second === undefined) return me(visit);
  if (ELSEWHERE_IN_ME.includes(second)) throw notCovered(`/me/${second}`);
  if (second !== 'mailfolders' && second !== 'messages') throw unknownSegment(second);
  if (!visit.mailbox.hasMailbox) {
    throw new GraphError(404, 'MailboxNotEnabledForRESTAPI', 'The mailbox is either inactive, soft-deleted, or is hosted on-premise.');
  }
  return second === 'messages' ? messages(visit, null, path) : folders(visit, path);
}

function allow({ call }: Visit, ...methods: string[]): void {
  if (!methods.includes(call.method)) throw new GraphError(405, 'Request_BadRequest', 'Specified HTTP method is not allowed for the request target.');
}

function need({ scopes }: Visit, ...anyOf: string[]): void {
  if (!anyOf.some(scope => scopes.has(scope.toLowerCase()))) {
    throw anyOf[0]!.startsWith('User')
      ? new GraphError(403, 'Authorization_RequestDenied', 'Insufficient privileges to complete the operation.')
      : new GraphError(403, 'ErrorAccessDenied', 'Access is denied. Check credentials and try again.');
  }
}

const READ = ['Mail.Read', 'Mail.ReadWrite'];
const WRITE = ['Mail.ReadWrite'];
const SEND = ['Mail.Send'];

function readJson({ call }: Visit): Json {
  let json: unknown;
  if (/^application\/json\s*(;|$)/i.test(call.headers['content-type'] ?? '')) {
    try { json = JSON.parse(call.body.toString('utf8')); } catch { /* told below */ }
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    throw badRequest('Unable to read JSON request payload. Please ensure Content-Type header is set and payload is of valid JSON format.');
  }
  return json as Json;
}

function me(visit: Visit): GraphAnswer {
  allow(visit, 'GET', 'PATCH');
  if (visit.call.method === 'PATCH') throw notCovered('changing a person');
  need(visit, 'User.Read', 'User.ReadWrite');
  const options = queryOptions(visit.call.url, ['$select', '$expand']);
  if (options.has('$expand')) throw notCovered('$expand on /me');
  const select = readSelect(options.get('$select'), USER_PROPERTIES, 'microsoft.graph.user');
  return { status: 200, json: { '@odata.context': `${visit.origin}/v1.0/$metadata#users${select ? `(${select.join(',')})` : ''}/$entity`, ...userJson(visit.mailbox, select) } };
}

const looksLikeId = (id: string) => /^[A-Za-z0-9_-]{40,}={0,2}$/.test(id);
const malformed = () => badRequest('Id is malformed.', 'ErrorInvalidIdMalformed');
const notFound = () => new GraphError(404, 'ErrorItemNotFound', 'The specified object was not found in the store.');

function findFolder(mailbox: Mailbox, name: string): Folder {
  const found = mailbox.folders.find(folder => folder.id === name || folder.wellKnown === name.toLowerCase());
  if (found) return found;
  if (OTHER_FOLDERS.includes(name.toLowerCase())) throw notCovered(`the ${name} folder`);
  throw looksLikeId(name) ? notFound() : malformed();
}

function findMessage(mailbox: Mailbox, id: string): Message {
  const found = mailbox.find(id);
  if (!found) throw looksLikeId(id) ? notFound() : malformed();
  return found;
}

const usersContext = ({ origin, mailbox }: Visit) => `${origin}/v1.0/$metadata#users('${mailbox.graphId}')`;
const chosen = (select: string[] | null) => (select ? `(${select.join(',')})` : '');
const TIPS = 'Use $select to choose only the properties your app needs, as this can lead to performance improvements.';

function folders(visit: Visit, [name, next, ...path]: string[]): GraphAnswer {
  const { mailbox, call } = visit;
  if (name === undefined) {
    allow(visit, 'GET', 'POST');
    if (call.method === 'POST') throw notCovered('making a folder');
    need(visit, 'Mail.ReadBasic', ...READ);
    const options = queryOptions(call.url, ['$select', '$top', '$skip', '$count']);
    const select = readSelect(options.get('$select'), FOLDER_PROPERTIES, 'microsoft.graph.mailFolder');
    const all = mailbox.folders.filter(folder => !['msgfolderroot', 'recoverableitemsdeletions'].includes(folder.wellKnown));
    return page(visit, options, all.map(folder => folderJson(folder, mailbox, select)), `/mailFolders${chosen(select)}`);
  }
  const folder = findFolder(mailbox, name);
  if (next === undefined) {
    allow(visit, 'GET', 'PATCH', 'DELETE');
    if (call.method !== 'GET') throw notCovered('changing a folder');
    need(visit, 'Mail.ReadBasic', ...READ);
    const options = queryOptions(call.url, ['$select', '$expand']);
    if (options.has('$expand')) throw notCovered('$expand on a folder');
    const select = readSelect(options.get('$select'), FOLDER_PROPERTIES, 'microsoft.graph.mailFolder');
    return { status: 200, json: { '@odata.context': `${usersContext(visit)}/mailFolders${chosen(select)}/$entity`, ...folderJson(folder, mailbox, select) } };
  }
  if (next === 'messages') return messages(visit, folder, path);
  if (['childfolders', 'messagerules', 'move', 'copy'].includes(next)) throw notCovered(`${next} of a folder`);
  throw unknownSegment(next);
}

function messages(visit: Visit, folder: Folder | null, [id, action, ...path]: string[]): GraphAnswer {
  const { mailbox, call, prefer, origin, scopes } = visit;
  if (scopes.has('mail.readbasic') && !READ.some(scope => scopes.has(scope.toLowerCase()))) throw notCovered('reading emails with only Mail.ReadBasic');
  if (id === undefined) return listMessages(visit, folder);
  if (id === 'delta') {
    allow(visit, 'GET');
    need(visit, ...READ);
    if (!folder) throw badRequest("Change tracking is not supported against 'microsoft.graph.message' for the whole mailbox. Ask per folder.");
    return { status: 200, ...deltaPage(mailbox, folder, call.url, prefer, origin) };
  }

  const message = findMessage(mailbox, id);
  if (folder && message.folder !== folder) throw notFound();
  const name = action?.toLowerCase();
  if (name === undefined) return oneMessage(visit, message);
  if (name === 'attachments') return attachments(visit, message, path);
  if (path.length) throw unknownSegment(path[0]!);
  if (OTHER_MESSAGE_ACTIONS.includes(name)) throw notCovered(`${action} of an email`);

  if (name === 'move') {
    allow(visit, 'POST');
    need(visit, ...WRITE);
    const { destinationId, ...others } = readJson(visit);
    if (Object.keys(others).length) throw badRequest(`The parameter '${Object.keys(others)[0]}' in the request payload is not a valid parameter for the operation 'move'.`);
    if (typeof destinationId !== 'string' || !destinationId) throw badRequest("The value of the parameter 'destinationId' is empty.", 'ErrorInvalidParameter');
    mailbox.move(message, findFolder(mailbox, destinationId));
    return created(visit, message);
  }
  if (name === 'createreply' || name === 'createreplyall') {
    allow(visit, 'POST');
    need(visit, ...WRITE);
    return created(visit, draftReply(mailbox, message, name === 'createreplyall', replyJson(visit), false));
  }
  if (name === 'reply' || name === 'replyall') {
    allow(visit, 'POST');
    need(visit, ...SEND);
    const draft = draftReply(mailbox, message, name === 'replyall', replyJson(visit), true);
    try {
      sendDraft(mailbox, draft);
    } catch (error) {
      mailbox.erase(draft);
      throw error;
    }
    return { status: 202 };
  }
  if (name === 'send') {
    allow(visit, 'POST');
    need(visit, ...SEND);
    sendDraft(mailbox, message);
    return { status: 202 };
  }
  throw unknownSegment(action!);
}

/** The body of an answer may be left out altogether. */
function replyJson(visit: Visit): Json {
  if (/^text\/plain/i.test(visit.call.headers['content-type'] ?? '')) throw notCovered('answers written as MIME');
  return visit.call.body.length ? readJson(visit) : {};
}

/** The answer to a move and to a new draft: 201 with the email as it is now. */
function created(visit: Visit, message: Message): GraphAnswer {
  const select = readSelect(queryOptions(visit.call.url, ['$select']).get('$select'), MESSAGE_PROPERTIES, 'microsoft.graph.message');
  return { status: 201, headers: bodyPreference(visit), json: { '@odata.context': `${usersContext(visit)}/messages${chosen(select)}/$entity`, ...messageJson(message, visit.mailbox, visit.prefer, select) } };
}

const bodyPreference = ({ prefer }: Visit): Record<string, string> =>
  prefer.body ? { 'Preference-Applied': `outlook.body-content-type="${prefer.body}"` } : {};

function oneMessage(visit: Visit, message: Message): GraphAnswer {
  const { mailbox, call, prefer } = visit;
  allow(visit, 'GET', 'PATCH', 'DELETE');
  if (call.method === 'DELETE') {
    need(visit, ...WRITE);
    if (message.folder.wellKnown === 'recoverableitemsdeletions') mailbox.erase(message);
    else mailbox.move(message, mailbox.folder(message.folder.wellKnown === 'deleteditems' ? 'recoverableitemsdeletions' : 'deleteditems'));
    return { status: 204 };
  }
  need(visit, ...(call.method === 'PATCH' ? WRITE : READ));
  const options = queryOptions(call.url, ['$select', '$expand']);
  const select = readSelect(options.get('$select'), MESSAGE_PROPERTIES, 'microsoft.graph.message');
  const expand = readExpand(options.get('$expand'));
  if (call.method === 'PATCH') {
    editMessage(mailbox, message, readJson(visit));
    // Microsoft promises this only "where supported". Here it is for changes and not for moves, so an app meets both.
    if (prefer.minimal) return { status: 204, headers: { 'Preference-Applied': 'return=minimal' } };
  }
  return {
    status: 200,
    headers: bodyPreference(visit),
    json: {
      '@odata.context': `${usersContext(visit)}/messages${chosen(select)}/$entity`,
      ...(select ? {} : { '@microsoft.graph.tips': TIPS }),
      ...messageJson(message, mailbox, prefer, select),
      ...expanded(visit, message, expand),
    },
  };
}

/** `attachments`, or `attachments($select=id,name)`. */
function readExpand(value: string | undefined): { select: string[] | null } | null {
  if (value === undefined) return null;
  const found = /^\s*attachments\s*(?:\(\s*\$select=([^)]*)\))?\s*$/i.exec(value);
  if (!found) throw notCovered(`$expand=${value}`);
  return { select: readSelect(found[1], ATTACHMENT_PROPERTIES, 'microsoft.graph.attachment') };
}

const expanded = ({ prefer }: Visit, message: Message, expand: { select: string[] | null } | null): Json =>
  expand ? { attachments: message.attachments.map((_, index) => attachmentJson(message, index, prefer, expand.select)) } : {};

function listMessages(visit: Visit, folder: Folder | null): GraphAnswer {
  const { mailbox, call, prefer } = visit;
  allow(visit, 'GET', 'POST');
  if (call.method === 'POST') throw notCovered('making a new draft');
  need(visit, ...READ);
  const options = queryOptions(call.url, ['$select', '$top', '$skip', '$orderby', '$filter', '$count', '$expand', '$search']);
  if (options.has('$search')) throw notCovered('$search');
  const select = readSelect(options.get('$select'), MESSAGE_PROPERTIES, 'microsoft.graph.message');
  const expand = readExpand(options.get('$expand'));
  const filter = options.has('$filter') ? readFilter(options.get('$filter')!) : [];
  const order = options.has('$orderby') ? readOrder(options.get('$orderby')!) : [];
  // Sorting is only allowed on what the filter starts with, in the same order.
  if (filter.length && order.length) {
    const filtered = [...new Set(filter.map(({ path }) => path))];
    if (order.some(({ path }, index) => filtered[index] !== path)) {
      throw badRequest('The restriction or sort order is too complex for this operation.', 'InefficientFilter');
    }
  }
  // Compared on what the options name, whatever was chosen to come back.
  const sorting = order.length ? order : [{ path: 'receivedDateTime', descending: true }];
  const compared = [...filter, ...sorting].map(({ path }) => path.split('/')[0]!);
  const found = [...mailbox.messages.values()]
    .filter(message => (folder ? message.folder === folder : message.folder.wellKnown !== 'recoverableitemsdeletions'))
    .map(message => ({ message, values: messageJson(message, mailbox, prefer, compared) }))
    .filter(({ values }) => matches(values, filter))
    .sort((a, b) => compare(a.values, b.values, sorting));
  return page(visit, options, found.map(({ message }) => () => ({ ...messageJson(message, mailbox, prefer, select), ...expanded(visit, message, expand) })),
    `/${folder ? `mailFolders('${encodeURIComponent(folder.id)}')/` : ''}messages${chosen(select)}`, select === null);
}

/** One page of a list. The next link repeats every option and carries $skip. */
function page(visit: Visit, options: Map<string, string>, items: (Json | (() => Json))[], context: string, tips = false): GraphAnswer {
  const { call, prefer } = visit;
  const top = readNumber(options, '$top', 1) ?? prefer.pageSize ?? 10;
  const skip = readNumber(options, '$skip', 0) ?? 0;
  const next = [...new Map(options).set('$skip', String(skip + top))].map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('&');
  return {
    status: 200,
    headers: bodyPreference(visit),
    json: {
      '@odata.context': `${usersContext(visit)}${context}`,
      ...(tips ? { '@microsoft.graph.tips': TIPS } : {}),
      ...(options.get('$count') === 'true' ? { '@odata.count': items.length } : {}),
      value: items.slice(skip, skip + top).map(item => (typeof item === 'function' ? item() : item)),
      ...(items.length > skip + top ? { '@odata.nextLink': `${visit.origin}${call.url.pathname}?${next}` } : {}),
    },
  };
}

function attachments(visit: Visit, message: Message, [id, part, ...path]: string[]): GraphAnswer {
  const { call, prefer } = visit;
  allow(visit, 'GET', ...(id === undefined ? ['POST'] : part === undefined ? ['DELETE'] : []));
  if (call.method !== 'GET') throw notCovered('adding or removing an attachment');
  need(visit, ...READ);
  const context = `${usersContext(visit)}/messages('${encodeURIComponent(messageId(message, prefer))}')/attachments`;
  const options = queryOptions(call.url, ['$select', '$expand', '$filter', '$top', '$skip', '$count', '$orderby']);
  if (options.has('$expand')) throw notCovered('$expand on attachments');
  const select = readSelect(options.get('$select'), ATTACHMENT_PROPERTIES, 'microsoft.graph.attachment');
  if (id === undefined) {
    // Outlook ignores $filter here without a word, so this does too.
    return { status: 200, json: { '@odata.context': `${context}${chosen(select)}`, value: message.attachments.map((_, index) => attachmentJson(message, index, prefer, select)) } };
  }
  const index = message.attachments.findIndex((_, at) => [message.id, message.immutableId].some(idOfMessage => attachmentId(idOfMessage, at) === id));
  const attachment = message.attachments[index];
  if (!attachment) throw looksLikeId(id) ? notFound() : malformed();
  if (part === undefined) return { status: 200, json: { '@odata.context': `${context}${chosen(select)}/$entity`, ...attachmentJson(message, index, prefer, select) } };
  if (part !== '$value' || path.length) throw unknownSegment(part === '$value' ? path[0]! : part);
  return { status: 200, headers: { 'Content-Type': attachment.contentType }, bytes: attachment.content };
}
