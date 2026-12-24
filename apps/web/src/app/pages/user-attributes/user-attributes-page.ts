import { Component, computed, inject, signal } from '@angular/core';
import { FlagsStore, type LoadStatus } from '../../flags/flags-store';
import { CurrentProject } from '../../projects/current-project';
import { ProjectsStore } from '../../projects/projects-store';
import { EmptyState } from '../../ui/empty-state';
import { PageHeader } from '../../ui/page-header';
import { attributeUsers, describeKinds, flagCount } from '../../user-attributes/attribute-usage';
import { UserAttributesStore } from '../../user-attributes/user-attributes-store';
import { DeleteUserAttributeDialog } from './delete-user-attribute-dialog';
import { UserAttributeDialog } from './user-attribute-dialog';

type OpenDialog =
  { readonly kind: 'new' } | { readonly kind: 'edit' | 'delete'; readonly name: string };

/**
 * Lists what the project's app knows about its users, which is all its flags can target
 * and bucket by, with the flags that use each.
 */
@Component({
  selector: 'app-user-attributes-page',
  imports: [PageHeader, EmptyState, UserAttributeDialog, DeleteUserAttributeDialog],
  templateUrl: './user-attributes-page.html',
  styleUrl: './user-attributes-page.scss',
  host: { class: 'page' },
})
export class UserAttributesPage {
  protected readonly store = inject(UserAttributesStore);
  private readonly flagsStore = inject(FlagsStore);
  private readonly projects = inject(ProjectsStore);
  private readonly projectKey = inject(CurrentProject).key;

  protected readonly dialog = signal<OpenDialog | null>(null);

  protected readonly description = computed(() => {
    const project = this.projects.current()?.name ?? this.projectKey() ?? 'this project';
    return `What your app tells Switchyard about each user, from their JWT claims or profile. Flags in ${project} can only target the attributes listed here.`;
  });

  /** The page needs the flags too, to say what uses each attribute. */
  protected readonly status = computed((): LoadStatus => {
    const attributes = this.store.status();
    return attributes === 'ready' ? this.flagsStore.status() : attributes;
  });
  protected readonly loadError = computed(
    () => this.store.loadError() ?? this.flagsStore.loadError(),
  );

  protected readonly rows = computed(() =>
    this.store.attributes().map((attribute) => {
      const users = attributeUsers(
        attribute.name,
        this.flagsStore.flags(),
        this.flagsStore.environments(),
      );
      return { attribute, users, count: flagCount(users.length), kinds: describeKinds(users) };
    }),
  );

  /** The row whose dialog is open. */
  protected readonly openRow = computed(() => {
    const dialog = this.dialog();
    return dialog && dialog.kind !== 'new'
      ? this.rows().find((row) => row.attribute.name === dialog.name)
      : undefined;
  });

  protected reload(): void {
    this.store.reload();
    this.flagsStore.reload();
  }

  protected closeDialog(): void {
    this.dialog.set(null);
  }
}
