import type { ReactNode } from "react";
import { Check, Cookie, FlaskConical, Plus, RefreshCw, TriangleAlert, X } from "lucide-react";

import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  onCreate: () => void;
  onSeedDemo: () => void;
  busy?: boolean;
}

export function EmptyState({ onCreate, onSeedDemo, busy = false }: EmptyStateProps) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1080px] flex-col items-center justify-center px-5 py-14 text-center sm:px-8">
      <div
        className="mb-8 grid grid-cols-3 gap-2 sm:gap-2.5"
        role="group"
        aria-label="A small mosaic of day tiles"
      >
        <MosaicTile className="tile tile-done">
          <Check className="size-7 sm:size-8" strokeWidth={3} />
        </MosaicTile>
        <MosaicTile className="tile tile-empty">
          <span className="size-1.5 rounded-full bg-[#d4d4d4]" />
        </MosaicTile>
        <MosaicTile className="tile tile-cheat">
          <Cookie className="size-7 sm:size-8" strokeWidth={2.4} />
        </MosaicTile>

        <MosaicTile className="tile tile-empty">
          <span className="size-1.5 rounded-full bg-[#d4d4d4]" />
        </MosaicTile>
        <button
          type="button"
          onClick={onCreate}
          aria-label="Create your first habit"
          className="tile grid size-[68px] place-items-center rounded-md bg-persimmon text-black transition-[transform,background-color] hover:scale-[1.03] hover:bg-[#ff8a5a] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97] sm:size-[84px]"
        >
          <Plus className="size-8 sm:size-9" strokeWidth={2.8} />
        </button>
        <MosaicTile className="tile tile-empty">
          <span className="size-1.5 rounded-full bg-[#d4d4d4]" />
        </MosaicTile>

        <MosaicTile className="tile tile-missed">
          <X className="size-7 sm:size-8" strokeWidth={3} />
        </MosaicTile>
        <MosaicTile className="tile tile-empty">
          <span className="size-1.5 rounded-full bg-[#d4d4d4]" />
        </MosaicTile>
        <MosaicTile className="tile tile-done">
          <Check className="size-7 sm:size-8" strokeWidth={3} />
        </MosaicTile>
      </div>

      <h1 className="max-w-3xl text-balance font-display text-[38px] leading-[1.04] tracking-[-0.02em] text-foreground sm:text-[54px]">
        A year of small wins, laid tile by tile.
      </h1>
      <p className="mt-4 max-w-[520px] text-pretty text-[15px] leading-relaxed text-muted-foreground sm:text-[16px]">
        Add a habit, mark each day, and watch your streaks and statistics take shape.
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
        <Button type="button" size="lg" variant="brand" onClick={onCreate}>
          <Plus strokeWidth={2.6} />
          Create your first habit
        </Button>
        <Button type="button" size="lg" variant="outline" onClick={onSeedDemo} disabled={busy}>
          <FlaskConical />
          {busy ? "Laying tiles…" : "Try sample data"}
        </Button>
      </div>
    </div>
  );
}

function MosaicTile({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className={`grid size-[68px] place-items-center rounded-md sm:size-[84px] ${className ?? ""}`}
    >
      {children}
    </div>
  );
}

export function LoadingScreen() {
  return (
    <div className="canvas-surface grid min-h-dvh place-items-center p-6">
      <p className="font-display text-[28px] text-foreground">Setting out your tiles…</p>
    </div>
  );
}

export function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="canvas-surface grid min-h-dvh place-items-center p-6">
      <div className="card-surface w-full max-w-md rounded-lg p-7 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-md border border-border bg-white text-missed">
          <TriangleAlert className="size-5" strokeWidth={2.2} />
        </div>
        <h1 className="mt-4 font-display text-[28px] leading-tight tracking-[-0.02em] text-foreground">
          Checkpoint couldn&apos;t open its notebook
        </h1>
        <p className="mt-2 text-sm leading-relaxed break-words text-muted-foreground">
          {message}
        </p>
        <Button type="button" className="mt-5" onClick={onRetry}>
          <RefreshCw />
          Try again
        </Button>
      </div>
    </div>
  );
}
