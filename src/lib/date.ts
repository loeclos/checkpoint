const pad = (value: number) => String(value).padStart(2, "0");

export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const WEEKDAY_LONG = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** Local-time ISO date, e.g. 2026-12-19. Never use toISOString() for calendar days. */
export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Parses yyyy-mm-dd as local midnight. */
export function fromISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function todayDate(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function todayISO(): string {
  return toISODate(todayDate());
}

export function addDaysISO(iso: string, days: number): string {
  const date = fromISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function monthStartISO(year: number, monthIndex: number): string {
  return `${year}-${pad(monthIndex + 1)}-01`;
}

/** Whole days from a to b (b - a). Uses UTC math so DST never shifts the result. */
export function daysBetweenISO(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** Monday = 0 … Sunday = 6 */
export function weekdayIndex(iso: string): number {
  return (fromISODate(iso).getDay() + 6) % 7;
}

export function enumerateISODates(startISO: string, endISO: string): string[] {
  const dates: string[] = [];
  let cursor = startISO;
  let guard = 0;
  while (cursor <= endISO && guard < 10_000) {
    dates.push(cursor);
    cursor = addDaysISO(cursor, 1);
    guard += 1;
  }
  return dates;
}

export interface MonthCell {
  iso: string;
  date: Date;
  day: number;
  inMonth: boolean;
  /** Monday = 0 … Sunday = 6 */
  weekday: number;
}

/** Always six Monday-first weeks so the calendar keeps a steady shape. */
export function getMonthGrid(year: number, monthIndex: number): MonthCell[] {
  const first = new Date(year, monthIndex, 1);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(year, monthIndex, 1 - offset + index);
    return {
      iso: toISODate(date),
      date,
      day: date.getDate(),
      inMonth: date.getMonth() === monthIndex,
      weekday: (date.getDay() + 6) % 7,
    };
  });
}

const monthYearFormatter = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});
const monthFormatter = new Intl.DateTimeFormat("en-GB", { month: "long" });
const fullDateFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
});
const mediumDateFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const shortDateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});
const weekdayFormatter = new Intl.DateTimeFormat("en-GB", { weekday: "long" });

export function formatMonthYear(date: Date): string {
  return monthYearFormatter.format(date);
}

export function formatMonth(date: Date): string {
  return monthFormatter.format(date);
}

/** "Saturday 19 December" */
export function formatFullDate(date: Date): string {
  return fullDateFormatter.format(date);
}

/** "Sat, 19 Dec" */
export function formatMediumDate(date: Date): string {
  return mediumDateFormatter.format(date);
}

/** "19 Dec" */
export function formatShortDate(date: Date): string {
  return shortDateFormatter.format(date);
}

export function formatWeekday(date: Date): string {
  return weekdayFormatter.format(date);
}

/** RFC 3339 timestamp in the local timezone, e.g. 2026-12-19T21:48:00+01:00 */
export function toLocalTimestamp(date = new Date()): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absolute = Math.abs(offsetMinutes);
  const offsetHours = pad(Math.floor(absolute / 60));
  const offsetRest = pad(absolute % 60);
  return `${toISODate(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${offsetHours}:${offsetRest}`;
}
