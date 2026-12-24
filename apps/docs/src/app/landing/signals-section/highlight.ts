const TOKEN_KINDS = ['plain', 'comment', 'string', 'keyword', 'decorator', 'call'] as const;

export type TokenKind = (typeof TOKEN_KINDS)[number];

function isTokenKind(value: string): value is TokenKind {
  return (TOKEN_KINDS as readonly string[]).includes(value);
}

export interface Token {
  readonly kind: TokenKind;
  readonly text: string;
}

export type CodeLine = readonly Token[];

const KEYWORDS = [
  'import',
  'from',
  'export',
  'class',
  'const',
  'readonly',
  'private',
  'this',
  'declare',
  'module',
  'interface',
  'async',
  'await',
];
const CALLS = [
  'inject',
  'flag',
  'variant',
  'computed',
  'evaluation',
  'identify',
  'whenReady',
  'provideSwitchyard',
  'provideSwitchyardTesting',
  'configureTestingModule',
  'set',
  'remove',
  'setStatus',
];

// Alternation order matters: comments and strings win over keywords inside them.
const TOKEN_PATTERN = new RegExp(
  [
    String.raw`(?<comment>\/\/[^\n]*)`,
    String.raw`(?<string>'[^'\n]*'|` + '`[^`]*`)',
    String.raw`(?<decorator>@[A-Z]\w*)`,
    String.raw`(?<keyword>\b(?:${KEYWORDS.join('|')})\b)`,
    String.raw`(?<call>\b(?:${CALLS.join('|')})(?=\())`,
  ].join('|'),
  'g',
);

/**
 * A deliberately small TypeScript highlighter for the site's fixed code samples; styles.scss
 * colours each kind. Returns one token list per line; multi-line strings are split.
 */
export function highlight(code: string): CodeLine[] {
  const tokens: Token[] = [];
  let cursor = 0;

  for (const match of code.matchAll(TOKEN_PATTERN)) {
    if (match.index > cursor) {
      tokens.push({ kind: 'plain', text: code.slice(cursor, match.index) });
    }
    // The named group that matched is the token's kind.
    const group = Object.entries(match.groups ?? {}).find(([, text]) => text !== undefined)?.[0];
    tokens.push({ kind: group && isTokenKind(group) ? group : 'plain', text: match[0] });
    cursor = match.index + match[0].length;
  }
  if (cursor < code.length) {
    tokens.push({ kind: 'plain', text: code.slice(cursor) });
  }

  const lines: Token[][] = [[]];
  for (const token of tokens) {
    token.text.split('\n').forEach((text, i) => {
      if (i > 0) {
        lines.push([]);
      }
      if (text) {
        lines[lines.length - 1].push({ kind: token.kind, text });
      }
    });
  }
  return lines;
}

/** Highlights an .env file: its comments, and each variable's value as a string. */
export function highlightEnv(code: string): CodeLine[] {
  return code.split('\n').map((line): CodeLine => {
    if (line.startsWith('#')) {
      return [{ kind: 'comment', text: line }];
    }
    const value = line.indexOf('=') + 1;
    const tokens: Token[] = [
      { kind: 'plain', text: line.slice(0, value) },
      { kind: 'string', text: line.slice(value) },
    ];
    return tokens.filter((token) => token.text !== '');
  });
}
