import { Check, Cookie, X } from "lucide-react";

import type { Status } from "@/lib/types";

interface StatusGlyphProps {
  status: Status;
  className?: string;
}

/** The icon half of every status cue: tick for done, cross for not done, cookie for cheat day. */
export function StatusGlyph({ status, className }: StatusGlyphProps) {
  if (status === "done") {
    return <Check className={className} strokeWidth={3} aria-hidden="true" />;
  }
  if (status === "missed") {
    return <X className={className} strokeWidth={3} aria-hidden="true" />;
  }
  return <Cookie className={className} strokeWidth={2.4} aria-hidden="true" />;
}
