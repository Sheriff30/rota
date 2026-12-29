import { Component, computed, inject, resource } from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideLink, LucidePencil, LucidePlus, LucideTrash2, LucideUsers } from '@lucide/angular';

import { injectChange } from '@/core/change';
import { type Person, RotaApi } from '@/core/rota.api';
import { ToastService } from '@/core/toast.service';
import { LoadFailed } from '@/shared/load-failed';
import { PageHeader } from '@/shared/page-header';
import { colourOfRoles } from '@/shared/roles';
import { AppButton, AppEmpty, AppSkeleton, DialogService } from '@/ui';

import { PersonForm } from './person-form';

@Component({
  selector: 'app-people',
  imports: [
    AppButton,
    AppEmpty,
    AppSkeleton,
    LoadFailed,
    LucideLink,
    LucidePencil,
    LucidePlus,
    LucideTrash2,
    LucideUsers,
    PageHeader,
    TranslocoDirective,
  ],
  template: `
    <div *transloco="let t" class="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <app-page-header [title]="t('nav.people')" [text]="t('people.text')">
        <button appButton type="button" (click)="handleForm(null)">
          <svg lucidePlus aria-hidden="true"></svg>
          {{ t('people.add') }}
        </button>
      </app-page-header>
      @if (people.error()) {
        <app-load-failed (again)="people.reload()" />
      } @else if (!people.hasValue()) {
        <app-skeleton class="h-72 rounded-lg" />
      } @else {
        <ul class="flex flex-col gap-2">
          @for (person of people.value(); track person.id) {
            <li class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-surface px-5 py-4">
              <span aria-hidden="true" class="h-9 w-2 rounded-full" [class]="colourOf()(person.role)"></span>
              <span class="min-w-32 grow">
                <bdi class="block truncate font-semibold text-fg">{{ person.name }}</bdi>
                <span class="text-sm text-fg-muted"
                  ><bdi>{{ person.role }}</bdi
                  >, {{ t('people.weekly', { count: person.hours }) }}</span
                >
              </span>
              <span class="flex gap-1">
                <button appButton type="button" variant="outline" (click)="handleLink(person)">
                  <svg lucideLink aria-hidden="true"></svg>
                  {{ t('people.link') }}
                </button>
                <button
                  appButton
                  type="button"
                  variant="ghost"
                  size="icon"
                  [attr.aria-label]="t('people.changeOf', { name: person.name })"
                  (click)="handleForm(person)"
                >
                  <svg lucidePencil aria-hidden="true"></svg>
                </button>
                <button
                  appButton
                  type="button"
                  variant="ghost"
                  size="icon"
                  [attr.aria-label]="t('people.removeOf', { name: person.name })"
                  (click)="handleRemove(person)"
                >
                  <svg lucideTrash2 aria-hidden="true"></svg>
                </button>
              </span>
            </li>
          } @empty {
            <li>
              <app-empty [title]="t('week.noPeople')"><svg lucideUsers></svg></app-empty>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class People {
  private readonly api = inject(RotaApi);
  private readonly dialogs = inject(DialogService);
  private readonly toasts = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly change = injectChange();

  protected readonly people = resource({ loader: () => this.api.people() });
  protected readonly colourOf = computed(() =>
    colourOfRoles((this.people.hasValue() ? this.people.value() : []).map(({ role }) => role)),
  );

  protected handleForm(person: Person | null): void {
    this.dialogs
      .open<boolean, Person | null>(PersonForm, person)
      .closed.subscribe((isSaved) => isSaved && this.people.reload());
  }

  protected async handleLink({ token }: Person): Promise<void> {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/me/${token}`);
      this.toasts.show(this.transloco.translate('people.copied'));
    } catch {
      this.toasts.show(this.transloco.translate('people.notCopied'), 'danger');
    }
  }

  protected handleRemove({ id, name }: Person): void {
    this.dialogs.confirm({
      title: this.transloco.translate('people.removeAsk', { name }),
      text: this.transloco.translate('people.removeText'),
      action: this.transloco.translate('common.delete'),
      onConfirm: async () => {
        if (await this.change.run(() => this.api.removePerson(id))) this.people.reload();
      },
    });
  }
}
