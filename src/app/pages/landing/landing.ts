import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';

import { toClock } from '@/core/week';
import { Logo } from '@/shared/logo';
import { MadeBy } from '@/shared/made-by';
import { Preferences } from '@/shared/preferences';
import { AppButton } from '@/ui';

/** A bakery's day, from four in the morning to four the next. */
const FIRST = 240;
const DAY = 1440;
const CREW = [
  { name: 'Omar', starts: 240, ends: 720, look: 'bg-[oklch(0.54_0.16_40)]' },
  { name: 'Kenji', starts: 300, ends: 780, look: 'bg-[oklch(0.54_0.16_40)]' },
  { name: 'Marek', starts: 360, ends: 840, look: 'bg-[oklch(0.52_0.1_215)]' },
  { name: 'Luis', starts: 420, ends: 900, look: 'bg-[oklch(0.52_0.14_290)]' },
  { name: 'Tariq', starts: 780, ends: 1260, look: 'bg-[oklch(0.52_0.14_290)]' },
  { name: 'Samir', starts: 960, ends: 1320, look: 'bg-[oklch(0.52_0.1_215)]' },
  { name: 'Adam', starts: 1320, ends: 1680, look: 'bg-[oklch(0.54_0.16_40)]' },
];
/** What the sky looks like, and from when. */
const SKIES = [
  { from: 240, name: 'night' },
  { from: 330, name: 'dawn' },
  { from: 480, name: 'day' },
  { from: 960, name: 'dusk' },
  { from: 1200, name: 'night' },
];
const STEP = 5;
const EVERY_MS = 90;

@Component({
  selector: 'app-landing',
  imports: [AppButton, Logo, MadeBy, Preferences, RouterLink, TranslocoDirective],
  templateUrl: './landing.html',
  host: { class: 'flex min-h-dvh flex-col overflow-x-clip' },
})
export class Landing {
  protected readonly parts = ['week', 'open', 'leave'] as const;
  protected readonly first = FIRST;
  protected readonly last = FIRST + DAY;
  protected readonly step = STEP;
  protected readonly clock = toClock;

  /** The time of day in the picture. */
  protected readonly time = signal(450);
  protected readonly sky = computed(() => SKIES.findLast(({ from }) => from <= this.time())?.name ?? 'night');
  protected readonly crew = computed(() =>
    CREW.map((person) => ({
      ...person,
      isOn: person.starts <= this.time() && this.time() < person.ends,
      start: ((person.starts - FIRST) / DAY) * 100,
      width: ((person.ends - person.starts) / DAY) * 100,
    })),
  );
  protected readonly on = computed(() =>
    this.crew()
      .filter(({ isOn }) => isOn)
      .map(({ name }) => name),
  );
  protected readonly share = computed(() => (this.time() - FIRST) / DAY);
  /** Over from one side to the other; the moon does the same at night. */
  protected readonly body = computed(() => {
    const isNight = this.sky() === 'night';
    const from = isNight ? (this.time() < 330 ? 1200 - DAY : 1200) : 330;
    const share = (this.time() - from) / (isNight ? 570 : 870);
    return { x: share, y: Math.sin(share * Math.PI), isNight };
  });
  private readonly timer?: ReturnType<typeof setInterval>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    this.timer = setInterval(
      () => this.time.update((time) => (time + STEP >= FIRST + DAY ? FIRST : time + STEP)),
      EVERY_MS,
    );
  }

  /** From here on it is the visitor's day. */
  protected handleTime(value: string): void {
    clearInterval(this.timer);
    this.time.set(Number(value));
  }
}
