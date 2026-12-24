import { TestBed } from '@angular/core/testing';
import { Terminal } from './terminal';

describe('Terminal', () => {
  it('prompts for each command, but not for a line that continues one', async () => {
    const fixture = TestBed.createComponent(Terminal);
    fixture.componentRef.setInput('command', 'git pull\ndocker compose \\\n    up -d');
    fixture.componentRef.setInput('label', 'Copy the commands');
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;

    const lines = [...host.querySelectorAll('.terminal__line')].map((line) => line.textContent);

    expect(lines).toEqual(['$ git pull', '$ docker compose \\', '    up -d']);
    expect(host.querySelector('button')?.getAttribute('aria-label')).toBe('Copy the commands');
  });
});
