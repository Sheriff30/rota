import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { form, FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';

import { injectChange } from '@/core/change';
import { FormatsService } from '@/core/formats.service';
import { AwayError, BusyError, type OwnPage, type OwnShift, RotaApi, TakenError } from '@/core/rota.api';
import { type Problem, submission } from '@/core/submission';
import { ToastService } from '@/core/toast.service';
import { addDays, hoursOf, mondayOf, toClock, toDay } from '@/core/week';
import { LoadFailed } from '@/shared/load-failed';
import { Logo } from '@/shared/logo';
import { Preferences } from '@/shared/preferences';
import { AppButton, AppEmpty, AppField, AppFormError, AppInput, AppSpinner } from '@/ui';

/** What one person needs: when they work next, what they could take, and a way to ask for time off. */
@Component({
  selector: 'app-me',
  imports: [
    AppButton,
    AppEmpty,
    AppField,
    AppFormError,
    AppInput,
    AppSpinner,
    FormField,
    FormRoot,
    LoadFailed,
    Logo,
    Preferences,
    TranslocoDirective,
  ],
  templateUrl: './me.html',
  host: { class: 'mx-auto flex min-h-dvh w-full max-w-lg flex-col' },
})
export class Me {
  private readonly api = inject(RotaApi);
  private readonly toasts = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  protected readonly change = injectChange();
  protected readonly formats = inject(FormatsService);
  protected readonly clock = toClock;
  protected readonly today = toDay(new Date());

  /** From the address. */
  readonly token = input.required<string>();
  protected readonly found = resource({
    params: () => this.token(),
    loader: async ({ params }) => ({ page: await this.api.own(params) }),
  });
  /** Stays while it is read again. */
  protected readonly page = linkedSignal<{ page: OwnPage | null } | undefined, OwnPage | null | undefined>({
    source: () => (this.found.hasValue() ? this.found.value() : undefined),
    computation: (next, previous) => (next ? next.page : previous?.value),
  });
  protected readonly coming = computed(() => (this.page()?.shifts ?? []).filter(({ day }) => day >= this.today));
  protected readonly next = computed(() => this.coming()[0]);
  protected readonly after = computed(() => this.coming().slice(1));
  protected readonly thisWeek = computed(() => {
    const monday = mondayOf(this.today);
    return hoursOf((this.page()?.shifts ?? []).filter(({ day }) => day >= monday && day < addDays(monday, 7)));
  });

  private readonly leave = signal({ firstDay: addDays(this.today, 7), lastDay: addDays(this.today, 7), reason: '' });
  protected readonly problem = signal<string | undefined>(undefined);
  protected readonly form = form(
    this.leave,
    (path) => {
      required(path.firstDay);
      required(path.lastDay);
      validate(path.lastDay, ({ value, valueOf }) =>
        value() && value() < valueOf(path.firstDay) ? { kind: 'backwards' } : null,
      );
      maxLength(path.reason, 200);
    },
    { submission: submission(this.problem, () => this.handleAsk()) },
  );

  protected async handleTake({ id }: OwnShift): Promise<void> {
    const isDone = await this.change.run(
      () => this.api.take(this.token(), id),
      (error) =>
        error instanceof TakenError
          ? 'me.tooLate'
          : error instanceof BusyError
            ? 'me.busy'
            : error instanceof AwayError
              ? 'me.away'
              : undefined,
    );
    if (isDone) this.toasts.show(this.transloco.translate('me.yours'));
    this.found.reload();
  }

  private async handleAsk(): Promise<Problem> {
    try {
      await this.api.askLeave(this.token(), this.leave());
    } catch {
      return { kind: 'connection' };
    }
    this.form().reset({ ...this.leave(), reason: '' });
    this.toasts.show(this.transloco.translate('me.asked'));
    this.found.reload();
    return;
  }
}
