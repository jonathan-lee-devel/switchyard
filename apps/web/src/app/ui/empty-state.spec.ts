import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DOCS_URL } from '../links';
import { EmptyState } from './empty-state';

@Component({
  imports: [EmptyState],
  template: `<app-empty-state heading="No flags yet" actionLabel="New flag"
    >Make one.</app-empty-state
  >`,
})
class Host {}

@Component({
  imports: [EmptyState],
  template: `<app-empty-state
    heading="No flags yet"
    actionLabel="New flag"
    [actionReady]="true"
    (action)="clicks = clicks + 1"
  />`,
})
class ReadyHost {
  clicks = 0;
}

describe('EmptyState', () => {
  it('shows its heading and text, with the action disabled until it exists', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    const action = host.querySelector('button');

    expect(host.querySelector('h2')?.textContent).toBe('No flags yet');
    expect(host.textContent).toContain('Make one.');
    expect(action?.textContent?.trim()).toBe('+ New flag');
    expect(action?.disabled).toBe(true);
    expect(host.querySelector(`#${action?.getAttribute('aria-describedby')}`)?.textContent).toBe(
      'Coming soon',
    );
    expect(host.querySelector('a')?.getAttribute('href')).toBe(DOCS_URL);
  });

  it('enables the action once the section can take it', async () => {
    const fixture = TestBed.createComponent(ReadyHost);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    const action = host.querySelector('button');

    action?.click();

    expect(action?.disabled).toBe(false);
    expect(host.textContent).not.toContain('Coming soon');
    expect(fixture.componentInstance.clicks).toBe(1);
  });
});
