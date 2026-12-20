import {
  ChartNoAxesColumn,
  FlaskConical,
  Flame,
  Pencil,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
} from "lucide-react";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getAccent, getHabitIcon, STATUS_META } from "@/lib/habit-meta";
import { currentRun, type EntriesByHabit } from "@/lib/stats";
import type { Habit, Status, View } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SidebarProps {
  habits: Habit[];
  byHabit: EntriesByHabit;
  today: string;
  view: View;
  onSelectHabit: (habitId: string) => void;
  onOpenStats: () => void;
  onNewHabit: () => void;
  onEditHabit: (habit: Habit) => void;
  onDeleteHabit: (habit: Habit) => void;
  onSeedDemo: () => void;
  onResetAll: () => void;
  mobile?: boolean;
  busy?: boolean;
}

export function Sidebar({
  habits,
  byHabit,
  today,
  view,
  onSelectHabit,
  onOpenStats,
  onNewHabit,
  onEditHabit,
  onDeleteHabit,
  onSeedDemo,
  onResetAll,
  mobile = false,
  busy = false,
}: SidebarProps) {
  const isStats = view.kind === "stats";
  const todayStatuses = habits.map((habit) => byHabit[habit.id]?.[today] ?? null);
  const doneToday = todayStatuses.filter((status) => status === "done").length;

  return (
    <div className="sidebar-surface relative flex h-full min-h-0 w-full flex-col text-white">
      <div className={cn("px-3 pt-4", mobile && "pr-14")}>
        <button
          type="button"
          onClick={onNewHabit}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-persimmon px-3 text-[13.5px] font-semibold text-black transition-[background-color,transform] hover:bg-[#ff8a5a] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-spruce focus-visible:outline-none active:scale-[0.99]"
        >
          <Plus className="size-4" strokeWidth={2.8} />
          New habit
        </button>
      </div>

      <nav className="px-3 pt-3" aria-label="Pages">
        <button
          type="button"
          onClick={onOpenStats}
          aria-current={isStats ? "page" : undefined}
          className={cn(
            "group flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-[14px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none",
            isStats
              ? "bg-white text-foreground"
              : "text-white/70 hover:bg-white/10 hover:text-white",
          )}
        >
          <ChartNoAxesColumn
            className={cn("size-[18px]", isStats ? "text-foreground" : "text-white/60")}
            strokeWidth={2.3}
          />
          Statistics
        </button>
      </nav>

      <div className="mt-5 flex items-center justify-between px-5 pb-2">
        <span className="text-[12px] font-semibold tracking-[0.02em] text-white/45">
          Habits
        </span>
        {habits.length > 0 && (
          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/60 tabular-nums">
            {habits.length}
          </span>
        )}
      </div>

      <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-28">
        {habits.length === 0 ? (
          <p className="px-3 py-2 text-[13px] text-white/50">No habits yet.</p>
        ) : (
          <ul className="space-y-1">
            {habits.map((habit) => {
              const Icon = getHabitIcon(habit.icon);
              const accent = getAccent(habit.accent);
              const selected = view.kind === "habit" && view.habitId === habit.id;
              const run = currentRun(byHabit, habit.id, today);

              return (
                <li key={habit.id}>
                  <ContextMenu>
                    <ContextMenuTrigger asChild>
                      <button
                        type="button"
                        onClick={() => onSelectHabit(habit.id)}
                        aria-current={selected ? "page" : undefined}
                        className={cn(
                          "group flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none",
                          selected
                            ? "bg-white text-foreground"
                            : "text-white/85 hover:bg-white/10",
                        )}
                      >
                        <span
                          className="grid size-9 shrink-0 place-items-center rounded-md text-white"
                          style={{ backgroundColor: accent.hex }}
                        >
                          <Icon className="size-[18px]" strokeWidth={2.2} />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">
                          {habit.name}
                        </span>
                        {run > 0 && (
                          <span
                            className={cn(
                              "flex shrink-0 items-center gap-0.5 text-[12.5px] font-bold tabular-nums",
                              selected ? "text-[#925500]" : "text-[#f3c13e]",
                            )}
                            aria-label={`${run} day run`}
                          >
                            <Flame className="size-3.5" fill="currentColor" strokeWidth={0} />
                            {run}
                          </span>
                        )}
                      </button>
                    </ContextMenuTrigger>
                    <ContextMenuContent className="w-52">
                      <ContextMenuLabel className="truncate">{habit.name}</ContextMenuLabel>
                      <ContextMenuItem onSelect={() => onEditHabit(habit)}>
                        <Pencil />
                        Edit habit
                      </ContextMenuItem>
                      <ContextMenuSeparator />
                      <ContextMenuItem
                        variant="destructive"
                        onSelect={() => onDeleteHabit(habit)}
                      >
                        <Trash2 />
                        Delete habit
                      </ContextMenuItem>
                    </ContextMenuContent>
                  </ContextMenu>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Today sits over the habit list with a frosted, blurred backdrop. */}
      <div className="absolute inset-x-3 bottom-3 rounded-lg border border-white/15 bg-[#17362f]/75 p-3.5 backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold tracking-[0.02em] text-white/55">Today</p>
            <p className="mt-1.5 font-display text-[20px] leading-none tracking-[-0.015em] text-white">
              {habits.length === 0
                ? "Nothing to lay yet"
                : `${doneToday} of ${habits.length} done`}
            </p>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Tracker options"
                className="grid size-8 shrink-0 place-items-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none"
              >
                <Settings2 className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" sideOffset={10} className="w-52">
              <DropdownMenuLabel>Tracker</DropdownMenuLabel>
              <DropdownMenuItem
                disabled={habits.length > 0 || busy}
                onSelect={() => onSeedDemo()}
              >
                <FlaskConical />
                Load sample mosaic
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={habits.length === 0 || busy}
                onSelect={() => onResetAll()}
              >
                <RotateCcw />
                Reset all data
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {habits.length > 0 && (
          <div className="mt-3 flex items-center gap-1">
            {habits.map((habit, index) => {
              const status = todayStatuses[index] as Status | null;
              return (
                <span
                  key={habit.id}
                  title={`${habit.name}: ${status ? STATUS_META[status].label : "not marked"}`}
                  className={cn(
                    "h-1.5 flex-1 rounded-[2px] transition-colors",
                    !status && "bg-white/15",
                    status === "done" && "bg-done",
                    status === "missed" && "bg-missed",
                    status === "cheat" && "bg-cheat",
                  )}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
