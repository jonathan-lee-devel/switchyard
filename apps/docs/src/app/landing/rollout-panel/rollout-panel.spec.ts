import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { RolloutPanel } from './rollout-panel';

function text(fixture: ComponentFixture<RolloutPanel>, selector: string): string {
  return fixture.nativeElement.querySelector(selector)?.textContent?.trim() ?? '';
}

function filledBlocks(fixture: ComponentFixture<RolloutPanel>): number {
  return fixture.nativeElement.querySelectorAll('.block--on').length;
}

describe('RolloutPanel', () => {
  let fixture: ComponentFixture<RolloutPanel>;
  let killSwitch: HTMLButtonElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(RolloutPanel);
    await fixture.whenStable();
    killSwitch = fixture.nativeElement.querySelector('.kill-switch');
  });

  it('shows the rollout live, with staff and beta fully on and 40% of everyone', () => {
    expect(text(fixture, '.panel__status')).toBe('Live · SSE');
    expect(text(fixture, '.rollout__meter [aria-live]')).toBe('40%');
    // 5 staff + 5 beta + 2 of 5 for everyone.
    expect(filledBlocks(fixture)).toBe(12);
    expect(killSwitch.getAttribute('aria-pressed')).toBe('false');
  });

  it('turns every audience off when the kill switch is hit', async () => {
    killSwitch.click();
    await fixture.whenStable();

    expect(text(fixture, '.panel__status')).toBe('Killed');
    expect(text(fixture, '.rollout__meter [aria-live]')).toBe('0%');
    expect(filledBlocks(fixture)).toBe(0);
    expect(killSwitch.getAttribute('aria-pressed')).toBe('true');
    expect(killSwitch.textContent?.trim()).toBe('Resume');
  });

  it('restores the rollout when it is resumed', async () => {
    killSwitch.click();
    await fixture.whenStable();
    killSwitch.click();
    await fixture.whenStable();

    expect(text(fixture, '.rollout__meter [aria-live]')).toBe('40%');
    expect(filledBlocks(fixture)).toBe(12);
  });
});
