import { useMemo } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, RotateCcw } from "lucide-react";

import { StatusGlyph } from "@/components/StatusGlyph";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  addMonths,
  formatFullDate,
  formatMonthYear,
  fromISODate,
  getMonthGrid,
  startOfMonth,
  WEEKDAY_SHORT,
  type MonthCell,
} from "@/lib/date";
import { STATUS_META } from "@/lib/habit-meta";
import type { StatusMap } from "@/lib/stats";
import type { Habit, Status } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_ORDER: Status[] = ["done", "missed", "cheat"];

const ACTIVE_BUTTON_CLASS: Record<Status, string> = {
  done: "bg-done text-done-foreground",
  missed: "bg-missed text-missed-foreground",
  cheat: "bg-cheat text-cheat-foreground",
};

interface HabitCalendarProps {
  habit: Habit;
  map: StatusMap;
  today: string;
  month: Date;
  onMonthChange: (next: Date) => void;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onSetStatus: (habitId: string, date: string, status: Status) => void;
  onClearStatus: (habitId: string, date: string) => void;
}

export function HabitCalendar({
  habit,
  map,
  today,
  month,
  onMonthChange,
  selectedDate,
  onSelectDate,
  onSetStatus,
  onClearStatus,
}: HabitCalendarProps) {
  const cells = useMemo(() => getMonthGrid(month.getFullYear(), month.getMonth()), [month]);

  const selected = fromISODate(selectedDate);
  const selectedStatus = map[selectedDate] ?? null;
  const selectedIsFuture = selectedDate > today;
  const selectedTitle = formatFullDate(selected);

  function goToToday() {
    onMonthChange(startOfMonth(fromISODate(today)));
    onSelectDate(today);
  }

  let selectedNote: string | null = null;
  if (selectedIsFuture) selectedNote = "This day hasn't happened yet.";
  else if (!selectedStatus) selectedNote = "Nothing marked yet.";

  return (
    <section className="card-surface rounded-lg p-4 sm:p-5" aria-label="Habit calendar">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => onMonthChange(addMonths(month, -1))}
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </Button>
          {/* Fixed width: month names change length, the picker never moves. */}
          <h2
            className="w-[178px] shrink-0 px-1 text-center font-display text-[20px] leading-none tracking-[-0.02em] whitespace-nowrap text-foreground sm:w-[236px] sm:px-2 sm:text-[27px]"
            aria-live="polite"
          >
            {formatMonthYear(month)}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => onMonthChange(addMonths(month, 1))}
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={goToToday}
            className="ml-0.5 px-2 text-[13px] text-foreground/70 hover:bg-accent hover:text-foreground"
          >
            Today
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[12.5px] font-medium text-foreground/75">
          {STATUS_ORDER.map((status) => (
            <span key={status} className="inline-flex items-center gap-1.5">
              <span
                className={cn(
                  "grid size-[18px] place-items-center rounded-sm",
                  status === "done" && "bg-done text-done-foreground",
                  status === "missed" && "bg-missed text-missed-foreground",
                  status === "cheat" && "bg-cheat text-cheat-foreground",
                )}
              >
                <StatusGlyph status={status} className="size-3" />
              </span>
              {STATUS_META[status].label}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1.5" aria-hidden="true">
        {WEEKDAY_SHORT.map((day, index) => (
          <div
            key={day}
            className={cn(
              "px-1 pb-0.5 text-[11.5px] font-semibold tracking-[0.02em]",
              index >= 5 ? "text-foreground/45" : "text-foreground/60",
            )}
          >
            {day}
          </div>
        ))}
      </div>

      <div
        className="mt-1 grid grid-cols-7 gap-1.5"
        role="group"
        aria-label={`${formatMonthYear(month)} calendar`}
      >
        {cells.map((cell) => (
          <DayTile
            key={cell.iso}
            cell={cell}
            habitName={habit.name}
            status={map[cell.iso] ?? null}
            today={today}
            selectedDate={selectedDate}
            onSelect={onSelectDate}
            onSetStatus={(status) => onSetStatus(habit.id, cell.iso, status)}
            onClearStatus={() => onClearStatus(habit.id, cell.iso)}
          />
        ))}
      </div>

      <div
        className="mt-4 flex flex-col gap-3 rounded-md border border-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
        role="group"
        aria-label="Selected day actions"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-md",
              selectedStatus === "done" && "bg-done text-done-foreground",
              selectedStatus === "missed" && "bg-missed text-missed-foreground",
              selectedStatus === "cheat" && "bg-cheat text-cheat-foreground",
              !selectedStatus && "border border-dashed border-border text-foreground/40",
            )}
          >
            {selectedStatus ? (
              <StatusGlyph status={selectedStatus} className="size-4" />
            ) : (
              <CalendarDays className="size-4" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[14px] leading-tight font-semibold text-foreground">
              {selectedTitle}
            </p>
            {selectedNote && (
              <p className="mt-0.5 truncate text-[12.5px] leading-snug text-muted-foreground">
                {selectedNote}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-0.5">
          {STATUS_ORDER.map((status) => {
            const active = selectedStatus === status;
            return (
              <button
                key={status}
                type="button"
                disabled={selectedIsFuture}
                aria-pressed={active}
                onClick={() => onSetStatus(habit.id, selectedDate, status)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40",
                  active
                    ? ACTIVE_BUTTON_CLASS[status]
                    : "text-foreground/65 hover:bg-accent hover:text-foreground",
                )}
              >
                <StatusGlyph status={status} className="size-3.5" />
                {STATUS_META[status].label}
              </button>
            );
          })}
          <span className="mx-1 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
          <button
            type="button"
            disabled={selectedIsFuture || !selectedStatus}
            onClick={() => onClearStatus(habit.id, selectedDate)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-semibold text-foreground/55 transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-35"
          >
            <RotateCcw className="size-3.5" />
            Clear
          </button>
        </div>
      </div>
    </section>
  );
}

interface DayTileProps {
  cell: MonthCell;
  habitName: string;
  status: Status | null;
  today: string;
  selectedDate: string;
  onSelect: (date: string) => void;
  onSetStatus: (status: Status) => void;
  onClearStatus: () => void;
}

function DayTile({
  cell,
  habitName,
  status,
  today,
  selectedDate,
  onSelect,
  onSetStatus,
  onClearStatus,
}: DayTileProps) {
  const isFuture = cell.iso > today;
  const isToday = cell.iso === today;
  const isSelected = cell.iso === selectedDate;
  const statusLabel = status ? STATUS_META[status].label : isFuture ? "Future day" : "Not marked";

  const ariaLabel = `${habitName}, ${formatFullDate(cell.date)}: ${statusLabel}.${
    isFuture ? " Future days can't be marked yet." : " Right-click to change."
  }`;

  const tileClass = cn(
    "focus-tile group relative flex h-[54px] w-full flex-col justify-between overflow-hidden rounded-md p-1.5 text-left select-none sm:h-[60px] sm:p-2",
    isFuture
      ? "tile tile-future cursor-not-allowed"
      : status
        ? STATUS_META[status].tileClass
        : "tile tile-empty",
    !cell.inMonth && "tile-outside",
    isToday && "tile-today",
    isSelected && !isToday && "tile-selected",
  );

  const content = (
    <>
      <span
        className={cn(
          "text-[11.5px] leading-none font-semibold tabular-nums sm:text-[12px]",
          status === "cheat" && "text-cheat-foreground/70",
          status === "done" && "text-black/65",
          status === "missed" && "text-white/80",
          !status && (isFuture ? "text-[#b8b8b8]" : "text-foreground/55"),
          isToday && !status && "text-foreground",
        )}
      >
        {cell.day}
      </span>

      {status ? (
        <span key={status} className="flex h-[18px] animate-tile-pop items-center gap-1.5">
          <StatusGlyph
            status={status}
            className={cn(
              "size-[18px] shrink-0",
              status === "missed" ? "text-white" : status === "done" ? "text-black" : "text-cheat-foreground",
            )}
          />
          <span
            className={cn(
              "hidden text-[12px] leading-none font-semibold xl:inline",
              status === "missed" ? "text-white" : status === "done" ? "text-black" : "text-cheat-foreground",
            )}
          >
            {STATUS_META[status].label}
          </span>
        </span>
      ) : isToday ? (
        <span className="inline-flex h-[18px] items-center gap-1.5 text-[11.5px] leading-none font-bold text-berry">
          <span className="size-1.5 rounded-md bg-berry" />
          Today
        </span>
      ) : (
        <span
          className={cn(
            "flex h-[18px] items-center justify-end transition-opacity",
            isFuture
              ? "opacity-0"
              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
          )}
          aria-hidden="true"
        >
          <Plus className="size-3.5 text-foreground/40" strokeWidth={2.6} />
        </span>
      )}
    </>
  );

  if (isFuture) {
    return (
      <button
        type="button"
        className={tileClass}
        disabled
        aria-label={ariaLabel}
        aria-current={isToday ? "date" : undefined}
        data-date={cell.iso}
        data-status="future"
      >
        {content}
      </button>
    );
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <button
          type="button"
          className={tileClass}
          aria-label={ariaLabel}
          aria-current={isToday ? "date" : undefined}
          aria-pressed={isSelected}
          data-date={cell.iso}
          data-status={status ?? "none"}
          onClick={() => onSelect(cell.iso)}
        >
          {content}
        </button>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuLabel>{formatFullDate(cell.date)}</ContextMenuLabel>
        {STATUS_ORDER.map((option) => (
          <ContextMenuItem key={option} onSelect={() => onSetStatus(option)}>
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-sm",
                option === "done" && "bg-done text-done-foreground",
                option === "missed" && "bg-missed text-missed-foreground",
                option === "cheat" && "bg-cheat text-cheat-foreground",
              )}
            >
              <StatusGlyph status={option} className="size-3.5" />
            </span>
            <span className="flex-1">{STATUS_META[option].label}</span>
            {status === option && (
              <span className="size-1.5 rounded-md bg-spruce" aria-hidden="true" />
            )}
          </ContextMenuItem>
        ))}
        <ContextMenuSeparator />
        <ContextMenuItem disabled={!status} onSelect={() => onClearStatus()}>
          <RotateCcw />
          Clear day
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
