import { TestBed } from '@angular/core/testing';
import { PixelSprite } from './pixel-sprite';
import { spriteGeometry } from './sprites';

describe('spriteGeometry', () => {
  it('merges horizontal runs of lit pixels into one rectangle each', () => {
    const geometry = spriteGeometry(['XX.X', '.XX.'], 2);

    expect(geometry).toEqual({
      width: 8,
      height: 4,
      path: 'M0 0h4v2h-4zM6 0h2v2h-2zM2 2h4v2h-4z',
    });
  });

  it('sizes the sprite by its widest row', () => {
    expect(spriteGeometry(['X', 'XXX'], 3)).toMatchObject({ width: 9, height: 6 });
  });
});

describe('PixelSprite', () => {
  it('renders the named sprite at the requested pixel size, hidden from assistive tech', async () => {
    const fixture = TestBed.createComponent(PixelSprite);
    fixture.componentRef.setInput('name', 'cursor');
    fixture.componentRef.setInput('pixel', 3);
    await fixture.whenStable();

    const host: HTMLElement = fixture.nativeElement;
    const svg = host.querySelector('svg');

    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('width')).toBe('12');
    expect(svg?.getAttribute('height')).toBe('21');
    expect(host.querySelector('path')?.getAttribute('d')).toMatch(/^M0 0h3v3h-3z/);
  });
});
