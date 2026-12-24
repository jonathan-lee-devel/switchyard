import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MENU_ITEMS, SiteHeader } from './site-header';

describe('SiteHeader', () => {
  let fixture: ComponentFixture<SiteHeader>;
  let host: HTMLElement;

  const menuButton = () => host.querySelector<HTMLButtonElement>('.menu-button')!;
  const menu = () => host.querySelector<HTMLElement>('[role="dialog"]');
  const menuLinks = () => [...host.querySelectorAll<HTMLAnchorElement>('.menu__item')];
  const selected = () => host.querySelector('.menu__item--selected .menu__label')?.textContent;

  async function openMenu() {
    menuButton().click();
    await fixture.whenStable();
  }

  async function press(key: string, target: EventTarget = menu()!) {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(SiteHeader);
    host = fixture.nativeElement;
    await fixture.whenStable();
    // The menu button is only shown below the desktop breakpoint. jsdom doesn't evaluate media
    // queries and won't focus a display: none element, so show it as a phone would.
    menuButton().style.display = 'flex';
  });

  afterEach(() => {
    document.body.style.overflow = '';
  });

  it('keeps the menu closed until the menu button is pressed', () => {
    expect(menu()).toBeNull();
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
  });

  it('opens a modal menu with every item, focuses the first one and locks scrolling', async () => {
    await openMenu();

    expect(menu()?.getAttribute('aria-modal')).toBe('true');
    expect(menuButton().getAttribute('aria-expanded')).toBe('true');
    expect(
      menuLinks().map((link) =>
        link.querySelector('.menu__label')?.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual(MENU_ITEMS.map((item) => (item.starred ? `★ ${item.label}` : item.label)));
    expect(document.activeElement).toBe(menuLinks()[0]);
    expect(selected()).toContain('Features');
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('moves the selection with the arrow keys, wrapping at both ends', async () => {
    await openMenu();

    await press('ArrowDown');
    expect(selected()).toContain('Self-host');
    expect(document.activeElement).toBe(menuLinks()[1]);

    await press('ArrowUp');
    await press('ArrowUp');
    expect(selected()).toContain('GitHub');
    expect(document.activeElement).toBe(menuLinks()[MENU_ITEMS.length - 1]);
  });

  it('closes on Escape, unlocks scrolling and returns focus to the menu button', async () => {
    await openMenu();

    await press('Escape', document);

    expect(menu()).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(menuButton());
  });

  it('ends the menu with a button to the self-hosting docs', async () => {
    await openMenu();

    const button = host.querySelector('.menu__footer .btn');

    expect(button?.textContent?.trim()).toBe('Self-host for free');
    expect(button?.getAttribute('href')).toBe('/docs/self-hosting');
  });

  it('closes when an item is chosen', async () => {
    await openMenu();

    menuLinks()[0].click();
    await fixture.whenStable();

    expect(menu()).toBeNull();
  });

  it('closes from the close button', async () => {
    await openMenu();

    host.querySelector<HTMLButtonElement>('.menu-close')!.click();
    await fixture.whenStable();

    expect(menu()).toBeNull();
  });
});
