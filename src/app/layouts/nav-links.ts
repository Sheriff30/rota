import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { LucideDynamicIcon, LucideCalendarDays, LucidePalmtree, LucideSettings, LucideUsers } from '@lucide/angular';

const LINKS = [
  { path: '/app', label: 'nav.week', icon: LucideCalendarDays },
  { path: '/app/leave', label: 'nav.leave', icon: LucidePalmtree },
  { path: '/app/people', label: 'nav.people', icon: LucideUsers },
  { path: '/app/settings', label: 'nav.settings', icon: LucideSettings },
] as const;

/** Under the thumb on a phone; where the layout puts it on anything wider. */
@Component({
  selector: 'app-nav-links',
  imports: [LucideDynamicIcon, RouterLink, RouterLinkActive, TranslocoDirective],
  template: `
    <nav
      *transloco="let t"
      [attr.aria-label]="t('nav.main')"
      class="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:border-t max-md:border-border max-md:bg-surface max-md:pb-[env(safe-area-inset-bottom)]"
    >
      <ul class="flex gap-1 max-md:justify-around">
        @for (link of links; track link.path) {
          <li class="max-md:min-w-0 max-md:grow max-md:basis-0">
            <a
              [routerLink]="link.path"
              routerLinkActive="text-accent! md:bg-accent-subtle font-semibold"
              [routerLinkActiveOptions]="{ exact: link.path === '/app' }"
              ariaCurrentWhenActive="page"
              class="flex items-center gap-2 rounded-md px-3 text-sm text-fg-muted focus-ring hover:text-fg max-md:h-14 max-md:flex-col max-md:justify-center max-md:gap-1 max-md:text-xs md:h-9"
            >
              <svg [lucideIcon]="link.icon" aria-hidden="true" class="size-5 shrink-0"></svg>
              <span class="max-w-full truncate">{{ t(link.label) }}</span>
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
})
export class NavLinks {
  protected readonly links = LINKS;
}
