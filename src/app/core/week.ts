/** Days are written as the database writes them: 2027-01-04. */
const pad = (part: number) => String(part).padStart(2, '0');
export const toDay = (date: Date) => [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
export const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T12:00`);
  date.setDate(date.getDate() + days);
  return toDay(date);
};
export const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T12:00`).getDay() + 6) % 7));
export const daysOf = (monday: string) => Array.from({ length: 7 }, (_, index) => addDays(monday, index));
export const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

const DAY = 1440;
type Hours = { starts: number; ends: number };

/** 07:30, and the same the morning after. */
export const toClock = (minutes: number) => `${pad(Math.floor((minutes % DAY) / 60))}:${pad(minutes % 60)}`;
/** An end before the start is on the next day. */
export const toHours = (from: string, to: string): Hours => {
  const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
  const starts = minutes(from);
  const ends = minutes(to);
  return { starts, ends: ends > starts ? ends : ends + DAY };
};
export const hoursOf = (shifts: readonly Hours[]) =>
  shifts.reduce((sum, { starts, ends }) => sum + (ends - starts) / 60, 0);
