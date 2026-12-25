// The way Microsoft Graph says no.
import { randomUUID } from 'node:crypto';

export class GraphError extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers: Record<string, string>;

  constructor(status: number, code: string, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

export const badRequest = (message: string, code = 'BadRequest') => new GraphError(400, code, message);

/** For things the real Graph can do and this stand-in cannot. Never a sign of a mistake in the app. */
export const notCovered = (what: string) =>
  new GraphError(501, 'NotInThePretendMicrosoft', `The pretend Microsoft does not do this yet, the real one does: ${what}`);

export function errorBody(error: GraphError, clientRequestId?: string) {
  const requestId = randomUUID();
  return {
    error: {
      code: error.code,
      message: error.message,
      innerError: {
        date: new Date().toISOString().slice(0, 19),
        'request-id': requestId,
        'client-request-id': clientRequestId ?? requestId,
      },
    },
  };
}
