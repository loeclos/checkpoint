import {
  addDaysISO,
  daysBetweenISO,
  enumerateISODates,
  formatFullDate,
  formatMediumDate,
  formatShortDate,
  fromISODate,
  monthStartISO,
  weekdayIndex,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
} from "@/lib/date";
import type { Entry, Habit, StatsRange, Status } from "@/lib/types";

export type StatusMap = Record<string, Status>;
export type EntriesByHabit = Record<string, StatusMap>;

export interface Counts {
  done: number;
  missed: number;
  cheat: number;
}

export interface DateRange {
  key: StatsRange;
  start: string;
  end: string;
  days: number;
}

export interface StripDay {
  date: string;
  status: Status | null;
  /** False for days before the habit existed. */
  active: boolean;
}

export interface HabitSummary {
  habit: Habit;
  counts: Counts;
  /** Done ÷ (done + not done). Cheat days and unlogged days are excluded. Null when nothing was judged. */
  rate: number | null;
  current: number;
  best: number;
  strip: StripDay[];
}

export interface RhythmBucket {
  key: string;
  label: string;
  title: string;
  done: number;
  cheat: number;
  missed: number;
  unlogged: number;
  /** Habit-days that existed in this bucket (active habits × days). */
  slots: number;
  rate: number | null;
  isWeekly: boolean;
}

export interface WeekdaySummary {
  index: number;
  label: string;
  longLabel: string;
  counts: Counts;
  rate: number | null;
  judged: number;
}

export interface GlobalStats {
  range: DateRange;
  counts: Counts;
  rate: number | null;
  perfectDays: number;
  currentBestRun: number;
  currentBestHabit: Habit | null;
  summaries: HabitSummary[];
  buckets: RhythmBucket[];
  weekdays: WeekdaySummary[];
  ratedDays: number;
  isWeekly: boolean;
}

export function emptyCounts(): Counts {
  return { done: 0, missed: 0, cheat: 0 };
}

export function indexEntries(entries: Entry[]): EntriesByHabit {
  const index: EntriesByHabit = {};
  for (const entry of entries) {
    if (!index[entry.habitId]) index[entry.habitId] = {};
    index[entry.habitId][entry.date] = entry.status;
  }
  return index;
}

export function habitCreatedDate(habit: Habit): string {
  return habit.createdAt.slice(0, 10);
}

export function consistency(counts: Counts): number | null {
  const judged = counts.done + counts.missed;
  return judged > 0 ? counts.done / judged : null;
}

export function tilesLaid(counts: Counts): number {
  return counts.done + counts.missed + counts.cheat;
}

export function addCounts(target: Counts, status: Status): void {
  target[status] += 1;
}

export function countsInRange(map: StatusMap, start: string, end: string): Counts {
  const counts = emptyCounts();
  for (const [date, status] of Object.entries(map)) {
    if (date >= start && date <= end) addCounts(counts, status);
  }
  return counts;
}

/** Consecutive done/cheat days ending today (or yesterday, if today isn't marked yet). */
export function currentRun(byHabit: EntriesByHabit, habitId: string, today: string): number {
  const map = byHabit[habitId] ?? {};
  const todayStatus = map[today];
  if (todayStatus === "missed") return 0;

  let cursor = todayStatus === "done" || todayStatus === "cheat" ? today : addDaysISO(today, -1);
  let run = 0;
  while (run < 10_000) {
    const status = map[cursor];
    if (status !== "done" && status !== "cheat") break;
    run += 1;
    cursor = addDaysISO(cursor, -1);
  }
  return run;
}

/** Longest calendar-consecutive run of done/cheat days, over all time. */
export function bestRun(byHabit: EntriesByHabit, habitId: string): number {
  const map = byHabit[habitId] ?? {};
  const days = Object.keys(map)
    .filter((date) => map[date] === "done" || map[date] === "cheat")
    .sort();

  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of days) {
    run = previous !== null && daysBetweenISO(previous, day) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    previous = day;
  }
  return best;
}

export function resolveRange(
  habits: Habit[],
  entries: Entry[],
  today: string,
  key: StatsRange,
): DateRange {
  if (key === "30d") {
    return { key, start: addDaysISO(today, -29), end: today, days: 30 };
  }
  if (key === "90d") {
    return { key, start: addDaysISO(today, -89), end: today, days: 90 };
  }

  const candidates = [
    ...habits.map(habitCreatedDate),
    ...entries.map((entry) => entry.date),
  ].filter((date) => date <= today);

  let start = candidates.length > 0 ? candidates.reduce((a, b) => (a < b ? a : b)) : today;
  if (start > today) start = today;
  return { key, start, end: today, days: daysBetweenISO(start, today) + 1 };
}

export function computeHabitSummaries(
  habits: Habit[],
  byHabit: EntriesByHabit,
  start: string,
  end: string,
  today: string,
  stripDays = 10,
): HabitSummary[] {
  const stripDates = enumerateISODates(addDaysISO(today, -(stripDays - 1)), today);

  return habits.map((habit) => {
    const map = byHabit[habit.id] ?? {};
    const counts = countsInRange(map, start, end);
    const created = habitCreatedDate(habit);
    return {
      habit,
      counts,
      rate: consistency(counts),
      current: currentRun(byHabit, habit.id, today),
      best: bestRun(byHabit, habit.id),
      strip: stripDates.map((date) => {
        const active = date >= created;
        return { date, status: active ? (map[date] ?? null) : null, active };
      }),
    };
  });
}

function bucketRate(done: number, missed: number): number | null {
  return done + missed > 0 ? done / (done + missed) : null;
}

/** Daily bars for short ranges, 7-day chunks for longer ranges. */
export function computeRhythmBuckets(
  habits: Habit[],
  byHabit: EntriesByHabit,
  start: string,
  end: string,
): { buckets: RhythmBucket[]; isWeekly: boolean } {
  const days = daysBetweenISO(start, end) + 1;
  const isWeekly = days > 35;
  const buckets: RhythmBucket[] = [];
  const createdLookup = habits.map((habit) => ({
    id: habit.id,
    created: habitCreatedDate(habit),
  }));

  const addDay = (bucket: RhythmBucket, date: string) => {
    for (const habit of createdLookup) {
      if (habit.created > date) continue;
      bucket.slots += 1;
      const status = byHabit[habit.id]?.[date];
      if (status === "done") bucket.done += 1;
      else if (status === "cheat") bucket.cheat += 1;
      else if (status === "missed") bucket.missed += 1;
      else bucket.unlogged += 1;
    }
  };

  if (!isWeekly) {
    for (const date of enumerateISODates(start, end)) {
      const bucket: RhythmBucket = {
        key: date,
        label: formatShortDate(fromISODate(date)),
        title: formatFullDate(fromISODate(date)),
        done: 0,
        cheat: 0,
        missed: 0,
        unlogged: 0,
        slots: 0,
        rate: null,
        isWeekly: false,
      };
      addDay(bucket, date);
      bucket.rate = bucketRate(bucket.done, bucket.missed);
      buckets.push(bucket);
    }
    return { buckets, isWeekly };
  }

  let chunkStart = start;
  while (chunkStart <= end) {
    const chunkEndCandidate = addDaysISO(chunkStart, 6);
    const chunkEnd = chunkEndCandidate < end ? chunkEndCandidate : end;
    const bucket: RhythmBucket = {
      key: chunkStart,
      label: formatShortDate(fromISODate(chunkStart)),
      title:
        chunkStart === chunkEnd
          ? formatMediumDate(fromISODate(chunkStart))
          : `${formatMediumDate(fromISODate(chunkStart))} – ${formatMediumDate(fromISODate(chunkEnd))}`,
      done: 0,
      cheat: 0,
      missed: 0,
      unlogged: 0,
      slots: 0,
      rate: null,
      isWeekly: true,
    };
    for (const date of enumerateISODates(chunkStart, chunkEnd)) addDay(bucket, date);
    bucket.rate = bucketRate(bucket.done, bucket.missed);
    buckets.push(bucket);
    chunkStart = addDaysISO(chunkStart, 7);
  }

  return { buckets, isWeekly };
}

export function computeWeekdays(
  habits: Habit[],
  byHabit: EntriesByHabit,
  start: string,
  end: string,
): WeekdaySummary[] {
  const counts: Counts[] = Array.from({ length: 7 }, () => emptyCounts());

  for (const habit of habits) {
    const map = byHabit[habit.id] ?? {};
    const created = habitCreatedDate(habit);
    for (const [date, status] of Object.entries(map)) {
      if (date < start || date > end || date < created) continue;
      addCounts(counts[weekdayIndex(date)], status);
    }
  }

  return counts.map((dayCounts, index) => {
    const judged = dayCounts.done + dayCounts.missed;
    return {
      index,
      label: WEEKDAY_SHORT[index],
      longLabel: WEEKDAY_LONG[index],
      counts: dayCounts,
      rate: consistency(dayCounts),
      judged,
    };
  });
}

/** A day counts as perfect when every habit that existed that day was marked done. */
export function countPerfectDays(
  habits: Habit[],
  byHabit: EntriesByHabit,
  start: string,
  end: string,
): number {
  if (habits.length === 0) return 0;
  const created = habits.map((habit) => ({ id: habit.id, date: habitCreatedDate(habit) }));
  let perfect = 0;

  for (const date of enumerateISODates(start, end)) {
    const active = created.filter((habit) => habit.date <= date);
    if (active.length === 0) continue;
    const allDone = active.every((habit) => byHabit[habit.id]?.[date] === "done");
    if (allDone) perfect += 1;
  }
  return perfect;
}

export function computeGlobalStats(
  habits: Habit[],
  entries: Entry[],
  byHabit: EntriesByHabit,
  today: string,
  rangeKey: StatsRange,
): GlobalStats {
  const range = resolveRange(habits, entries, today, rangeKey);
  const summaries = computeHabitSummaries(habits, byHabit, range.start, range.end, today);
  const { buckets, isWeekly } = computeRhythmBuckets(habits, byHabit, range.start, range.end);
  const weekdays = computeWeekdays(habits, byHabit, range.start, range.end);

  const counts = emptyCounts();
  for (const summary of summaries) {
    counts.done += summary.counts.done;
    counts.missed += summary.counts.missed;
    counts.cheat += summary.counts.cheat;
  }

  let currentBestRun = 0;
  let currentBestHabit: Habit | null = null;
  for (const summary of summaries) {
    if (summary.current > currentBestRun) {
      currentBestRun = summary.current;
      currentBestHabit = summary.habit;
    }
  }

  return {
    range,
    counts,
    rate: consistency(counts),
    perfectDays: countPerfectDays(habits, byHabit, range.start, range.end),
    currentBestRun,
    currentBestHabit,
    summaries,
    buckets,
    weekdays,
    ratedDays: counts.done + counts.missed,
    isWeekly,
  };
}

export interface HabitMonthSummary {
  counts: Counts;
  rate: number | null;
  monthLabel: string;
}

export function habitMonthSummary(
  byHabit: EntriesByHabit,
  habitId: string,
  today: string,
): HabitMonthSummary {
  const date = fromISODate(today);
  const start = monthStartISO(date.getFullYear(), date.getMonth());
  const counts = countsInRange(byHabit[habitId] ?? {}, start, today);
  const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long" }).format(date);
  return { counts, rate: consistency(counts), monthLabel };
}
