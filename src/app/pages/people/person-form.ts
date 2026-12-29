import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, max, maxLength, min, required } from '@angular/forms/signals';
import { TranslocoDirective } from '@jsverse/transloco';

import { type Person, RotaApi } from '@/core/rota.api';
import { type Problem, submission } from '@/core/submission';
import { AppButton, AppDialog, AppField, AppFormError, AppInput, AppSpinner } from '@/ui';

/** Closes with true. */
@Component({
  selector: 'app-person-form',
  imports: [
    AppButton,
    AppDialog,
    AppField,
    AppFormError,
    AppInput,
    AppSpinner,
    FormField,
    FormRoot,
    TranslocoDirective,
  ],
  template: `
    <app-dialog *transloco="let t" [title]="t(person ? 'people.change' : 'people.add')">
      <form [formRoot]="form" class="flex flex-col gap-4">
        <app-form-error [kind]="problem()" class="empty:hidden" />
        <app-field [label]="t('people.name')" [control]="form.name">
          <input appInput type="text" dir="auto" autocomplete="off" [formField]="form.name" />
        </app-field>
        <div class="grid grid-cols-[1fr_8rem] gap-4">
          <app-field [label]="t('people.role')" [control]="form.role">
            <input appInput type="text" dir="auto" autocomplete="off" [formField]="form.role" />
          </app-field>
          <app-field [label]="t('people.hours')" [control]="form.hours">
            <input appInput type="number" inputmode="numeric" step="1" dir="ltr" [formField]="form.hours" />
          </app-field>
        </div>
        <button appButton type="submit" size="lg" [isBusy]="form().submitting()">
          @if (form().submitting()) {
            <app-spinner />
          }
          {{ t('common.save') }}
        </button>
      </form>
    </app-dialog>
  `,
})
export class PersonForm {
  private readonly api = inject(RotaApi);
  private readonly dialog = inject<DialogRef<boolean>>(DialogRef);
  protected readonly person = inject<Person | null>(DIALOG_DATA, { optional: true });

  private readonly details = signal<{ name: string; role: string; hours: number | null }>({
    name: this.person?.name ?? '',
    role: this.person?.role ?? '',
    hours: this.person?.hours ?? 40,
  });
  protected readonly problem = signal<string | undefined>(undefined);
  protected readonly form = form(
    this.details,
    (path) => {
      required(path.name);
      maxLength(path.name, 40);
      required(path.role);
      maxLength(path.role, 30);
      required(path.hours);
      min(path.hours, 0);
      max(path.hours, 80);
    },
    { submission: submission(this.problem, () => this.handleSubmit()) },
  );

  private async handleSubmit(): Promise<Problem> {
    const { name, role, hours } = this.details();
    try {
      await this.api.savePerson(this.person?.id ?? null, {
        name: name.trim(),
        role: role.trim(),
        hours: Math.round(hours ?? 0),
      });
      this.dialog.close(true);
      return;
    } catch {
      return { kind: 'connection' };
    }
  }
}
