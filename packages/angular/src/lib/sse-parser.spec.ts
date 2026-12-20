import { type ServerSentEvent, SseParser } from './sse-parser';

/** The events `chunks` make, fed one after another. */
function parse(...chunks: string[]): ServerSentEvent[] {
  const events: ServerSentEvent[] = [];
  const parser = new SseParser((event) => events.push(event));
  for (const chunk of chunks) {
    parser.feed(chunk);
  }
  return events;
}

describe('SseParser', () => {
  it('reads named events', () => {
    expect(parse('event: flag\ndata: {"key":"a"}\n\nevent: flag-removed\ndata: {}\n\n')).toEqual([
      { event: 'flag', data: '{"key":"a"}' },
      { event: 'flag-removed', data: '{}' },
    ]);
  });

  it('calls an event without a name a message', () => {
    expect(parse('data: hi\n\n')).toEqual([{ event: 'message', data: 'hi' }]);
  });

  it('joins data lines with newlines', () => {
    expect(parse('data: one\ndata: two\n\n')).toEqual([{ event: 'message', data: 'one\ntwo' }]);
  });

  it('waits for the blank line that ends an event', () => {
    expect(parse('event: flag\ndata: {}\n')).toEqual([]);
  });

  it('reads events split anywhere across chunks', () => {
    const text = 'event: snapshot\ndata: {"flags":[]}\n\n';
    for (let at = 1; at < text.length; at++) {
      expect(parse(text.slice(0, at), text.slice(at))).toEqual([
        { event: 'snapshot', data: '{"flags":[]}' },
      ]);
    }
  });

  it('accepts CRLF and CR line endings, including CRLF split across chunks', () => {
    expect(parse('data: a\r\n\r\ndata: b\r\rdata: c\r', '\n\r\n')).toEqual([
      { event: 'message', data: 'a' },
      { event: 'message', data: 'b' },
      { event: 'message', data: 'c' },
    ]);
  });

  it('skips comments, which servers send as heartbeats', () => {
    expect(parse(':\n\n: keep-alive\n\ndata: x\n\n')).toEqual([{ event: 'message', data: 'x' }]);
  });

  it('drops a byte order mark at the start', () => {
    expect(parse('\uFEFFdata: x\n\n')).toEqual([{ event: 'message', data: 'x' }]);
  });

  it('strips one space after the colon, and keeps the rest', () => {
    expect(parse('data:x\n\ndata:  y\n\n')).toEqual([
      { event: 'message', data: 'x' },
      { event: 'message', data: ' y' },
    ]);
  });

  it('ignores an event with no data, and fields it does not use', () => {
    expect(parse('event: flag\n\nid: 7\nretry: 1000\nfoo: bar\ndata: x\n\n')).toEqual([
      { event: 'message', data: 'x' },
    ]);
  });

  it('forgets the event name once dispatched', () => {
    expect(parse('event: flag\ndata: 1\n\ndata: 2\n\n')).toEqual([
      { event: 'flag', data: '1' },
      { event: 'message', data: '2' },
    ]);
  });
});
