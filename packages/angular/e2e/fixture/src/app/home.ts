import { Component, inject } from '@angular/core';
import { Switchyard } from '@jdevel/switchyard-angular-client-sdk';

@Component({
  selector: 'app-home',
  template: `
    <p id="dark-mode">Dark mode: {{ darkMode() ? 'on' : 'off' }}</p>
    <p id="cta">CTA: {{ cta() }}</p>
    <p id="ready">Ready: {{ ready() }}</p>
  `,
})
export class Home {
  private readonly sy = inject(Switchyard);
  protected readonly darkMode = this.sy.flag('dark-mode');
  protected readonly cta = this.sy.variant('cta-copy', 'control');
  protected readonly ready = this.sy.ready;
}
