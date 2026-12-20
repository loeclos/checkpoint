export type Status = "done" | "missed" | "cheat";

export interface Habit {
  id: string;
  name: string;
  icon: string;
  accent: string;
  createdAt: string;
  position: number;
}

export interface Entry {
  habitId: string;
  date: string;
  status: Status;
}

export interface Snapshot {
  habits: Habit[];
  entries: Entry[];
}

export interface HabitInput {
  name: string;
  icon: string;
  accent: string;
}

export type HabitView = { kind: "habit"; habitId: string };
export type View = HabitView | { kind: "stats" };

export type StatsRange = "30d" | "90d" | "all";
