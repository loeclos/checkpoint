import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Menu, Plus } from "lucide-react";
import { Toaster, toast } from "sonner";

import { EmptyState, ErrorScreen, LoadingScreen } from "@/components/EmptyState";
import { HabitDialog } from "@/components/HabitDialog";
import { HabitPage } from "@/components/HabitPage";
import { Sidebar } from "@/components/Sidebar";
import { StatsPage } from "@/components/StatsPage";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { backend } from "@/lib/backend";
import { startOfMonth, todayDate, todayISO } from "@/lib/date";
import { indexEntries } from "@/lib/stats";
import type { Habit, HabitInput, Snapshot, StatsRange, Status, View } from "@/lib/types";
import { getErrorMessage } from "@/lib/utils";

export default function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [view, setView] = useState<View>({ kind: "stats" });
  const [rangeKey, setRangeKey] = useState<StatsRange>("30d");
  const [month, setMonth] = useState<Date>(() => startOfMonth(todayDate()));
  const [selectedDate, setSelectedDate] = useState<string>(() => todayISO());
  const [today, setToday] = useState<string>(() => todayISO());

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [habitDialogOpen, setHabitDialogOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Habit | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<"seed" | "reset" | "delete" | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await backend.loadSnapshot();
      setSnapshot(data);
      setView(
        data.habits.length > 0
          ? { kind: "habit", habitId: data.habits[0].id }
          : { kind: "stats" },
      );
      setMonth(startOfMonth(todayDate()));
      setSelectedDate(todayISO());
    } catch (error) {
      setLoadError(getErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Every page starts at its top edge, even after scrolling the previous one.
  useLayoutEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [view]);

  // Keep "today" honest if the app stays open past midnight.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = todayISO();
      setToday((current) => (current === now ? current : now));
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const habits = useMemo(() => snapshot?.habits ?? [], [snapshot]);
  const entries = useMemo(() => snapshot?.entries ?? [], [snapshot]);
  const byHabit = useMemo(() => indexEntries(entries), [entries]);
  const activeHabit =
    view.kind === "habit" ? (habits.find((habit) => habit.id === view.habitId) ?? null) : null;

  const openHabit = useCallback((habitId: string) => {
    setView({ kind: "habit", habitId });
    setSelectedDate(todayISO());
    setMonth(startOfMonth(todayDate()));
    setMobileNavOpen(false);
  }, []);

  const openStats = useCallback(() => {
    setView({ kind: "stats" });
    setMobileNavOpen(false);
  }, []);

  function requestHabitDialog(habit: Habit | null) {
    if (mobileNavOpen) {
      // Let the mobile sheet finish closing before opening another focus trap.
      setMobileNavOpen(false);
      window.setTimeout(() => {
        setEditingHabit(habit);
        setHabitDialogOpen(true);
      }, 240);
      return;
    }
    setEditingHabit(habit);
    setHabitDialogOpen(true);
  }

  // Press N anywhere outside a form to create a new habit.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() !== "n") return;
      if (event.target instanceof HTMLElement) {
        const target = event.target;
        if (
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable
        ) {
          return;
        }
      }
      const openDialog = document.querySelector(
        '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
      );
      if (openDialog) return;
      event.preventDefault();
      requestHabitDialog(null);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileNavOpen]);

  function requestDeleteDialog(habit: Habit) {
    if (mobileNavOpen) {
      setMobileNavOpen(false);
      window.setTimeout(() => setDeleteTarget(habit), 240);
      return;
    }
    setDeleteTarget(habit);
  }

  function requestResetDialog() {
    if (mobileNavOpen) {
      setMobileNavOpen(false);
      window.setTimeout(() => setResetOpen(true), 240);
      return;
    }
    setResetOpen(true);
  }

  function applyEntry(habitId: string, date: string, status: Status) {
    setSnapshot((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        entries: [
          ...previous.entries.filter(
            (entry) => !(entry.habitId === habitId && entry.date === date),
          ),
          { habitId, date, status },
        ],
      };
    });
  }

  function removeEntry(habitId: string, date: string) {
    setSnapshot((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        entries: previous.entries.filter(
          (entry) => !(entry.habitId === habitId && entry.date === date),
        ),
      };
    });
  }

  async function setStatus(habitId: string, date: string, status: Status) {
    if (date > today) {
      toast.error("You can't mark a day that hasn't happened yet.");
      return;
    }
    const previous = byHabit[habitId]?.[date] ?? null;
    if (previous === status) return;

    applyEntry(habitId, date, status);
    try {
      await backend.setEntry(habitId, date, status);
    } catch (error) {
      if (previous) applyEntry(habitId, date, previous);
      else removeEntry(habitId, date);
      toast.error(getErrorMessage(error));
    }
  }

  async function clearStatus(habitId: string, date: string) {
    const previous = byHabit[habitId]?.[date] ?? null;
    if (!previous) return;

    removeEntry(habitId, date);
    try {
      await backend.clearEntry(habitId, date);
    } catch (error) {
      applyEntry(habitId, date, previous);
      toast.error(getErrorMessage(error));
    }
  }

  async function handleSaveHabit(input: HabitInput) {
    if (editingHabit) {
      const updated = await backend.updateHabit(editingHabit.id, input);
      setSnapshot((previous) =>
        previous
          ? {
              ...previous,
              habits: previous.habits.map((habit) =>
                habit.id === updated.id ? updated : habit,
              ),
            }
          : previous,
      );
      setHabitDialogOpen(false);
      setEditingHabit(null);
      toast.success("Habit updated.");
      return;
    }

    const created = await backend.createHabit(input);
    setSnapshot((previous) => {
      const base = previous ?? { habits: [], entries: [] };
      return { ...base, habits: [...base.habits, created] };
    });
    setHabitDialogOpen(false);
    setEditingHabit(null);
    setSelectedDate(todayISO());
    setMonth(startOfMonth(todayDate()));
    setView({ kind: "habit", habitId: created.id });
    toast.success(`${created.name} added.`);
  }

  async function confirmDeleteHabit() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusyAction("delete");
    try {
      await backend.deleteHabit(target.id);
      const remaining = habits.filter((habit) => habit.id !== target.id);
      setSnapshot((previous) =>
        previous
          ? {
              ...previous,
              habits: previous.habits.filter((habit) => habit.id !== target.id),
              entries: previous.entries.filter((entry) => entry.habitId !== target.id),
            }
          : previous,
      );
      setDeleteTarget(null);
      if (view.kind === "habit" && view.habitId === target.id) {
        if (remaining.length > 0) {
          setView({ kind: "habit", habitId: remaining[0].id });
          setSelectedDate(todayISO());
          setMonth(startOfMonth(todayDate()));
        } else {
          setView({ kind: "stats" });
        }
      }
      toast.success(`${target.name} deleted.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSeedDemo() {
    if (busyAction) return;
    setBusyAction("seed");
    try {
      const data = await backend.seedDemo();
      setSnapshot(data);
      setMobileNavOpen(false);
      if (data.habits.length > 0) {
        setView({ kind: "habit", habitId: data.habits[0].id });
        setSelectedDate(todayISO());
        setMonth(startOfMonth(todayDate()));
      }
      toast.success("Sample mosaic loaded.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  async function confirmResetAll() {
    if (busyAction) return;
    setBusyAction("reset");
    try {
      const empty = await backend.resetAll();
      setSnapshot(empty);
      setResetOpen(false);
      setMobileNavOpen(false);
      setView({ kind: "stats" });
      toast.success("Everything cleared. Fresh start.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  if (snapshot === null) {
    if (loadError) return <ErrorScreen message={loadError} onRetry={() => void load()} />;
    return <LoadingScreen />;
  }

  const sidebar = (
    <Sidebar
      habits={habits}
      byHabit={byHabit}
      today={today}
      view={view}
      onSelectHabit={openHabit}
      onOpenStats={openStats}
      onNewHabit={() => requestHabitDialog(null)}
      onEditHabit={(habit) => requestHabitDialog(habit)}
      onDeleteHabit={requestDeleteDialog}
      onSeedDemo={() => void handleSeedDemo()}
      onResetAll={requestResetDialog}
      mobile={mobileNavOpen}
      busy={busyAction !== null}
    />
  );

  let page: ReactNode = null;
  if (habits.length === 0) {
    page = (
      <EmptyState
        onCreate={() => requestHabitDialog(null)}
        onSeedDemo={() => void handleSeedDemo()}
        busy={busyAction === "seed"}
      />
    );
  } else if (view.kind === "stats") {
    page = (
      <StatsPage
        habits={habits}
        entries={entries}
        byHabit={byHabit}
        today={today}
        rangeKey={rangeKey}
        onRangeChange={setRangeKey}
        onOpenHabit={openHabit}
      />
    );
  } else if (activeHabit) {
    page = (
      <HabitPage
        key={activeHabit.id}
        habit={activeHabit}
        byHabit={byHabit}
        today={today}
        month={month}
        onMonthChange={setMonth}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        onSetStatus={(habitId, date, status) => void setStatus(habitId, date, status)}
        onClearStatus={(habitId, date) => void clearStatus(habitId, date)}
        onEditHabit={(habit) => requestHabitDialog(habit)}
        onDeleteHabit={requestDeleteDialog}
      />
    );
  }

  return (
    <TooltipProvider>
      <div className="flex h-dvh overflow-hidden bg-white text-foreground">
        <aside className="hidden w-[264px] shrink-0 lg:block" aria-label="Sidebar">
          {sidebar}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-white px-4 text-ink lg:hidden">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation"
                className="grid size-9 shrink-0 place-items-center rounded-md border border-line bg-white text-ink transition-colors hover:bg-mist focus-visible:ring-[3px] focus-visible:ring-ring/30 focus-visible:outline-none"
              >
                <Menu className="size-[18px]" />
              </button>
              <span className="font-display truncate text-[18px] tracking-[-0.02em]">Checkpoint</span>
            </div>
            <button
              type="button"
              onClick={() => requestHabitDialog(null)}
              aria-label="New habit"
              className="grid size-9 shrink-0 place-items-center rounded-md bg-sun text-ink transition-[background-color,transform] hover:bg-[#d9be02] active:scale-95 focus-visible:ring-[3px] focus-visible:ring-ring/30 focus-visible:outline-none"
            >
              <Plus className="size-5" strokeWidth={2.4} />
            </button>
          </header>

          <main
            ref={mainRef}
            className="main-scroll canvas-surface min-h-0 flex-1 overflow-y-auto"
          >
            {page}
          </main>
        </div>
      </div>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          side="left"
          className="sidebar-surface border-none p-0 text-white [&>button]:rounded-md [&>button]:text-white/70 [&>button]:hover:bg-white/10 [&>button]:hover:text-white"
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">
            Your pages, habits, and today&apos;s progress
          </SheetDescription>
          {sidebar}
        </SheetContent>
      </Sheet>

      <HabitDialog
        open={habitDialogOpen}
        onOpenChange={(open) => {
          setHabitDialogOpen(open);
          if (!open) setEditingHabit(null);
        }}
        habit={editingHabit}
        onSave={handleSaveHabit}
      />

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && busyAction !== "delete") setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the habit and every day tile you laid for it. It can&apos;t be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyAction === "delete"}>Keep habit</AlertDialogCancel>
            <AlertDialogAction
              disabled={busyAction === "delete"}
              onClick={(event) => {
                event.preventDefault();
                void confirmDeleteHabit();
              }}
            >
              {busyAction === "delete" ? "Deleting…" : "Delete habit"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={resetOpen}
        onOpenChange={(open) => {
          if (!open && busyAction !== "reset") setResetOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start over?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes every habit and every day tile stored on this device. You can load
              the sample mosaic again or begin fresh.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyAction === "reset"}>Keep my mosaic</AlertDialogCancel>
            <AlertDialogAction
              disabled={busyAction === "reset"}
              onClick={(event) => {
                event.preventDefault();
                void confirmResetAll();
              }}
            >
              {busyAction === "reset" ? "Clearing…" : "Delete everything"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Toaster
        position="bottom-right"
        offset={20}
        toastOptions={{
          style: {
            fontFamily: "inherit",
            borderRadius: "8px",
            border: "1px solid #e4e4e4",
          },
        }}
      />
    </TooltipProvider>
  );
}
