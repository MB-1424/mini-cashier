import 'server-only';
import { errorCatalogue, type AppError } from '../errors/catalogue';

// API-7: every non-2xx response is application/problem+json (RFC 9457), built here only.
// ERR-2: it carries the catalogue code and title, never a stack trace, SQL or a secret.

export const noStore = { 'Cache-Control': 'no-store' } as const;

export function problemResponse(error: AppError, requestId: string): Response {
  const entry = errorCatalogue[error.code];
  return Response.json(
    {
      type: 'about:blank',
      title: entry.title,
      status: entry.status,
      code: error.code,
      retryable: entry.retryable,
      requestId,
      ...(error.errors === undefined ? {} : { errors: error.errors }),
    },
    {
      status: entry.status,
      headers: {
        ...noStore,
        'Content-Type': 'application/problem+json',
        'X-Request-Id': requestId,
      },
    },
  );
}

export function jsonResponse(status: number, body: unknown, requestId: string): Response {
  return Response.json(body, { status, headers: { ...noStore, 'X-Request-Id': requestId } });
}

export function emptyResponse(requestId: string): Response {
  return new Response(null, { status: 204, headers: { ...noStore, 'X-Request-Id': requestId } });
}
