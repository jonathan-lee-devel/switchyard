// Original pixel-art sprites for the Switchyard arcade theme.
// Each row is a string where 'X' is a lit pixel and any other character is empty.

// One grid row per line keeps the pixel art readable, so Prettier leaves this alone.
// prettier-ignore
export const SPRITES = {
  scout: [
    'X.......X',
    '.X.....X.',
    '..XXXXX..',
    '.XX.X.XX.',
    'XXXXXXXXX',
    'X.XXXXX.X',
    'X.X...X.X',
    '...X.X...',
  ],
  jelly: [
    '..XXXX..',
    '.XXXXXX.',
    'XX.XX.XX',
    'XXXXXXXX',
    '.X.XX.X.',
    'X......X',
    '.X....X.',
  ],
  drone: [
    '...XX...',
    '..XXXX..',
    '.XXXXXX.',
    'XX.XX.XX',
    'XXXXXXXX',
    '..X..X..',
    '.X.XX.X.',
    'X.X..X.X',
  ],
  ship: [
    '....X....',
    '...XXX...',
    '...XXX...',
    '.XXXXXXX.',
    'XXXXXXXXX',
    'XXXXXXXXX',
  ],
  bunker: [
    '..XXXXXXXX..',
    '.XXXXXXXXXX.',
    'XXXXXXXXXXXX',
    'XXXXXXXXXXXX',
    'XXXX....XXXX',
    'XXX......XXX',
  ],
  bunkerHit: [
    '..XXX..XXX..',
    '.XXXXXXXXXX.',
    'XXXXX.XXXXXX',
    'XXXXXXXXXXXX',
    'XXXX....XXXX',
    'XXX......XXX',
  ],
  cursor: [
    'X...',
    'XX..',
    'XXX.',
    'XXXX',
    'XXX.',
    'XX..',
    'X...',
  ],
  close: [
    'X.....X',
    '.X...X.',
    '..X.X..',
    '...X...',
    '..X.X..',
    '.X...X.',
    'X.....X',
  ],
} as const satisfies Record<string, readonly string[]>;

export type SpriteName = keyof typeof SPRITES;

export interface SpriteGeometry {
  readonly width: number;
  readonly height: number;
  /** SVG path data with one rectangle per horizontal run of lit pixels. */
  readonly path: string;
}

/** Converts a pixel grid into SVG path data, merging horizontal runs of lit pixels. */
export function spriteGeometry(rows: readonly string[], pixel: number): SpriteGeometry {
  const commands: string[] = [];

  rows.forEach((row, y) => {
    for (const run of row.matchAll(/X+/g)) {
      const x = run.index * pixel;
      const width = run[0].length * pixel;
      commands.push(`M${x} ${y * pixel}h${width}v${pixel}h-${width}z`);
    }
  });

  const columns = Math.max(0, ...rows.map((row) => row.length));
  return { width: columns * pixel, height: rows.length * pixel, path: commands.join('') };
}
