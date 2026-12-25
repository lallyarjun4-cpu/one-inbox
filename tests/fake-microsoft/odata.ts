// $select, $filter, $orderby and friends, and the Prefer header.
import { badRequest, notCovered } from './errors.ts';
import { MESSAGE_PROPERTIES } from './shapes.ts';

/** Reads the options of an address. Names without the $ are not options, so they do nothing. */
export function queryOptions(url: URL, known: string[]): Map<string, string> {
  const options = new Map<string, string>();
  for (const [name, value] of url.searchParams) {
    if (!name.startsWith('$')) continue;
    const key = name.toLowerCase();
    if (!known.includes(key)) throw badRequest(`The query specified in the URI is not valid. The query parameter '${name}' is not supported.`);
    if (options.has(key)) throw badRequest(`Query option '${name}' was specified more than once, but it must be specified at most once.`);
    options.set(key, value);
  }
  return options;
}

/** The chosen property names, spelled as Graph spells them, or null when there is no $select. */
export function readSelect(value: string | undefined, properties: string[], type: string): string[] | null {
  if (value === undefined) return null;
  const names = value.split(',').map(name => name.trim());
  if (names.includes('*')) return null;
  return names.map(name => {
    if (!name) throw badRequest("Parsing OData Select and Expand failed: Term '' is not valid in a $select or $expand expression.");
    const found = properties.find(property => property.toLowerCase() === name.toLowerCase());
    if (!found) throw badRequest(`Parsing OData Select and Expand failed: Could not find a property named '${name}' on type '${type}'.`);
    return found;
  });
}

export function readNumber(options: Map<string, string>, name: '$top' | '$skip', least: number): number | null {
  const value = options.get(name);
  if (value === undefined) return null;
  if (!/^\d+$/.test(value) || Number(value) < least) {
    throw badRequest(`Invalid value '${value}' for ${name} query option found. The ${name} query option requires a non-negative integer value.`);
  }
  if (name === '$top' && Number(value) > 1000) {
    throw badRequest(`The query specified in the URI is not valid. The limit of '1000' for Top query has been exceeded. The value from the incoming request is '${value}'.`);
  }
  return Number(value);
}

export interface Comparison { path: string; operator: string; value: string | number | boolean }
export interface Order { path: string; descending: boolean }

/** What can be filtered and sorted on here. Dates are compared as milliseconds. */
const COMPARABLE: Record<string, 'date' | 'boolean' | 'string'> = {
  receivedDateTime: 'date', sentDateTime: 'date', createdDateTime: 'date', lastModifiedDateTime: 'date',
  isRead: 'boolean', isDraft: 'boolean', hasAttachments: 'boolean',
  subject: 'string', importance: 'string', conversationId: 'string', internetMessageId: 'string', inferenceClassification: 'string',
  'from/emailAddress/address': 'string', 'from/emailAddress/name': 'string',
  'sender/emailAddress/address': 'string', 'sender/emailAddress/name': 'string',
};
const OPERATORS: Record<string, string> = {
  eq: 'Equal', ne: 'NotEqual', gt: 'GreaterThan', ge: 'GreaterThanOrEqual', lt: 'LessThan', le: 'LessThanOrEqual',
};

function comparablePath(name: string): string {
  const found = Object.keys(COMPARABLE).find(path => path.toLowerCase() === name.toLowerCase());
  if (found) return found;
  const first = name.split('/')[0]!.toLowerCase();
  if (MESSAGE_PROPERTIES.some(property => property.toLowerCase() === first)) throw notCovered(`filtering or sorting on ${name}`);
  throw badRequest(`Could not find a property named '${name}' on type 'microsoft.graph.message'.`);
}

/** Comparisons joined by `and`, in small letters as documented. The real one knows more, which is "not covered" here and not a mistake. */
export function readFilter(value: string): Comparison[] {
  const pattern = /\s*([A-Za-z][A-Za-z/]*)\s+(eq|ne|gt|ge|lt|le)\s+('(?:[^']|'')*'|[^\s()']+)(\s+and\s+|\s*$)/y;
  const comparisons: Comparison[] = [];
  let more = true;
  while (more) {
    const start = pattern.lastIndex;
    const found = pattern.exec(value);
    if (!found) {
      if (/\b(or|not|in|has|startswith|endswith|contains|any|all)\b|[()]/.test(value.slice(start))) throw notCovered(`$filter=${value}`);
      throw badRequest(`Invalid filter clause: Syntax error at position ${start} in '${value}'.`);
    }
    const [, name, operator, literal, end] = found as unknown as [string, string, string, string, string];
    const path = comparablePath(name);
    const type = COMPARABLE[path];
    const isText = literal.startsWith("'");
    const mismatch = (literalType: string, propertyType: string) =>
      badRequest(`Invalid filter clause: A binary operator with incompatible types was detected. Found operand types '${propertyType}' and '${literalType}' for operator kind '${OPERATORS[operator]}'.`);
    let parsed: string | number | boolean;
    if (type === 'date') {
      if (isText) throw mismatch('Edm.String', 'Edm.DateTimeOffset');
      if (!/^\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d(\.\d{1,7})?)?(Z|[+-]\d\d:\d\d))?$/i.test(literal) || Number.isNaN(Date.parse(literal))) {
        throw badRequest(`Invalid filter clause: Unrecognized 'Edm.DateTimeOffset' literal '${literal}' in '${value}'.`);
      }
      parsed = Date.parse(literal);
    } else if (type === 'boolean') {
      if (literal !== 'true' && literal !== 'false') throw mismatch(isText ? 'Edm.String' : 'Edm.Int32', 'Edm.Boolean');
      parsed = literal === 'true';
    } else {
      if (!isText) throw mismatch('Edm.Int32', 'Edm.String');
      parsed = literal.slice(1, -1).replace(/''/g, "'").toLowerCase();
    }
    comparisons.push({ path, operator, value: parsed });
    more = end.trim() !== '';
  }
  return comparisons;
}

export function readOrder(value: string): Order[] {
  return value.split(',').map(part => {
    const found = /^\s*([A-Za-z][A-Za-z/]*)(?:\s+(asc|desc))?\s*$/.exec(part);
    if (!found) throw badRequest(`Invalid orderby clause: Syntax error in '${value}'.`);
    return { path: comparablePath(found[1]!), descending: found[2] === 'desc' };
  });
}

type Json = Record<string, any>;

function comparableValue(item: Json, path: string): string | number | boolean {
  const value = path.split('/').reduce<any>((inside, name) => inside?.[name], item);
  if (COMPARABLE[path] === 'date') return Date.parse(value);
  return typeof value === 'string' ? value.toLowerCase() : (value ?? '');
}

export function matches(item: Json, comparisons: Comparison[]): boolean {
  return comparisons.every(({ path, operator, value }) => {
    const mine = comparableValue(item, path);
    switch (operator) {
      case 'eq': return mine === value;
      case 'ne': return mine !== value;
      case 'gt': return mine > value;
      case 'ge': return mine >= value;
      case 'lt': return mine < value;
      default: return mine <= value;
    }
  });
}

export function compare(a: Json, b: Json, order: Order[]): number {
  for (const { path, descending } of order) {
    const [one, two] = [comparableValue(a, path), comparableValue(b, path)];
    if (one !== two) return (one < two ? -1 : 1) * (descending ? -1 : 1);
  }
  return 0;
}

export interface Preferences { immutableIds: boolean; body: 'html' | 'text' | null; pageSize: number | null; minimal: boolean }

/** Only the documented spellings count. Anything else is ignored, which is what Prefer means. */
export function readPrefer(header: string | undefined): Preferences {
  const value = header ?? '';
  const body = /(?:^|[\s,;])outlook\.body-content-type="(html|text)"/i.exec(value)?.[1];
  const size = /(?:^|[\s,;])odata\.maxpagesize=(\d+)/i.exec(value)?.[1];
  return {
    immutableIds: /(?:^|[\s,;])IdType="ImmutableId"/i.test(value),
    body: body ? (body.toLowerCase() as 'html' | 'text') : null,
    pageSize: size && Number(size) > 0 ? Math.min(Number(size), 1000) : null,
    minimal: /(?:^|[\s,;])return=minimal\b/i.test(value),
  };
}
