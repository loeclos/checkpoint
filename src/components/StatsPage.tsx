import { useMemo, useState, type MouseEvent as ReactMouseEvent } from "react";
import { ChevronRight, Cookie, Flame, Sparkles, Target } from "lucide-react";

import { MetricCell } from "@/components/MetricCell";
import { StatusGlyph } from "@/components/StatusGlyph";
import { formatShortDate, fromISODate } from "@/lib/date";
import { getAccent, getHabitIcon, STATUS_META } from "@/lib/habit-meta";
import {
  computeGlobalStats,
  type Counts,
  type EntriesByHabit,
  type GlobalStats,
  type HabitSummary,
  type RhythmBucket,
  type WeekdaySummary,
} from "@/lib/stats";
import type { Entry, Habit, StatsRange, Status } from "@/lib/types";
import { cn } from "@/lib/utils";

const RANGE_OPTIONS: { key: StatsRange; label: string }[] = [
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
  { key: "all", label: "All time" },
];

const MIX_ROWS: { status: Status; label: string }[] = [
  { status: "done", label: "Done" },
  { status: "cheat", label: "Cheat day" },
  { status: "missed", label: "Not done" },
];

interface StatsPageProps {
  habits: Habit[];
  entries: Entry[];
  byHabit: EntriesByHabit;
  today: string;
  rangeKey: StatsRange;
  onRangeChange: (range: StatsRange) => void;
  onOpenHabit: (habitId: string) => void;
}

export function StatsPage({
  habits,
  entries,
  byHabit,
  today,
  rangeKey,
  onRangeChange,
  onOpenHabit,
}: StatsPageProps) {
  const stats = useMemo(
    () => computeGlobalStats(habits, entries, byHabit, today, rangeKey),
    [habits, entries, byHabit, today, rangeKey],
  );

  const rateLabel = stats.rate === null ? "—" : `${Math.round(stats.rate * 100)}%`;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-5 pt-6 pb-12 sm:px-8 sm:pt-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="min-w-0 font-display text-[38px] leading-[1.02] tracking-[-0.02em] text-foreground sm:text-[46px]">
          The bigger picture
        </h1>

        <div
          className="inline-flex w-fit shrink-0 items-center gap-0.5 rounded-md border border-border bg-white p-1"
          role="group"
          aria-label="Date range"
        >
          {RANGE_OPTIONS.map((option) => {
            const active = option.key === rangeKey;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                onClick={() => onRangeChange(option.key)}
                className={cn(
                  "inline-flex h-8 items-center rounded-md px-3.5 text-[13px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
                  active
                    ? "bg-spruce text-white"
                    : "text-foreground/60 hover:bg-accent hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </header>

      <section
        className="ledger-strip mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-border xl:grid-cols-4"
        aria-label="Summary for the selected range"
      >
        <MetricCell
          label="Consistency"
          value={rateLabel}
          note={`${stats.counts.done} done · ${stats.counts.missed} not done`}
          icon={<Target className="size-4" strokeWidth={2.2} />}
          iconClass="text-[#236e49]"
        />
        <MetricCell
          label="Perfect days"
          value={stats.perfectDays}
          unit={stats.perfectDays === 1 ? "day" : "days"}
          icon={<Sparkles className="size-4" strokeWidth={2.2} />}
          iconClass="text-[#8a6300]"
        />
        <MetricCell
          label="Best current run"
          value={stats.currentBestRun}
          unit={stats.currentBestRun === 1 ? "day" : "days"}
          note={stats.currentBestHabit?.name}
          icon={<Flame className="size-4" fill="currentColor" strokeWidth={0} />}
          iconClass="text-[#d35a28]"
        />
        <MetricCell
          label="Cheat days"
          value={stats.counts.cheat}
          unit={stats.counts.cheat === 1 ? "day" : "days"}
          icon={<Cookie className="size-4" strokeWidth={2.2} />}
          iconClass="text-[#8a6300]"
        />
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <RhythmCard stats={stats} />
        <StatusMixCard counts={stats.counts} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <HabitBreakdownCard summaries={stats.summaries} onOpenHabit={onOpenHabit} />
        <WeekdayCard weekdays={stats.weekdays} />
      </div>
    </div>
  );
}

function bucketAriaLabel(bucket: RhythmBucket): string {
  const unit = bucket.isWeekly ? " habit-days" : "";
  return `${bucket.title}: ${bucket.done} done, ${bucket.cheat} cheat, ${bucket.missed} not done, ${bucket.unlogged} unlogged${unit}.`;
}

function labelStep(count: number): number {
  if (count <= 8) return 1;
  if (count <= 16) return 2;
  if (count <= 32) return 5;
  return 8;
}

function RhythmCard({ stats }: { stats: GlobalStats }) {
  const { buckets, isWeekly, rate } = stats;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeBucket = activeIndex === null ? null : (buckets[activeIndex] ?? null);
  const maxSlots = Math.max(1, ...buckets.map((bucket) => bucket.slots));
  const step = labelStep(buckets.length);

  const legend = [
    { label: "Done", color: STATUS_META.done.hex },
    { label: "Cheat", color: STATUS_META.cheat.hex },
    { label: "Not done", color: STATUS_META.missed.hex },
    { label: "Unlogged", color: "#d9d9d9" },
  ];

  // One hover surface for the whole plot: moving between bars never crosses a dead gap.
  function handleChartMouseMove(event: ReactMouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || buckets.length === 0) return;
    const x = Math.min(Math.max(event.clientX - rect.left, 0), rect.width - 0.001);
    const index = Math.min(buckets.length - 1, Math.floor((x / rect.width) * buckets.length));
    setActiveIndex((current) => (current === index ? current : index));
  }

  return (
    <section className="card-surface flex h-full flex-col rounded-lg p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
        <h2 className="font-display text-[23px] leading-none tracking-[-0.02em] text-foreground sm:text-[25px]">
          {isWeekly ? "Weekly rhythm" : "Daily rhythm"}
        </h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] font-medium text-muted-foreground">
          {legend.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-[2px]"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 flex h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 overflow-hidden rounded-md border border-border bg-white px-3.5 py-2 text-[12.5px] leading-snug sm:h-11 sm:flex-nowrap">
        {activeBucket ? (
          <>
            <span className="shrink-0 font-semibold text-foreground">{activeBucket.title}</span>
            <span className="min-w-0 truncate text-muted-foreground">
              {activeBucket.done} done · {activeBucket.cheat} cheat · {activeBucket.missed} not
              done · {activeBucket.unlogged} unlogged
            </span>
          </>
        ) : (
          <span className="font-semibold text-foreground">
            {rate === null ? "No judged tiles yet" : `Overall ${Math.round(rate * 100)}%`}
          </span>
        )}
      </div>

      <div className="mt-5 flex flex-1 gap-2.5 sm:gap-3">
        <div
          className="flex h-48 w-6 shrink-0 flex-col justify-between text-right text-[10.5px] leading-none text-muted-foreground/70 tabular-nums"
          aria-hidden="true"
        >
          <span>{maxSlots}</span>
          <span>{Math.round(maxSlots / 2)}</span>
          <span>0</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative h-48">
            {[0, 0.5, 1].map((fraction) => (
              <div
                key={fraction}
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border"
                style={{ top: `${fraction * 100}%` }}
                aria-hidden="true"
              />
            ))}
            <div
              className="absolute inset-0 flex items-end"
              onMouseMove={handleChartMouseMove}
              onMouseLeave={() => setActiveIndex(null)}
            >
              {buckets.map((bucket, index) => {
                const height = bucket.slots > 0 ? (bucket.slots / maxSlots) * 100 : 0;
                const hasActive = activeIndex === index;
                return (
                  <button
                    key={bucket.key}
                    type="button"
                    aria-label={bucketAriaLabel(bucket)}
                    data-active={hasActive}
                    onFocus={() => setActiveIndex(index)}
                    onBlur={() =>
                      setActiveIndex((current) => (current === index ? null : current))
                    }
                    className="flex h-full min-w-0 flex-1 cursor-default items-end px-[1.5px] outline-none transition-colors data-[active=true]:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 sm:px-[3px]"
                  >
                    <span
                      className="flex w-full flex-col-reverse overflow-hidden rounded-[2px] transition-[height] duration-300 ease-out"
                      style={{ height: `${height}%` }}
                    >
                      {bucket.done > 0 && (
                        <span
                          className="block min-h-0 w-full basis-0 bg-done"
                          style={{ flexGrow: bucket.done }}
                        />
                      )}
                      {bucket.cheat > 0 && (
                        <span
                          className="block min-h-0 w-full basis-0 bg-cheat"
                          style={{ flexGrow: bucket.cheat }}
                        />
                      )}
                      {bucket.missed > 0 && (
                        <span
                          className="block min-h-0 w-full basis-0 bg-missed"
                          style={{ flexGrow: bucket.missed }}
                        />
                      )}
                      {bucket.unlogged > 0 && (
                        <span
                          className="block min-h-0 w-full basis-0 bg-[#d9d9d9]"
                          style={{ flexGrow: bucket.unlogged }}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-2 flex" aria-hidden="true">
            {buckets.map((bucket, index) => (
              <span
                key={bucket.key}
                className={cn(
                  "min-w-0 flex-1 text-center text-[10.5px] leading-tight whitespace-nowrap text-muted-foreground/75",
                  activeIndex === index && "font-semibold text-foreground",
                )}
              >
                {(buckets.length - 1 - index) % step === 0 ? bucket.label : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function StatusMixCard({ counts }: { counts: Counts }) {
  const total = counts.done + counts.cheat + counts.missed;

  const radius = 56;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;
  let cursor = 0;
  const segments = MIX_ROWS.map(({ status }) => {
    const share = total > 0 ? counts[status] / total : 0;
    const length = share * circumference;
    const segment = { status, length, offset: cursor };
    cursor += length;
    return segment;
  }).filter((segment) => segment.length > 0);

  const swatchClass: Record<Status, string> = {
    done: "bg-done text-done-foreground",
    missed: "bg-missed text-missed-foreground",
    cheat: "bg-cheat text-cheat-foreground",
  };

  return (
    <section className="card-surface flex h-full flex-col rounded-lg p-5 sm:p-6">
      <h2 className="font-display text-[23px] leading-none tracking-[-0.02em] text-foreground sm:text-[25px]">
        How tiles landed
      </h2>

      <div className="mt-5 flex flex-1 flex-col items-center gap-5 sm:flex-row sm:gap-5">
        <div
          className="relative size-[160px] shrink-0"
          role="img"
          aria-label={`${counts.done} done, ${counts.cheat} cheat days and ${counts.missed} not done out of ${total} marked tiles.`}
        >
          <svg viewBox="0 0 160 160" className="size-full -rotate-90" aria-hidden="true">
            <circle cx="80" cy="80" r={radius} fill="none" stroke="#ebebeb" strokeWidth={strokeWidth} />
            {segments.map((segment) => (
              <circle
                key={segment.status}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={STATUS_META[segment.status].hex}
                strokeWidth={strokeWidth}
                strokeDasharray={`${segment.length} ${circumference - segment.length}`}
                strokeDashoffset={-segment.offset}
              />
            ))}
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <div className="text-center">
              <p className="font-display text-[34px] leading-none tracking-[-0.02em] text-foreground tabular-nums">
                {total}
              </p>
              <p className="mt-1.5 text-[11.5px] font-medium text-muted-foreground">
                tiles marked
              </p>
            </div>
          </div>
        </div>

        <div className="w-full min-w-0 flex-1 space-y-3.5">
          {MIX_ROWS.map(({ status, label }) => {
            const count = counts[status];
            const share = total > 0 ? Math.round((count / total) * 100) : 0;
            return (
              <div key={status} className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-sm",
                    swatchClass[status],
                  )}
                  aria-hidden="true"
                >
                  <StatusGlyph status={status} className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] leading-none font-semibold text-foreground">{label}</p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#ededed]">
                    <div
                      className="h-full rounded-[2px] transition-[width] duration-500"
                      style={{
                        width: `${share}%`,
                        backgroundColor: STATUS_META[status].hex,
                      }}
                    />
                  </div>
                </div>
                <div className="w-10 shrink-0 text-right">
                  <p className="font-display text-[18px] leading-none text-foreground tabular-nums">
                    {count}
                  </p>
                  <p className="mt-1 text-[11px] leading-none text-muted-foreground tabular-nums">
                    {share}%
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

    </section>
  );
}

function HabitBreakdownCard({
  summaries,
  onOpenHabit,
}: {
  summaries: HabitSummary[];
  onOpenHabit: (habitId: string) => void;
}) {
  const rows = [...summaries].sort(
    (a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.current - a.current,
  );

  return (
    <section className="card-surface flex h-full flex-col rounded-lg p-5 sm:p-6">
      <h2 className="font-display text-[23px] leading-none tracking-[-0.02em] text-foreground sm:text-[25px]">
        Habit by habit
      </h2>

      <div className="mt-4 hidden grid-cols-[40px_minmax(0,1fr)_124px_58px] items-center gap-4 px-3 pb-1 text-[11px] font-medium text-muted-foreground/80 sm:grid">
        <span aria-hidden="true" />
        <span>Habit</span>
        <span>Last 10 days</span>
        <span className="text-right">Consistency</span>
      </div>

      <div className="mt-2 flex-1 divide-y divide-border sm:mt-0">
        {rows.map((summary) => (
          <HabitRow
            key={summary.habit.id}
            summary={summary}
            onOpen={() => onOpenHabit(summary.habit.id)}
          />
        ))}
      </div>
    </section>
  );
}

function HabitRow({ summary, onOpen }: { summary: HabitSummary; onOpen: () => void }) {
  const { habit, counts, rate, strip } = summary;
  const Icon = getHabitIcon(habit.icon);
  const accent = getAccent(habit.accent);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group grid w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none sm:grid-cols-[40px_minmax(0,1fr)_124px_58px] sm:gap-4 sm:px-3"
    >
      <span
        className="grid size-9 place-items-center rounded-md text-white sm:size-10"
        style={{ backgroundColor: accent.hex }}
      >
        <Icon className="size-[18px]" strokeWidth={2.2} />
      </span>

      <span className="min-w-0">
        <span className="block truncate text-[14.5px] leading-tight font-semibold text-foreground">
          {habit.name}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] leading-tight text-muted-foreground">
          <span>{counts.done} done</span>
          <span className="text-border">·</span>
          <span>{counts.missed} not done</span>
          {counts.cheat > 0 && (
            <>
              <span className="text-border">·</span>
              <span>{counts.cheat} cheat</span>
            </>
          )}
        </span>
        <span className="mt-2 block h-1.5 w-full max-w-[260px] overflow-hidden rounded-[2px] bg-[#ededed]">
          <span
            className="block h-full rounded-[2px] transition-[width] duration-500"
            style={{ width: `${(rate ?? 0) * 100}%`, backgroundColor: accent.hex }}
          />
        </span>
      </span>

      <span className="hidden items-center gap-[3px] sm:flex" aria-hidden="true">
        {strip.slice(-10).map((day) => (
          <span
            key={day.date}
            title={`${formatShortDate(fromISODate(day.date))}: ${
              day.status
                ? STATUS_META[day.status].label
                : day.active
                  ? "Not marked"
                  : "Before the habit started"
            }`}
            className={cn(
              "size-[9px] shrink-0 rounded-[2px]",
              !day.active && "bg-transparent",
              day.active && !day.status && "bg-[#e3e3e3]",
              day.status === "done" && "bg-done",
              day.status === "missed" && "bg-missed",
              day.status === "cheat" && "bg-cheat",
            )}
          />
        ))}
      </span>

      <span className="flex items-center justify-end gap-1 font-display text-[20px] leading-none tracking-[-0.02em] text-foreground tabular-nums">
        {rate === null ? "—" : `${Math.round(rate * 100)}%`}
        <ChevronRight
          className="size-4 text-foreground/25 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground/55"
          strokeWidth={2.2}
        />
      </span>
    </button>
  );
}

function WeekdayCard({ weekdays }: { weekdays: WeekdaySummary[] }) {
  const withData = weekdays.filter(
    (day): day is WeekdaySummary & { rate: number } => day.rate !== null && day.judged > 0,
  );

  const best = withData.reduce<(WeekdaySummary & { rate: number }) | null>(
    (current, day) =>
      !current ||
      day.rate > current.rate ||
      (day.rate === current.rate && day.judged > current.judged)
        ? day
        : current,
    null,
  );
  return (
    <section className="card-surface flex h-full flex-col rounded-lg p-5 sm:p-6">
      <h2 className="font-display text-[23px] leading-none tracking-[-0.02em] text-foreground sm:text-[25px]">
        Best days
      </h2>

      <div className="mt-6 flex-1 space-y-4">
        {weekdays.map((day) => {
          const isBest = best?.index === day.index;
          return (
            <div
              key={day.index}
              className="grid grid-cols-[34px_minmax(0,1fr)_42px] items-center gap-3"
              title={`${day.longLabel}: ${day.counts.done} done, ${day.counts.missed} not done, ${day.counts.cheat} cheat`}
            >
              <span
                className={cn(
                  "text-[12.5px] font-semibold",
                  isBest ? "text-foreground" : "text-foreground/60",
                )}
              >
                {day.label}
              </span>
              <span className="block h-2.5 overflow-hidden rounded-[2px] bg-[#ededed]">
                {day.rate !== null && (
                  <span
                    className="block h-full rounded-[2px] transition-[width] duration-500"
                    style={{
                      width: `${day.rate * 100}%`,
                      backgroundColor: isBest ? "#FF7A45" : "#000000",
                    }}
                  />
                )}
              </span>
              <span
                className={cn(
                  "text-right text-[12.5px] font-semibold tabular-nums",
                  day.rate === null
                    ? "text-muted-foreground/50"
                    : isBest
                      ? "text-[#b44f23]"
                      : "text-foreground/70",
                )}
              >
                {day.rate === null ? "—" : `${Math.round(day.rate * 100)}%`}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
