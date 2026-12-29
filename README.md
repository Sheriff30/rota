# Rota

Shifts for a small team: the week on one page, time off, and a page for each person.

**Live:** https://rota-eight-tau.vercel.app

## What it does

- The week as a grid of people and days: drag a shift to another day or person, copy the week before, publish when it is ready
- Nobody can be in two places at once or work on a day off; the database makes sure, whoever asks
- Hours planned against the hours each person should work
- A page for each person, opened with a link: next shift, open shifts to take, and time off
- Time off asked and answered; granting it opens the shifts in it
- A demo to try without an account

## How it is built

- Angular 22 without zones: standalone components, signals, `resource`, signal forms
- Supabase for accounts and data. The key in `environment.ts` is the project's public one, made to be seen: Row Level Security is what protects the data.
- Angular CDK for dialogs and menus, Tailwind CSS 4, Transloco in English and Arabic, light and dark
- An exclusion constraint (`btree_gist`) keeps shifts of one person from overlapping, night shifts included

## Run it

```bash
pnpm install
pnpm dev
```

Put your Supabase project's URL and publishable key in `src/environments`. Run `supabase/migrations` on the project, add the `rota` schema under **Settings → Data API → Exposed schemas**, and turn on **Authentication → Sign In / Up → Allow anonymous sign-ins** for the demo.

`pnpm check` runs the formatting, lint, tests and the build.

Typefaces: Familjen Grotesk, Onest and Readex Pro.
