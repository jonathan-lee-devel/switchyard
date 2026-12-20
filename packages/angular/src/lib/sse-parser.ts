/** One server-sent event, as the stream dispatches it. */
export interface ServerSentEvent {
  /** The `event:` field, or `message` when the event has none. */
  readonly event: string;
  /** The `data:` lines, joined by newlines. */
  readonly data: string;
}

/**
 * Reads `text/event-stream` text as it arrives, in chunks that can split anywhere, and
 * calls `dispatch` with each complete event, following the WHATWG parsing rules: lines
 * end with CRLF, LF or CR; `:` starts a comment, which servers send as a heartbeat; a
 * blank line dispatches the event. The `id` and `retry` fields are ignored: on
 * reconnecting, Switchyard sends a fresh snapshot rather than resuming.
 */
export class SseParser {
  private buffer = '';
  private eventType = '';
  private data: string[] = [];
  private started = false;
  /** The last chunk ended with CR, so an LF that opens the next one ends no line. */
  private afterCarriageReturn = false;

  constructor(private readonly dispatch: (event: ServerSentEvent) => void) {}

  feed(chunk: string): void {
    let text = chunk;
    if (!this.started && text.length > 0) {
      this.started = true;
      // A byte order mark may open the stream.
      if (text.startsWith('\uFEFF')) {
        text = text.slice(1);
      }
    }
    if (this.afterCarriageReturn && text.startsWith('\n')) {
      text = text.slice(1);
    }
    this.afterCarriageReturn = false;
    this.buffer += text;

    let start = 0;
    for (let i = 0; i < this.buffer.length; i++) {
      const char = this.buffer[i];
      if (char !== '\n' && char !== '\r') {
        continue;
      }
      this.line(this.buffer.slice(start, i));
      if (char === '\r') {
        if (i + 1 === this.buffer.length) {
          this.afterCarriageReturn = true;
        } else if (this.buffer[i + 1] === '\n') {
          i++;
        }
      }
      start = i + 1;
    }
    this.buffer = this.buffer.slice(start);
  }

  private line(line: string): void {
    if (line === '') {
      this.flush();
      return;
    }
    if (line.startsWith(':')) {
      return;
    }
    const colon = line.indexOf(':');
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) {
      value = value.slice(1);
    }
    if (field === 'event') {
      this.eventType = value;
    } else if (field === 'data') {
      this.data.push(value);
    }
  }

  private flush(): void {
    if (this.data.length > 0) {
      this.dispatch({ event: this.eventType || 'message', data: this.data.join('\n') });
    }
    this.eventType = '';
    this.data = [];
  }
}
