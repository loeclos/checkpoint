import { CalendarDays, Cookie, Ellipsis, Flame, Pencil, Trash2, Trophy } from "lucide-react";

import { HabitCalendar } from "@/components/HabitCalendar";
import { MetricCell } from "@/components/MetricCell";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatShortDate, fromISODate } from "@/lib/date";
import {
  bestRun,
  currentRun,
  habitCreatedDate,
  habitMonthSummary,
  type EntriesByHabit,
  type StatusMap,
} from "@/lib/stats";
import type { Habit, Status } from "@/lib/types";

interface HabitPageProps {
  habit: Habit;
  byHabit: EntriesByHabit;
  today: string;
  month: Date;
  onMonthChange: (next: Date) => void;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onSetStatus: (habitId: string, date: string, status: Status) => void;
  onClearStatus: (habitId: string, date: string) => void;
  onEditHabit: (habit: Habit) => void;
  onDeleteHabit: (habit: Habit) => void;
}

export function HabitPage({
  habit,
  byHabit,
  today,
  month,
  onMonthChange,
  selectedDate,
  onSelectDate,
  onSetStatus,
  onClearStatus,
  onEditHabit,
  onDeleteHabit,
}: HabitPageProps) {
  const map: StatusMap = byHabit[habit.id] ?? {};
  const current = currentRun(byHabit, habit.id, today);
  const best = bestRun(byHabit, habit.id);
  const monthSummary = habitMonthSummary(byHabit, habit.id, today);
  const created = fromISODate(habitCreatedDate(habit));

  const rateLabel = monthSummary.rate === null ? "—" : `${Math.round(monthSummary.rate * 100)}%`;
  const monthNote =
    monthSummary.rate === null
      ? "No judged days yet"
      : `${monthSummary.counts.done} done · ${monthSummary.counts.missed} not done`;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pt-4 pb-10 sm:px-5 lg:px-6">
      <header className="relative flex items-start justify-between gap-4">
        <div className="min-w-0 pr-12 sm:pr-0">
          <h1 className="font-display text-[24px] leading-tight tracking-[-0.02em] break-words text-foreground sm:text-[27px]">
            {habit.name}
          </h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            Started {formatShortDate(created)}
          </p>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Habit options"
              className="absolute top-0 right-0 shrink-0 bg-white sm:static"
            >
              <Ellipsis className="size-[18px]" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="w-48">
            <DropdownMenuItem onSelect={() => onEditHabit(habit)}>
              <Pencil />
              Edit habit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onDeleteHabit(habit)}>
              <Trash2 />
              Delete habit
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <section
        className="ledger-strip mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border-none bg-border xl:grid-cols-4"
        aria-label="Habit at a glance"
      >
        <MetricCell
          label="Current run"
          value={current}
          unit={current === 1 ? "day" : "days"}
          icon={<Flame className="size-4" fill="currentColor" strokeWidth={0} />}
          iconClass="text-[#a13d63]"
        />
        <MetricCell
          label="Best run"
          value={best}
          unit={best === 1 ? "day" : "days"}
          icon={<Trophy className="size-4" strokeWidth={2.2} />}
          iconClass="text-[#5c5000]"
        />
        <MetricCell
          label="This month"
          value={rateLabel}
          note={monthNote}
          icon={<CalendarDays className="size-4" strokeWidth={2.2} />}
          iconClass="text-[#1f5f64]"
        />
        <MetricCell
          label="Cheat days"
          value={monthSummary.counts.cheat}
          unit={monthSummary.counts.cheat === 1 ? "day" : "days"}
          icon={<Cookie className="size-4" strokeWidth={2.2} />}
          iconClass="text-[#5c5000]"
        />
      </section>

      <div className="mt-4">
        <HabitCalendar
          habit={habit}
          map={map}
          today={today}
          month={month}
          onMonthChange={onMonthChange}
          selectedDate={selectedDate}
          onSelectDate={onSelectDate}
          onSetStatus={onSetStatus}
          onClearStatus={onClearStatus}
        />
      </div>
    </div>
  );
}
