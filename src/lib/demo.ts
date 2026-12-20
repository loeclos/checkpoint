import { addDaysISO, toISODate, todayDate } from "@/lib/date";
import type { Entry, Habit, Snapshot, Status } from "@/lib/types";

interface DemoSpec {
  id: string;
  name: string;
  icon: string;
  accent: string;
  ageDays: number;
  done: number;
  cheat: number;
  missed: number;
  forceDoneDays: number;
  /** Fixed recent tiles (days ago → status) so every calendar shows all three colours. */
  recent: [number, Status][];
  today: Status | null;
}

/** Days before today when every habit is done, guaranteeing a few perfect days. */
const PERFECT_DAYS_AGO = [16, 19, 24];

const DEMO_SPECS: DemoSpec[] = [
  {
    id: "demo-read",
    name: "Read 20 pages",
    icon: "book-open",
    accent: "tide",
    ageDays: 84,
    done: 0.78,
    cheat: 0.05,
    missed: 0.15,
    forceDoneDays: 5,
    recent: [
      [7, "cheat"],
      [10, "missed"],
      [13, "cheat"],
      [15, "missed"],
    ],
    today: "done",
  },
  {
    id: "demo-stretch",
    name: "Morning stretch",
    icon: "sun",
    accent: "coral",
    ageDays: 72,
    done: 0.7,
    cheat: 0.08,
    missed: 0.18,
    forceDoneDays: 3,
    recent: [
      [5, "cheat"],
      [8, "missed"],
      [11, "cheat"],
      [14, "missed"],
    ],
    today: "done",
  },
  {
    id: "demo-water",
    name: "Drink 2L water",
    icon: "droplets",
    accent: "iris",
    ageDays: 60,
    done: 0.66,
    cheat: 0.07,
    missed: 0.22,
    forceDoneDays: 2,
    recent: [
      [4, "missed"],
      [7, "cheat"],
      [10, "missed"],
      [13, "cheat"],
    ],
    today: null,
  },
  {
    id: "demo-scroll",
    name: "No late-night scroll",
    icon: "moon",
    accent: "berry",
    ageDays: 46,
    done: 0.58,
    cheat: 0.11,
    missed: 0.25,
    forceDoneDays: 1,
    recent: [
      [3, "cheat"],
      [6, "missed"],
      [9, "missed"],
      [12, "cheat"],
      [15, "missed"],
    ],
    today: "cheat",
  },
];

/** Small fast PRNG so the browser preview looks the same on every visit. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Sample habits + history. The Rust backend generates its own equivalent set
 * when you press "Try sample data"; this version powers the plain-browser preview.
 */
export function buildDemoSnapshot(baseDate: Date = todayDate()): Snapshot {
  const today = toISODate(baseDate);
  const habits: Habit[] = [];
  const entries: Entry[] = [];

  DEMO_SPECS.forEach((spec, index) => {
    const createdDate = addDaysISO(today, -spec.ageDays);
    habits.push({
      id: spec.id,
      name: spec.name,
      icon: spec.icon,
      accent: spec.accent,
      createdAt: `${createdDate}T09:00:00`,
      position: index + 1,
    });

    const random = mulberry32((0x9e3779b9 ^ Math.imul(index + 1, 0x85ebca6b)) >>> 0);

    for (let daysAgo = spec.ageDays; daysAgo >= 1; daysAgo -= 1) {
      const date = addDaysISO(today, -daysAgo);
      let status: Status | null = null;

      const fixed = spec.recent.find(([offset]) => offset === daysAgo)?.[1] ?? null;

      if (daysAgo <= spec.forceDoneDays) {
        status = "done";
      } else if (fixed) {
        status = fixed;
      } else if (PERFECT_DAYS_AGO.includes(daysAgo)) {
        status = "done";
      } else {
        const roll = random();
        if (roll < spec.done) status = "done";
        else if (roll < spec.done + spec.cheat) status = "cheat";
        else if (roll < spec.done + spec.cheat + spec.missed) status = "missed";
      }

      if (status) entries.push({ habitId: spec.id, date, status });
    }

    if (spec.today) entries.push({ habitId: spec.id, date: today, status: spec.today });
  });

  entries.sort((a, b) => a.date.localeCompare(b.date));
  return { habits, entries };
}
