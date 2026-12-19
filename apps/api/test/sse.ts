import type { NestNodeApplication } from '@nestjs/platform-node';

export interface StreamEvent {
  event: string;
  data: unknown;
}

/**
 * Starts the app on a free local port and returns its base URL. Streams need a real
 * socket: `app.inject()` waits for a response to end, and a stream does not.
 */
export async function listenLocally(app: NestNodeApplication): Promise<string> {
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address();
  if (typeof address !== 'object' || address === null) {
    throw new Error('The test server has no port.');
  }
  return `http://127.0.0.1:${address.port}`;
}

/**
 * Reads server-sent events off a fetch response, one at a time. Comments are skipped,
 * and reading past the end of the stream rejects with "The stream ended."
 */
export function eventReader(response: Response): () => Promise<StreamEvent> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  return async function next(): Promise<StreamEvent> {
    const end = buffer.indexOf('\n\n');
    if (end < 0) {
      const { value, done } = await reader.read();
      if (done) {
        throw new Error('The stream ended.');
      }
      buffer += value;
      return next();
    }
    const lines = buffer
      .slice(0, end)
      .split('\n')
      .filter((line) => !line.startsWith(':'));
    buffer = buffer.slice(end + 2);
    if (lines.length === 0) {
      return next();
    }
    const field = (name: string) =>
      lines
        .find((line) => line.startsWith(`${name}:`))
        ?.slice(name.length + 1)
        .trim();
    return { event: field('event') ?? 'message', data: JSON.parse(field('data') ?? 'null') };
  };
}
