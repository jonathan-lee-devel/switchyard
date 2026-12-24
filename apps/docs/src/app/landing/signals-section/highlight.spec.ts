import { highlight, highlightEnv } from './highlight';

describe('highlight', () => {
  it('tags keywords, strings, SDK calls and plain text on a line', () => {
    expect(highlight("readonly on = this.sy.flag('new-checkout');")).toEqual([
      [
        { kind: 'keyword', text: 'readonly' },
        { kind: 'plain', text: ' on = ' },
        { kind: 'keyword', text: 'this' },
        { kind: 'plain', text: '.sy.' },
        { kind: 'call', text: 'flag' },
        { kind: 'plain', text: '(' },
        { kind: 'string', text: "'new-checkout'" },
        { kind: 'plain', text: ');' },
      ],
    ]);
  });

  it('keeps keywords and quotes inside comments as part of the comment', () => {
    expect(highlight("// Signal<'a' | 'b'> from this flag")).toEqual([
      [{ kind: 'comment', text: "// Signal<'a' | 'b'> from this flag" }],
    ]);
  });

  it('splits a multi-line template literal into one string token per line', () => {
    const lines = highlight('template: `\n  <p />\n`,');

    expect(lines).toEqual([
      [
        { kind: 'plain', text: 'template: ' },
        { kind: 'string', text: '`' },
      ],
      [{ kind: 'string', text: '  <p />' }],
      [
        { kind: 'string', text: '`' },
        { kind: 'plain', text: ',' },
      ],
    ]);
  });

  it('keeps blank lines as empty lines and only tags names that are called', () => {
    const lines = highlight('@Component\n\nflag = inject(X);');

    expect(lines[0]).toEqual([{ kind: 'decorator', text: '@Component' }]);
    expect(lines[1]).toEqual([]);
    expect(lines[2]).toEqual([
      { kind: 'plain', text: 'flag = ' },
      { kind: 'call', text: 'inject' },
      { kind: 'plain', text: '(X);' },
    ]);
  });
});

describe('highlightEnv', () => {
  it("tags comments and variables' values, and leaves words inside them alone", () => {
    expect(highlightEnv("# from: openssl\nADMIN_PASSWORD='a=b'\n\nEMPTY=")).toEqual([
      [{ kind: 'comment', text: '# from: openssl' }],
      [
        { kind: 'plain', text: 'ADMIN_PASSWORD=' },
        { kind: 'string', text: "'a=b'" },
      ],
      [],
      [{ kind: 'plain', text: 'EMPTY=' }],
    ]);
  });
});
