import { Component, computed, inject, resource } from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucidePalmtree } from '@lucide/angular';

import { injectChange } from '@/core/change';
import { FormatsService } from '@/core/formats.service';
import { RotaApi, type TimeOffOf } from '@/core/rota.api';
import { ToastService } from '@/core/toast.service';
import { LoadFailed } from '@/shared/load-failed';
import { PageHeader } from '@/shared/page-header';
import { AppBadge, AppButton, AppEmpty, AppSkeleton } from '@/ui';

@Component({
  selector: 'app-leave',
  imports: [AppBadge, AppButton, AppEmpty, AppSkeleton, LoadFailed, LucidePalmtree, PageHeader, TranslocoDirective],
  template: `
    <div *transloco="let t" class="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <app-page-header [title]="t('nav.leave')" [text]="t('leave.text')" />
      @if (leave.error()) {
        <app-load-failed (again)="leave.reload()" />
      } @else if (!leave.hasValue()) {
        <app-skeleton class="h-48 rounded-lg" />
      } @else if (!leave.value().length) {
        <app-empty class="rounded-lg bg-surface" [title]="t('leave.emptyTitle')" [text]="t('leave.emptyText')"
          ><svg lucidePalmtree></svg
        ></app-empty>
      } @else {
        <ul class="flex flex-col gap-3">
          @for (each of sorted(); track each.id) {
            <li
              class="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg p-5"
              [class]="each.status === 'asked' ? 'bg-surface' : 'border border-border'"
            >
              <div class="min-w-0 grow">
                <h2 class="font-semibold text-fg">
                  <bdi>{{ each.person.name }}</bdi>
                </h2>
                <p class="text-fg">
                  {{ formats.date(each.firstDay, 'day') }}
                  @if (each.lastDay !== each.firstDay) {
                    – {{ formats.date(each.lastDay, 'day') }}
                  }
                </p>
                @if (each.reason) {
                  <p dir="auto" class="break-words text-fg-muted">{{ each.reason }}</p>
                }
              </div>
              @if (each.status === 'asked') {
                <div class="flex gap-2">
                  <button
                    appButton
                    type="button"
                    variant="outline"
                    [isBusy]="change.isBusy()"
                    (click)="handleAnswer(each, 'refused')"
                  >
                    {{ t('leave.refuse') }}
                  </button>
                  <button appButton type="button" [isBusy]="change.isBusy()" (click)="handleAnswer(each, 'granted')">
                    {{ t('leave.grant') }}
                  </button>
                </div>
              } @else {
                <app-badge [tone]="each.status === 'granted' ? 'success' : 'neutral'">{{
                  t('leave.' + each.status)
                }}</app-badge>
              }
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class Leave {
  private readonly api = inject(RotaApi);
  private readonly toasts = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  protected readonly change = injectChange();
  protected readonly formats = inject(FormatsService);

  protected readonly leave = resource({ loader: () => this.api.leave() });
  protected readonly sorted = computed(() =>
    (this.leave.hasValue() ? this.leave.value() : []).toSorted(
      (a, b) => Number(b.status === 'asked') - Number(a.status === 'asked') || a.firstDay.localeCompare(b.firstDay),
    ),
  );

  protected async handleAnswer({ id, person }: TimeOffOf, status: 'granted' | 'refused'): Promise<void> {
    if (!(await this.change.run(() => this.api.answer(id, status)))) return;
    this.toasts.show(this.transloco.translate(`leave.${status}Done`, { name: person.name }));
    this.leave.reload();
  }
}
