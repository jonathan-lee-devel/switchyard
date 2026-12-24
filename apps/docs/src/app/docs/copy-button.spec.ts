import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { CopyButton } from './copy-button';

describe('CopyButton', () => {
  let fixture: ComponentFixture<CopyButton>;
  let button: HTMLButtonElement;
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    writeText.mockReset().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    fixture = TestBed.createComponent(CopyButton);
    fixture.componentRef.setInput('text', 'npm install');
    fixture.componentRef.setInput('label', 'Copy the install command');
    fixture.detectChanges();
    button = fixture.nativeElement.querySelector('button');
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  /** Clicks, then lets the clipboard's promise settle. */
  async function click(): Promise<void> {
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
  }

  const label = () => button.textContent?.trim();
  const status = () => fixture.nativeElement.querySelector('[role=status]').textContent;

  it('copies its text and says so for two seconds', async () => {
    expect(label()).toBe('Copy');
    expect(button.getAttribute('aria-label')).toBe('Copy the install command');

    await click();

    expect(writeText).toHaveBeenCalledExactlyOnceWith('npm install');
    expect(label()).toBe('Copied');
    expect(status()).toBe('Copied');

    await vi.advanceTimersByTimeAsync(2000);
    fixture.detectChanges();

    expect(label()).toBe('Copy');
    expect(status()).toBe('');
  });

  it("doesn't claim to have copied when the browser refuses", async () => {
    writeText.mockRejectedValue(new Error('denied'));

    await click();

    expect(label()).toBe('Copy');
    expect(status()).toBe('');
  });
});
