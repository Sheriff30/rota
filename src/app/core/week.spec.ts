import { addDays, daysOf, hoursOf, isDay, mondayOf, toClock, toHours } from './week';

describe('a week', () => {
  it('starts on Monday, across months and years', () => {
    expect(mondayOf('2027-01-03')).toBe('2026-12-28');
    expect(mondayOf('2026-12-28')).toBe('2026-12-28');
    expect(daysOf('2026-12-28')[6]).toBe('2027-01-03');
    // The day the clocks change has 23 hours, and is still one day.
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(isDay('2026-13-45')).toBe(false);
  });

  it('counts a night shift into the morning', () => {
    expect(toHours('22:00', '06:30')).toEqual({ starts: 1320, ends: 1830 });
    expect(toClock(1830)).toBe('06:30');
    expect(hoursOf([toHours('22:00', '06:30'), toHours('09:00', '10:00')])).toBe(9.5);
  });
});
