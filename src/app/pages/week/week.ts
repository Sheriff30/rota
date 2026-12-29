import { type CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { Component, computed, inject, input, linkedSignal, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideChevronLeft, LucideChevronRight, LucideCopy, LucidePlus, LucideSend } from '@lucide/angular';

import { injectChange } from '@/core/change';
import { FormatsService } from '@/core/formats.service';
import { injectListState } from '@/core/list-state';
import { AwayError, BusyError, type Person, RotaApi, type Shift, type TimeOffOf } from '@/core/rota.api';
import { ToastService } from '@/core/toast.service';
import { addDays, daysOf, hoursOf, isDay, mondayOf, toClock, toDay } from '@/core/week';
import { LoadFailed } from '@/shared/load-failed';
import { colourOfRoles } from '@/shared/roles';
import { AppButton, AppEmpty, AppSkeleton, DialogService } from '@/ui';

import { ShiftForm, type ShiftOf } from './shift-form';

type Cell = { day: string; personId: string | null };
type Box = Cell & { shifts: Shift[]; isAway: boolean };
type Loaded = { monday: string; people: Person[]; shifts: Shift[]; leave: TimeOffOf[] };

/** The week: a line for each person, and one for the shifts nobody has yet. */
@Component({
  selector: 'app-week',
  imports: [
    AppButton,
    AppEmpty,
    AppSkeleton,
    DragDropModule,
    LoadFailed,
    LucideChevronLeft,
    LucideChevronRight,
    LucideCopy,
    LucidePlus,
    LucideSend,
    RouterLink,
    TranslocoDirective,
  ],
  templateUrl: './week.html',
})
export class Week {
  private readonly api = inject(RotaApi);
  private readonly dialogs = inject(DialogService);
  private readonly toasts = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  protected readonly list = injectListState();
  protected readonly change = injectChange();
  protected readonly formats = inject(FormatsService);
  protected readonly clock = toClock;
  protected readonly today = toDay(new Date());

  /** Any day of it, from the address. */
  readonly week = input('', { transform: (value: unknown) => (isDay(value) ? value : '') });
  protected readonly monday = computed(() => mondayOf(this.week() || this.today));
  protected readonly days = computed(() => daysOf(this.monday()));

  protected readonly found = resource({
    params: () => this.monday(),
    loader: async ({ params: monday }): Promise<Loaded> => {
      const [people, shifts, leave] = await Promise.all([this.api.people(), this.api.shifts(monday), this.api.leave()]);
      return { monday, people, shifts, leave };
    },
  });
  /** Stays while the next one is on its way. */
  protected readonly shown = linkedSignal<Loaded | undefined, Loaded | undefined>({
    source: () => (this.found.hasValue() ? this.found.value() : undefined),
    computation: (next, previous) => next ?? previous?.value,
  });
  private readonly shifts = computed(() => this.shown()?.shifts ?? []);
  protected readonly colourOf = computed(() => colourOfRoles((this.shown()?.people ?? []).map(({ role }) => role)));
  protected readonly unpublished = computed(() => this.shifts().filter(({ isPublished }) => !isPublished).length);

  protected readonly rows = computed(() => {
    const people = this.shown()?.people ?? [];
    return [...people, null].map((person) => {
      const theirs = this.shifts().filter(({ personId }) => personId === (person?.id ?? null));
      return {
        person,
        hours: hoursOf(theirs),
        cells: this.days().map((day): Box => ({
          day,
          personId: person?.id ?? null,
          shifts: theirs.filter((shift) => shift.day === day),
          isAway: !!person && this.isAway(person.id, day),
        })),
      };
    });
  });
  protected readonly working = computed(() =>
    this.days().map(
      (day) =>
        new Set(
          this.shifts()
            .filter((shift) => shift.day === day && shift.personId)
            .map(({ personId }) => personId),
        ).size,
    ),
  );

  protected turn(weeks: number): void {
    const monday = addDays(this.monday(), weeks * 7);
    void this.list.change({ week: monday === mondayOf(this.today) ? null : monday });
  }

  protected handleShift({ day, personId }: Cell, shift?: Shift): void {
    const people = this.shown()?.people ?? [];
    this.dialogs
      .open<boolean, ShiftOf>(ShiftForm, { shift, day, personId, people })
      .closed.subscribe((isChanged) => isChanged && this.found.reload());
  }

  protected async handleDrop({ item, container }: CdkDragDrop<Box, Box, Shift>): Promise<void> {
    const shift = item.data;
    const { day, personId } = container.data;
    if (shift.day === day && shift.personId === personId) return;
    const put = (to: Cell) =>
      this.found.update(
        (found) =>
          found && { ...found, shifts: found.shifts.map((each) => (each.id === shift.id ? { ...each, ...to } : each)) },
      );
    // There at once; back where it was if it can't be.
    put({ day, personId });
    const { role, starts, ends } = shift;
    const isDone = await this.change.run(
      () => this.api.changeShift(shift.id, { role, starts, ends, day, personId }),
      (error) => (error instanceof BusyError ? 'errors.busy' : error instanceof AwayError ? 'errors.away' : undefined),
    );
    if (!isDone) put({ day: shift.day, personId: shift.personId });
  }

  protected async handlePublish(): Promise<void> {
    if (!(await this.change.run(() => this.api.publish(this.monday())))) return;
    this.toasts.show(this.transloco.translate('week.published'));
    this.found.reload();
  }

  protected async handleCopy(): Promise<void> {
    let copied = 0;
    const isDone = await this.change.run(async () => {
      copied = await this.api.copyWeek(this.monday());
    });
    if (!isDone) return;
    this.toasts.show(this.transloco.translate('week.copied', { count: copied }));
    this.found.reload();
  }

  private isAway(person: string, day: string): boolean {
    return (this.shown()?.leave ?? []).some(
      ({ person: { id }, status, firstDay, lastDay }) =>
        id === person && status === 'granted' && firstDay <= day && day <= lastDay,
    );
  }
}
