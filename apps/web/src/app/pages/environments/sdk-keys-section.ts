import {
  Component,
  DOCUMENT,
  DestroyRef,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { type EnvironmentDto, SDK_STREAM_PATH, type SdkKeyDto } from '@jdevel/switchyard-common';
import { CLOCK } from '../../clock';
import { FlagsStore } from '../../flags/flags-store';
import { describeLastUsed, formatCreated, keyPrefix } from '../../sdk-keys/sdk-key-format';
import { SdkKeysStore } from '../../sdk-keys/sdk-keys-store';
import { EnvironmentSwitcher } from '../../ui/environment-switcher';
import { NewSdkKeyDialog } from './new-sdk-key-dialog';
import { RevokeSdkKeyDialog } from './revoke-sdk-key-dialog';

type OpenDialog = { readonly kind: 'new' } | { readonly kind: 'revoke'; readonly id: string };

/** How long "Copied" shows on a key's copy button. */
const COPIED_MS = 2000;

/** Stands in for a key's secret until it is shown. */
const HIDDEN_SECRET = '•'.repeat(12);

/**
 * The Environments page's SDK keys: tabs for each environment with its count, then the
 * selected one's keys, masked until shown, with copy and revoke. Opens the dialogs that
 * create and revoke keys.
 */
@Component({
  selector: 'app-sdk-keys-section',
  imports: [EnvironmentSwitcher, NewSdkKeyDialog, RevokeSdkKeyDialog],
  templateUrl: './sdk-keys-section.html',
  styleUrl: './sdk-keys-section.scss',
})
export class SdkKeysSection {
  protected readonly store = inject(FlagsStore);
  protected readonly keysStore = inject(SdkKeysStore);
  private readonly now = inject(CLOCK);
  private readonly document = inject(DOCUMENT);

  protected readonly streamPath = SDK_STREAM_PATH;

  /** The environment whose keys show: production first, as on the flags page. */
  protected readonly environmentKey = linkedSignal(() => {
    const environments = this.store.environments();
    return (environments.find((env) => env.production) ?? environments[0])?.key ?? '';
  });

  protected readonly environment = computed((): EnvironmentDto | undefined =>
    this.store.environments().find((env) => env.key === this.environmentKey()),
  );

  protected readonly counts = computed(() =>
    Object.fromEntries(
      Object.entries(this.keysStore.byEnvironment()).map(([env, keys]) => [env, keys.length]),
    ),
  );

  /** Keys shown in full, by id. The rest show only their public part. */
  private readonly shown = signal<ReadonlySet<string>>(new Set());
  /** The key just copied, if any. */
  protected readonly copied = signal<string | null>(null);
  private copiedTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly rows = computed(() => {
    const now = this.now();
    const shown = this.shown();
    return this.keysStore.keysIn(this.environmentKey()).map((key) => ({
      key,
      shown: shown.has(key.id),
      prefix: keyPrefix(key.key),
      dots: HIDDEN_SECRET,
      created: formatCreated(key.createdAt),
      lastUsed: describeLastUsed(key.lastUsedAt, now),
    }));
  });

  protected readonly dialog = signal<OpenDialog | null>(null);

  protected readonly revoking = computed(() => {
    const dialog = this.dialog();
    if (dialog?.kind !== 'revoke') {
      return undefined;
    }
    const key = this.keysStore
      .keysIn(this.environmentKey())
      .find((candidate) => candidate.id === dialog.id);
    const environment = this.environment();
    return key && environment ? { key, environment } : undefined;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.copiedTimer));
  }

  protected openNew(): void {
    this.dialog.set({ kind: 'new' });
  }

  protected openRevoke(key: SdkKeyDto): void {
    this.dialog.set({ kind: 'revoke', id: key.id });
  }

  protected closeDialog(): void {
    this.dialog.set(null);
  }

  protected toggleShown(key: SdkKeyDto): void {
    this.shown.update((shown) => {
      const next = new Set(shown);
      if (!next.delete(key.id)) {
        next.add(key.id);
      }
      return next;
    });
  }

  /** Copies the whole key, shown or not. */
  protected async copy(key: SdkKeyDto): Promise<void> {
    try {
      await this.document.defaultView?.navigator.clipboard.writeText(key.key);
    } catch {
      // Without clipboard access, Show puts the key on screen to copy by hand.
      return;
    }
    this.copied.set(key.id);
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this.copied.set(null), COPIED_MS);
  }
}
