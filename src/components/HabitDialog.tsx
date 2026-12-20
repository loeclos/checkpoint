import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getAccent,
  getHabitIcon,
  HABIT_ACCENTS,
  HABIT_ICONS,
} from "@/lib/habit-meta";
import type { Habit, HabitInput } from "@/lib/types";
import { cn, getErrorMessage } from "@/lib/utils";

interface HabitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  habit: Habit | null;
  onSave: (input: HabitInput) => Promise<void>;
}

const DEFAULT_ICON = "book-open";
const DEFAULT_ACCENT = "tide";

export function HabitDialog({ open, onOpenChange, habit, onSave }: HabitDialogProps) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState(DEFAULT_ICON);
  const [accent, setAccent] = useState(DEFAULT_ACCENT);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(habit?.name ?? "");
    setIcon(habit?.icon ?? DEFAULT_ICON);
    setAccent(habit?.accent ?? DEFAULT_ACCENT);
    setError(null);
    setSaving(false);
  }, [open, habit]);

  const PreviewIcon = getHabitIcon(icon);
  const previewAccent = getAccent(accent);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give your habit a name first.");
      nameRef.current?.focus();
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({ name: trimmed, icon, accent });
    } catch (caught) {
      setError(getErrorMessage(caught));
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!saving) onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-[520px]">
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>{habit ? "Edit habit" : "New habit"}</DialogTitle>
            <DialogDescription className="sr-only">
              {habit ? "Edit this habit." : "Create a new habit."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-3 rounded-md border border-border bg-mist px-4 py-3">
            <span
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-md",
                previewAccent.key === "coral" ? "text-ink" : "text-white",
              )}
              style={{ backgroundColor: previewAccent.hex }}
            >
              <PreviewIcon className="size-5" strokeWidth={2.2} />
            </span>
            <p className="min-w-0 truncate font-display text-[19px] leading-tight tracking-[-0.01em] text-foreground">
              {name.trim() || "Your new habit"}
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="habit-name">Name</Label>
            <Input
              ref={nameRef}
              id="habit-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Walk after dinner"
              maxLength={60}
              autoFocus
              autoComplete="off"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "habit-name-error" : undefined}
            />
            {error && (
              <p id="habit-name-error" role="alert" className="text-[13px] font-medium text-destructive">
                {error}
              </p>
            )}
          </div>

          <fieldset className="grid gap-2.5">
            <legend className="font-display mb-1 text-[12px] text-ink">Icon</legend>
            <div className="grid grid-cols-8 gap-1.5 sm:gap-2">
              {HABIT_ICONS.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-pressed={icon === key}
                  onClick={() => setIcon(key)}
                  className={cn(
                    "grid aspect-square place-items-center rounded-md border transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
                    icon === key
                      ? "border-foreground bg-spruce text-white"
                      : "border-border bg-white text-foreground/60 hover:border-foreground/30 hover:bg-accent hover:text-foreground",
                  )}
                >
                  <Icon className="size-[18px]" strokeWidth={2.1} />
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="grid gap-2.5">
            <legend className="font-display mb-1 text-[12px] text-ink">Colour</legend>
            <div className="flex flex-wrap gap-2.5">
              {HABIT_ACCENTS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  title={option.label}
                  aria-label={option.label}
                  aria-pressed={accent === option.key}
                  onClick={() => setAccent(option.key)}
                  className={cn(
                    "grid size-9 place-items-center rounded-md border-2 transition-transform focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
                    accent === option.key
                      ? "scale-110 border-foreground"
                      : "border-transparent hover:scale-105",
                  )}
                  style={{ backgroundColor: option.hex }}
                >
                  {accent === option.key && (
                    <Check
                      className={cn("size-4", option.key === "coral" ? "text-ink" : "text-white")}
                      strokeWidth={2.6}
                    />
                  )}
                </button>
              ))}
            </div>
          </fieldset>

          <DialogFooter className="mt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !name.trim()}>
              {saving ? "Saving…" : habit ? "Save changes" : "Create habit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
