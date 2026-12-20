import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface MetricCellProps {
  label: string;
  value: ReactNode;
  unit?: string;
  /** Only for essential context — most cells need no note at all. */
  note?: string;
  icon: ReactNode;
  /** Text colour for the icon; the chip itself always stays white with a neutral border. */
  iconClass?: string;
}

/** One compartment of a connected ledger strip. */
export function MetricCell({ label, value, unit, note, icon, iconClass }: MetricCellProps) {
  return (
    <div className="flex min-h-[96px] flex-col bg-white p-3.5">
      <div className="flex items-start justify-between gap-2">
        <span className="font-display text-[11px] leading-tight text-smoke">
          {label}
        </span>
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-md bg-mist",
            iconClass,
          )}
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>
      <div className="mt-2.5">
        <p className="flex items-baseline gap-1.5 font-display text-[28px] leading-none tracking-[-0.025em] text-foreground">
          <span>{value}</span>
          {unit && (
            <span className="font-sans text-[13px] font-medium tracking-normal text-muted-foreground">
              {unit}
            </span>
          )}
        </p>
        {note && (
          <p className="mt-1.5 text-[12.5px] leading-snug text-muted-foreground">{note}</p>
        )}
      </div>
    </div>
  );
}
