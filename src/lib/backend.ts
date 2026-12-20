import { toLocalTimestamp, todayISO } from "@/lib/date";
import { buildDemoSnapshot } from "@/lib/demo";
import type { Entry, Habit, HabitInput, Snapshot, Status } from "@/lib/types";

/**
 * One tiny data layer for both runtimes:
 *  - inside Tauri, every call goes through Rust commands backed by SQLite;
 *  - in a plain browser (vite dev / preview), the same calls are served from
 *    localStorage seeded with sample data so the UI can be explored without a build.
 */
export const IS_TAURI =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const STORAGE_KEY = "checkpoint.preview.v1";
// Browser preview data saved under the app's old name is picked up and copied over.
const LEGACY_STORAGE_KEY = "tessera.preview.v1";
let memoryStore: Snapshot | null = null;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
}

function isSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Snapshot>;
  return Array.isArray(candidate.habits) && Array.isArray(candidate.entries);
}

function peekWeb(): Snapshot | null {
  if (memoryStore) return memoryStore;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isSnapshot(parsed)) {
      memoryStore = parsed;
      if (!window.localStorage.getItem(STORAGE_KEY)) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      }
      return parsed;
    }
  } catch {
    // Storage can be unavailable in private modes; the in-memory copy still works.
  }
  return null;
}

function saveWeb(snapshot: Snapshot): void {
  memoryStore = snapshot;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota / privacy errors: this session still has the in-memory copy.
  }
}

function cleanName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Give your habit a name first.");
  if ([...trimmed].length > 60) throw new Error("Keep the habit name to 60 characters or fewer.");
  return trimmed;
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `habit-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// ——— Web (browser preview) implementations ————————————————————————————————

function webLoadSnapshot(): Snapshot {
  const existing = peekWeb();
  if (existing) return clone(existing);
  const demo = buildDemoSnapshot();
  saveWeb(demo);
  return clone(demo);
}

function webCreateHabit(input: HabitInput): Habit {
  const snapshot = webLoadSnapshot();
  const habit: Habit = {
    id: newId(),
    name: cleanName(input.name),
    icon: input.icon,
    accent: input.accent,
    createdAt: toLocalTimestamp(),
    position: snapshot.habits.reduce((max, item) => Math.max(max, item.position), 0) + 1,
  };
  snapshot.habits.push(habit);
  saveWeb(snapshot);
  return clone(habit);
}

function webUpdateHabit(id: string, input: HabitInput): Habit {
  const snapshot = webLoadSnapshot();
  const existing = snapshot.habits.find((habit) => habit.id === id);
  if (!existing) throw new Error("That habit no longer exists.");
  existing.name = cleanName(input.name);
  existing.icon = input.icon;
  existing.accent = input.accent;
  saveWeb(snapshot);
  return clone(existing);
}

function webDeleteHabit(id: string): void {
  const snapshot = webLoadSnapshot();
  snapshot.habits = snapshot.habits.filter((habit) => habit.id !== id);
  snapshot.entries = snapshot.entries.filter((entry) => entry.habitId !== id);
  saveWeb(snapshot);
}

function webSetEntry(habitId: string, date: string, status: Status): Entry {
  const snapshot = webLoadSnapshot();
  if (date > todayISO()) throw new Error("You can't mark a day that hasn't happened yet.");
  if (!snapshot.habits.some((habit) => habit.id === habitId)) {
    throw new Error("That habit no longer exists.");
  }
  const existing = snapshot.entries.find(
    (entry) => entry.habitId === habitId && entry.date === date,
  );
  if (existing) existing.status = status;
  else snapshot.entries.push({ habitId, date, status });
  saveWeb(snapshot);
  return { habitId, date, status };
}

function webClearEntry(habitId: string, date: string): void {
  const snapshot = webLoadSnapshot();
  snapshot.entries = snapshot.entries.filter(
    (entry) => !(entry.habitId === habitId && entry.date === date),
  );
  saveWeb(snapshot);
}

function webSeedDemo(): Snapshot {
  const current = peekWeb() ?? { habits: [], entries: [] };
  if (current.habits.length > 0) {
    throw new Error("Sample data can only be loaded while your habit list is empty.");
  }
  const demo = buildDemoSnapshot();
  saveWeb(demo);
  return clone(demo);
}

function webResetAll(): Snapshot {
  const empty: Snapshot = { habits: [], entries: [] };
  saveWeb(empty);
  return clone(empty);
}

// ——— Public API ——————————————————————————————————————————————————————————

export const backend = {
  isTauri: IS_TAURI,

  loadSnapshot(): Promise<Snapshot> {
    return IS_TAURI ? call<Snapshot>("load_snapshot") : Promise.resolve(webLoadSnapshot());
  },

  createHabit(input: HabitInput): Promise<Habit> {
    return IS_TAURI
      ? call<Habit>("create_habit", {
          name: input.name,
          icon: input.icon,
          accent: input.accent,
        })
      : Promise.resolve(webCreateHabit(input));
  },

  updateHabit(id: string, input: HabitInput): Promise<Habit> {
    return IS_TAURI
      ? call<Habit>("update_habit", {
          id,
          name: input.name,
          icon: input.icon,
          accent: input.accent,
        })
      : Promise.resolve(webUpdateHabit(id, input));
  },

  deleteHabit(id: string): Promise<void> {
    return IS_TAURI
      ? call<void>("delete_habit", { id })
      : Promise.resolve(webDeleteHabit(id));
  },

  setEntry(habitId: string, date: string, status: Status): Promise<Entry> {
    return IS_TAURI
      ? call<Entry>("set_entry", { habitId, date, status })
      : Promise.resolve(webSetEntry(habitId, date, status));
  },

  clearEntry(habitId: string, date: string): Promise<void> {
    return IS_TAURI
      ? call<void>("clear_entry", { habitId, date })
      : Promise.resolve(webClearEntry(habitId, date));
  },

  seedDemo(): Promise<Snapshot> {
    return IS_TAURI ? call<Snapshot>("seed_demo") : Promise.resolve(webSeedDemo());
  },

  resetAll(): Promise<Snapshot> {
    return IS_TAURI ? call<Snapshot>("reset_all") : Promise.resolve(webResetAll());
  },
};
