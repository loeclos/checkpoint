import {
  Bed,
  Bike,
  BookOpen,
  Brain,
  Coffee,
  Code,
  Droplets,
  Dumbbell,
  Footprints,
  HeartPulse,
  Leaf,
  Moon,
  Music,
  Pencil,
  Salad,
  Sparkles,
  Sun,
  type LucideIcon,
} from "lucide-react";

import type { Status } from "@/lib/types";

export interface HabitAccent {
  key: string;
  label: string;
  hex: string;
  soft: string;
}

/** Accent colours belong to habits (identity). Status colours are reserved for days. */
export const HABIT_ACCENTS: HabitAccent[] = [
  { key: "tide", label: "Teal", hex: "#62BBC1", soft: "#E4F4F5" },
  { key: "iris", label: "Berry", hex: "#A13D63", soft: "#F6E7EC" },
  { key: "coral", label: "Sun", hex: "#F1D302", soft: "#FBF5CC" },
  { key: "berry", label: "Plum", hex: "#7A2746", soft: "#F1E1E7" },
  { key: "moss", label: "Deep teal", hex: "#2F848B", soft: "#E0F1F2" },
  { key: "slate", label: "Ink", hex: "#000000", soft: "#ECECEC" },
];

const DEFAULT_ACCENT = HABIT_ACCENTS[0];

export function getAccent(key: string): HabitAccent {
  return HABIT_ACCENTS.find((accent) => accent.key === key) ?? DEFAULT_ACCENT;
}

export interface HabitIconOption {
  key: string;
  label: string;
  Icon: LucideIcon;
}

export const HABIT_ICONS: HabitIconOption[] = [
  { key: "book-open", label: "Read", Icon: BookOpen },
  { key: "sun", label: "Morning", Icon: Sun },
  { key: "droplets", label: "Water", Icon: Droplets },
  { key: "moon", label: "Evening", Icon: Moon },
  { key: "dumbbell", label: "Move", Icon: Dumbbell },
  { key: "brain", label: "Learn", Icon: Brain },
  { key: "footprints", label: "Walk", Icon: Footprints },
  { key: "heart-pulse", label: "Health", Icon: HeartPulse },
  { key: "coffee", label: "Morning cup", Icon: Coffee },
  { key: "pencil", label: "Write", Icon: Pencil },
  { key: "music", label: "Music", Icon: Music },
  { key: "bike", label: "Cycle", Icon: Bike },
  { key: "salad", label: "Eat well", Icon: Salad },
  { key: "bed", label: "Sleep", Icon: Bed },
  { key: "code", label: "Code", Icon: Code },
  { key: "leaf", label: "Mindful", Icon: Leaf },
];

const ICON_MAP: Record<string, LucideIcon> = Object.fromEntries(
  HABIT_ICONS.map((option) => [option.key, option.Icon]),
);

export function getHabitIcon(key: string): LucideIcon {
  return ICON_MAP[key] ?? Sparkles;
}

export interface StatusMeta {
  label: string;
  /** Ink-friendly text for use on a soft tinted chip. */
  hex: string;
  tileClass: string;
}

export const STATUS_META: Record<Status, StatusMeta> = {
  done: {
    label: "Done",
    hex: "#1F5F64",
    tileClass: "tile tile-done",
  },
  missed: {
    label: "Not done",
    hex: "#7A2746",
    tileClass: "tile tile-missed",
  },
  cheat: {
    label: "Cheat day",
    hex: "#5C5000",
    tileClass: "tile tile-cheat",
  },
};
