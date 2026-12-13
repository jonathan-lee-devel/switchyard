import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { GameScreen } from './game-screen';

function text(fixture: ComponentFixture<GameScreen>, selector: string): string {
  return fixture.nativeElement.querySelector(selector)?.textContent?.trim() ?? '';
}

function litAliens(fixture: ComponentFixture<GameScreen>): number {
  return fixture.nativeElement.querySelectorAll('.alien:not(.alien--dim)').length;
}

describe('GameScreen', () => {
  let fixture: ComponentFixture<GameScreen>;
  let killSwitch: HTMLButtonElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(GameScreen);
    await fixture.whenStable();
    killSwitch = fixture.nativeElement.querySelector('.kill-switch');
  });

  it('shows the rollout live, with staff and beta fully lit and 40% of everyone', () => {
    expect(text(fixture, '.screen__status')).toBe('LIVE · SSE');
    expect(text(fixture, '.rollout__meter [aria-live]')).toBe('40%');
    // 5 staff + 5 beta + 2 of 5 for everyone.
    expect(litAliens(fixture)).toBe(12);
    expect(killSwitch.getAttribute('aria-pressed')).toBe('false');
  });

  it('turns every audience off when the kill switch is hit', async () => {
    killSwitch.click();
    await fixture.whenStable();

    expect(text(fixture, '.screen__status')).toBe('KILLED');
    expect(text(fixture, '.rollout__meter [aria-live]')).toBe('0%');
    expect(litAliens(fixture)).toBe(0);
    expect(killSwitch.getAttribute('aria-pressed')).toBe('true');
    expect(killSwitch.textContent).toContain('RESUME ROLLOUT');
  });

  it('restores the rollout when it is resumed', async () => {
    killSwitch.click();
    await fixture.whenStable();
    killSwitch.click();
    await fixture.whenStable();

    expect(text(fixture, '.rollout__meter [aria-live]')).toBe('40%');
    expect(litAliens(fixture)).toBe(12);
  });
});
