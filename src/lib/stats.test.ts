import { describe, expect, it } from "vitest";

import { addDaysISO, enumerateISODates, getMonthGrid, weekdayIndex } from "@/lib/date";
import { buildDemoSnapshot } from "@/lib/demo";
import {
  bestRun,
  computeGlobalStats,
  computeRhythmBuckets,
  consistency,
  countPerfectDays,
  countsInRange,
  currentRun,
  habitMonthSummary,
  indexEntries,
  resolveRange,
} from "@/lib/stats";
import type { Entry, Habit, Status } from "@/lib/types";

const TODAY = "2026-12-19";

function habit(id: string, createdAt = "2026-11-01T09:00:00+01:00"): Habit {
  return { id, name: id, icon: "book-open", accent: "tide", createdAt, position: 1 };
}

function entriesFor(habitId: string, pairs: [string, Status][]): Entry[] {
  return pairs.map(([date, status]) => ({ habitId, date, status }));
}

describe("date helpers", () => {
  it("builds a six-week Monday-first grid", () => {
    const cells = getMonthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(cells).toHaveLength(42);
    expect(cells[0].iso).toBe("2026-11-30"); // Monday before 1 December
    expect(cells[0].weekday).toBe(0);
    expect(cells[1].iso).toBe("2026-12-01");
    expect(cells[1].inMonth).toBe(true);
    expect(cells[41].iso).toBe("2027-01-10");
    expect(cells[41].inMonth).toBe(false);
  });

  it("handles month boundaries and weekdays in local time", () => {
    expect(addDaysISO("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysISO("2026-03-01", -1)).toBe("2026-02-28");
    expect(weekdayIndex("2026-12-19")).toBe(5); // Saturday
    expect(enumerateISODates("2026-12-17", "2026-12-19")).toEqual([
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
    ]);
  });
});

describe("runs", () => {
  const byHabit = indexEntries(
    entriesFor("read", [
      ["2026-12-10", "done"],
      ["2026-12-11", "cheat"],
      ["2026-12-12", "done"],
      ["2026-12-14", "done"], // 13th unlogged, breaks the run
      ["2026-12-15", "missed"],
      ["2026-12-16", "done"],
      ["2026-12-17", "cheat"],
      ["2026-12-18", "done"],
    ]),
  );

  it("keeps a current run alive through cheat days and an unmarked today", () => {
    expect(currentRun(byHabit, "read", TODAY)).toBe(3); // 18th, 17th, 16th
  });

  it("counts today once it is marked, and resets on a miss", () => {
    const withToday = indexEntries([
      ...entriesFor("read", [["2026-12-18", "done"]]),
      ...entriesFor("read", [["2026-12-19", "cheat"]]),
    ]);
    expect(currentRun(withToday, "read", TODAY)).toBe(2);

    const missedToday = indexEntries(entriesFor("read", [["2026-12-19", "missed"]]));
    expect(currentRun(missedToday, "read", TODAY)).toBe(0);
  });

  it("finds the best calendar-consecutive run", () => {
    expect(bestRun(byHabit, "read")).toBe(3); // 10th–12th
  });

  it("returns zero for a habit with no entries", () => {
    expect(currentRun(byHabit, "missing", TODAY)).toBe(0);
    expect(bestRun(byHabit, "missing")).toBe(0);
  });
});

describe("consistency", () => {
  it("excludes cheat days and unlogged days from the maths", () => {
    const counts = countsInRange(
      { "2026-12-01": "done", "2026-12-02": "missed", "2026-12-03": "cheat" },
      "2026-12-01",
      "2026-12-31",
    );
    expect(counts).toEqual({ done: 1, missed: 1, cheat: 1 });
    expect(consistency(counts)).toBe(0.5);
    expect(consistency(countsInRange({ "2026-12-03": "cheat" }, "2026-12-01", "2026-12-31"))).toBeNull();
  });

  it("only counts entries inside the requested range", () => {
    const map = { "2026-11-30": "done", "2026-12-01": "done", "2026-12-02": "missed" } as const;
    expect(countsInRange(map, "2026-12-01", "2026-12-31")).toEqual({
      done: 1,
      missed: 1,
      cheat: 0,
    });
  });
});

describe("global statistics", () => {
  const habits = [
    habit("read", "2026-12-15T09:00:00+01:00"),
    habit("stretch", "2026-12-15T09:00:00+01:00"),
  ];
  const entries: Entry[] = [
    // 17th: both done → perfect
    { habitId: "read", date: "2026-12-17", status: "done" },
    { habitId: "stretch", date: "2026-12-17", status: "done" },
    // 18th: one done, one cheat → not perfect, run continues
    { habitId: "read", date: "2026-12-18", status: "done" },
    { habitId: "stretch", date: "2026-12-18", status: "cheat" },
    // 19th: read done, stretch missed → not perfect
    { habitId: "read", date: "2026-12-19", status: "done" },
    { habitId: "stretch", date: "2026-12-19", status: "missed" },
  ];
  const byHabit = indexEntries(entries);

  it("counts perfect days only when every active habit is done", () => {
    expect(countPerfectDays(habits, byHabit, "2026-12-15", TODAY)).toBe(1);
  });

  it("ignores days before a habit existed", () => {
    const early = [habit("read", "2026-12-18T09:00:00+01:00")];
    const earlyByHabit = indexEntries([{ habitId: "read", date: "2026-12-18", status: "done" }]);
    expect(countPerfectDays(early, earlyByHabit, "2026-12-15", TODAY)).toBe(1);
  });

  it("summarises the 30-day range", () => {
    const stats = computeGlobalStats(habits, entries, byHabit, TODAY, "30d");
    expect(stats.range.start).toBe("2026-11-20");
    expect(stats.range.days).toBe(30);
    expect(stats.counts).toEqual({ done: 4, missed: 1, cheat: 1 });
    expect(stats.rate).toBeCloseTo(4 / 5);
    expect(stats.perfectDays).toBe(1);
    expect(stats.currentBestRun).toBe(3);
    expect(stats.currentBestHabit?.id).toBe("read");
    expect(stats.buckets).toHaveLength(30);
    expect(stats.isWeekly).toBe(false);
    expect(stats.ratedDays).toBe(5);
  });

  it("groups long ranges into 7-day buckets", () => {
    // 1 Nov → 19 Dec is 49 days, so it becomes seven 7-day buckets.
    const buckets = computeRhythmBuckets(habits, byHabit, "2026-11-01", TODAY);
    expect(buckets.isWeekly).toBe(true);
    expect(buckets.buckets).toHaveLength(7);
    expect(buckets.buckets[6].slots).toBe(10); // 13–19 Dec, but both habits only exist from 15 Dec
    expect(buckets.buckets[0].slots).toBe(0); // before either habit existed

    const stats = computeGlobalStats(habits, entries, byHabit, TODAY, "90d");
    expect(stats.isWeekly).toBe(true);
    expect(stats.buckets.length).toBeGreaterThan(8);
    const totalDone = stats.buckets.reduce((sum, bucket) => sum + bucket.done, 0);
    const totalCheat = stats.buckets.reduce((sum, bucket) => sum + bucket.cheat, 0);
    const totalMissed = stats.buckets.reduce((sum, bucket) => sum + bucket.missed, 0);
    const totalUnlogged = stats.buckets.reduce((sum, bucket) => sum + bucket.unlogged, 0);
    const totalSlots = stats.buckets.reduce((sum, bucket) => sum + bucket.slots, 0);
    expect(totalDone).toBe(4);
    expect(totalCheat).toBe(1);
    expect(totalMissed).toBe(1);
    expect(totalDone + totalCheat + totalMissed + totalUnlogged).toBe(totalSlots);
  });

  it("resolves an all-time range from the earliest habit", () => {
    const range = resolveRange(habits, entries, TODAY, "all");
    expect(range.start).toBe("2026-12-15");
    expect(range.days).toBe(5);
  });

  it("computes weekday patterns from entries in range", () => {
    const stats = computeGlobalStats(habits, entries, byHabit, TODAY, "30d");
    // 17 Dec 2026 is a Thursday (index 3): two done; 18 Dec Friday: done + cheat; 19 Dec Saturday: done + missed
    expect(stats.weekdays[3].counts).toEqual({ done: 2, missed: 0, cheat: 0 });
    expect(stats.weekdays[4].counts).toEqual({ done: 1, missed: 0, cheat: 1 });
    expect(stats.weekdays[5].counts).toEqual({ done: 1, missed: 1, cheat: 0 });
    expect(stats.weekdays[0].rate).toBeNull();
  });

  it("handles an empty tracker without dividing by zero", () => {
    const stats = computeGlobalStats([], [], {}, TODAY, "30d");
    expect(stats.rate).toBeNull();
    expect(stats.perfectDays).toBe(0);
    expect(stats.currentBestRun).toBe(0);
    expect(stats.buckets.every((bucket) => bucket.slots === 0)).toBe(true);
  });

  it("summarises the current month for a single habit", () => {
    const month = habitMonthSummary(byHabit, "read", TODAY);
    expect(month.counts).toEqual({ done: 3, missed: 0, cheat: 0 });
    expect(month.rate).toBe(1);
    expect(month.monthLabel).toBe("December");
  });
});

describe("demo data", () => {
  it("builds deterministic, populated sample snapshots", () => {
    const base = new Date(2026, 11, 19);
    const first = buildDemoSnapshot(base);
    const second = buildDemoSnapshot(base);

    expect(first).toEqual(second);
    expect(first.habits).toHaveLength(4);
    expect(first.entries.length).toBeGreaterThan(180);

    const byHabit = indexEntries(first.entries);
    expect(byHabit["demo-read"]["2026-12-19"]).toBe("done");
    expect(byHabit["demo-water"]["2026-12-19"]).toBeUndefined();
    expect(byHabit["demo-scroll"]["2026-12-19"]).toBe("cheat");
    expect(currentRun(byHabit, "demo-read", "2026-12-19")).toBeGreaterThanOrEqual(6);
    expect(bestRun(byHabit, "demo-read")).toBeGreaterThanOrEqual(5);

    // Every habit has at least one of each tile colour in the current month.
    for (const habit of first.habits) {
      const recent = [
        ...new Set(
          first.entries
            .filter((entry) => entry.habitId === habit.id && entry.date >= "2026-12-01")
            .map((entry) => entry.status),
        ),
      ].sort();
      expect(recent).toEqual(["cheat", "done", "missed"]);
    }

    const stats = computeGlobalStats(first.habits, first.entries, byHabit, "2026-12-19", "30d");
    expect(stats.perfectDays).toBeGreaterThanOrEqual(3);
    expect(stats.rate).not.toBeNull();
    expect(stats.rate!).toBeGreaterThan(0.5);
    expect(stats.counts.cheat).toBeGreaterThan(5);
  });
});
