import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Modal } from './modal';

@Component({
  imports: [Modal],
  template: `
    <button id="opener" type="button" (click)="open.set(true)">Open</button>
    @if (open()) {
      <app-modal heading="New flag" (dismissed)="dismiss()" (submitted)="submits = submits + 1">
        <span modalSubtitle>Subtitle</span>
        <input id="first" />
        <input id="named" autofocus />
        <span modalHint>Hint</span>
        <button modalActions id="save" type="submit">Save</button>
      </app-modal>
    }
  `,
})
class Host {
  readonly open = signal(false);
  dismissals = 0;
  submits = 0;

  dismiss(): void {
    this.dismissals++;
    this.open.set(false);
  }
}

describe('Modal', () => {
  let fixture: ComponentFixture<Host>;
  let host: HTMLElement;

  async function openModal(): Promise<void> {
    const opener = host.querySelector<HTMLButtonElement>('#opener');
    opener?.focus();
    opener?.click();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.nativeElement;
    document.body.append(host);
    await fixture.whenStable();
  });

  afterEach(() => host.remove());

  it('is a labelled modal dialog with its slots filled', async () => {
    await openModal();
    const dialog = host.querySelector('[role="dialog"]');

    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(host.querySelector(`#${dialog?.getAttribute('aria-labelledby')}`)?.textContent).toBe(
      'New flag',
    );
    expect(host.querySelector('.modal__subtitle')?.textContent).toBe('Subtitle');
    expect(host.querySelector('.modal__hint')?.textContent).toBe('Hint');
  });

  it('focuses the autofocus control, and gives focus back when it closes', async () => {
    await openModal();
    expect(document.activeElement?.id).toBe('named');

    host.querySelector<HTMLButtonElement>('button[aria-label="Close"]')?.click();
    await fixture.whenStable();

    expect(host.querySelector('app-modal')).toBeNull();
    expect(document.activeElement?.id).toBe('opener');
  });

  it('is dismissed by Escape and by the scrim', async () => {
    await openModal();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    await openModal();
    host.querySelector<HTMLElement>('.modal__scrim')?.click();
    await fixture.whenStable();

    expect(fixture.componentInstance.dismissals).toBe(2);
  });

  it('submits from a submit button without reloading the page', async () => {
    await openModal();
    const submit = new SubmitEvent('submit', { cancelable: true });

    host.querySelector('form')?.dispatchEvent(submit);

    expect(submit.defaultPrevented).toBe(true);
    expect(fixture.componentInstance.submits).toBe(1);
  });

  it('keeps Tab inside the dialog', async () => {
    await openModal();
    const save = host.querySelector<HTMLButtonElement>('#save');
    save?.focus();

    save?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));

    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close');
  });
});
