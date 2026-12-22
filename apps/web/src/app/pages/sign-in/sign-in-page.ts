import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HealthStatus } from '@jdevel/switchyard-common';
import { safeReturnUrl, AuthService } from '../../auth/auth.service';
import { describeError } from '../../flags/flags-store';
import { formatUptime } from '../../health/format-uptime';
import { InstanceHealthService } from '../../health/instance-health';
import { DOCS_URL } from '../../links';
import { Field } from '../../ui/field';
import { PixelAlien } from '../../ui/pixel-alien';

/**
 * The page signed-out visitors land on: email and password for the admin account,
 * then back to the page they asked for (`?next=`), or the project they were last in.
 */
@Component({
  selector: 'app-sign-in-page',
  imports: [FormsModule, Field, PixelAlien],
  templateUrl: './sign-in-page.html',
  styleUrl: './sign-in-page.scss',
})
export class SignInPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly docsUrl = DOCS_URL;
  protected readonly health = inject(InstanceHealthService).state;

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly showPassword = signal(false);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly healthClass = computed(() => {
    const health = this.health();
    if (health.kind === 'loading') {
      return 'text-accent';
    }
    if (health.kind === 'unreachable' || health.status === HealthStatus.Down) {
      return 'text-danger';
    }
    return health.status === HealthStatus.Ok ? 'text-primary' : 'text-accent';
  });

  protected readonly healthText = computed(() => {
    const health = this.health();
    if (health.kind === 'loading') {
      return 'Checking API…';
    }
    return health.kind === 'unreachable' ? 'API unreachable' : `API ${health.status}`;
  });

  protected readonly uptime = computed(() => {
    const health = this.health();
    return health.kind === 'up' ? formatUptime(health.uptimeSeconds) : null;
  });

  protected togglePassword(): void {
    this.showPassword.update((shown) => !shown);
  }

  protected async signIn(): Promise<void> {
    if (this.submitting()) {
      return;
    }
    const email = this.email().trim();
    if (!email || !this.password()) {
      this.error.set('Enter your email and password.');
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    try {
      await this.auth.signIn(email, this.password());
      await this.router.navigateByUrl(safeReturnUrl(this.route.snapshot.queryParamMap.get('next')));
    } catch (error) {
      this.error.set(describeError(error));
    } finally {
      this.submitting.set(false);
    }
  }
}
