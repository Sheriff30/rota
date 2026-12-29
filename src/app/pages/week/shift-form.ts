import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { TranslocoDirective } from '@jsverse/transloco';

import { injectChange } from '@/core/change';
import { AwayError, BusyError, type Person, RotaApi, type Shift } from '@/core/rota.api';
import { type Problem, submission } from '@/core/submission';
import { hoursOf, toClock, toHours } from '@/core/week';
import { AppButton, AppDialog, AppField, AppFormError, AppInput, AppSpinner } from '@/ui';

const MOST_HOURS = 16;

/** A shift to change, or where a new one goes. */
export type ShiftOf = { shift?: Shift; day: string; personId: string | null; people: Person[] };

/** Closes with true once something has changed. */
@Component({
  selector: 'app-shift-form',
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
    <app-dialog *transloco="let t" [title]="t(data.shift ? 'shift.change' : 'shift.add')">
      <form [formRoot]="form" class="flex flex-col gap-4">
        <app-form-error [kind]="problem()" class="empty:hidden" />
        <app-field [label]="t('shift.who')" [control]="form.personId">
          <select #who appInput [formField]="form.personId" (change)="handlePerson(who.value)">
            <option value="">{{ t('week.open') }}</option>
            @for (person of data.people; track person.id) {
              <option [value]="person.id">{{ person.name }}</option>
            }
          </select>
        </app-field>
        <app-field [label]="t('people.role')" [control]="form.role">
          <input appInput type="text" dir="auto" autocomplete="off" list="roles" [formField]="form.role" />
          <datalist id="roles">
            @for (role of roles; track role) {
              <option [value]="role"></option>
            }
          </datalist>
        </app-field>
        <app-field [label]="t('shift.day')" [control]="form.day">
          <input appInput type="date" [formField]="form.day" />
        </app-field>
        <div class="grid grid-cols-2 gap-4">
          <app-field [label]="t('shift.from')" [control]="form.from">
            <input appInput type="time" [formField]="form.from" />
          </app-field>
          <app-field [label]="t('shift.to')" [control]="form.to">
            <input appInput type="time" [formField]="form.to" />
          </app-field>
        </div>
        <div class="flex justify-between gap-2">
          @if (data.shift) {
            <button
              appButton
              type="button"
              size="lg"
              variant="ghost"
              class="text-danger!"
              [isBusy]="change.isBusy()"
              (click)="handleRemove()"
            >
              {{ t('common.delete') }}
            </button>
          }
          <button appButton type="submit" size="lg" class="ms-auto" [isBusy]="form().submitting()">
            @if (form().submitting()) {
              <app-spinner />
            }
            {{ t('common.save') }}
          </button>
        </div>
      </form>
    </app-dialog>
  `,
})
export class ShiftForm {
  private readonly api = inject(RotaApi);
  private readonly dialog = inject<DialogRef<boolean>>(DialogRef);
  protected readonly change = injectChange();
  protected readonly data = inject<ShiftOf>(DIALOG_DATA);
  protected readonly roles = [...new Set(this.data.people.map(({ role }) => role))];

  private readonly details = signal({
    personId: this.data.personId ?? '',
    role: this.data.shift?.role ?? this.roleOf(this.data.personId) ?? this.roles[0] ?? '',
    day: this.data.day,
    from: toClock(this.data.shift?.starts ?? 540),
    to: toClock(this.data.shift?.ends ?? 1020),
  });
  protected readonly problem = signal<string | undefined>(undefined);
  protected readonly form = form(
    this.details,
    (path) => {
      required(path.role);
      maxLength(path.role, 30);
      required(path.day);
      required(path.from);
      required(path.to);
      validate(path.to, ({ value, valueOf }) =>
        value() && valueOf(path.from) && hoursOf([toHours(valueOf(path.from), value())]) > MOST_HOURS
          ? { kind: 'tooLong' }
          : null,
      );
    },
    { submission: submission(this.problem, () => this.handleSubmit()) },
  );

  /** The role follows the person, until someone writes another. */
  protected handlePerson(id: string): void {
    const role = this.roleOf(id);
    if (role) this.details.update((details) => ({ ...details, role }));
  }

  protected async handleRemove(): Promise<void> {
    const { shift } = this.data;
    if (shift && (await this.change.run(() => this.api.removeShift(shift.id)))) this.dialog.close(true);
  }

  private roleOf(id: string | null): string | undefined {
    return this.data.people.find((person) => person.id === id)?.role;
  }

  private async handleSubmit(): Promise<Problem> {
    const { personId, role, day, from, to } = this.details();
    const details = { personId: personId || null, role: role.trim(), day, ...toHours(from, to) };
    try {
      await (this.data.shift ? this.api.changeShift(this.data.shift.id, details) : this.api.addShift(details));
      this.dialog.close(true);
      return;
    } catch (error) {
      if (error instanceof BusyError) return { kind: 'busy', field: this.form.personId };
      return error instanceof AwayError ? { kind: 'away', field: this.form.personId } : { kind: 'connection' };
    }
  }
}
