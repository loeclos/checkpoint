> This repo is fully AI generated. Nothing is guaranteed to work. Use common sense. The owner uses this for personal purposes, and doesn't care about the quality of the code.

# Checkpoint

**A tactile, local-first habit tracker built with Rust, Tauri, Tailwind CSS and shadcn/ui — with a Nix flake as its front door.**

Checkpoint turns your habits into a mosaic. Every day is a tile: **teal** for done, **berry** for not done, **yellow** for a cheat day. Add habits from the `+` button in the sidebar, right-click any day to mark it, and open Statistics to see how everything is stacking up.

![Checkpoint habit calendar](docs/screenshots/habit-calendar.png)

## Highlights

- **Habits live in the sidebar.** The **New habit** button sits at the top; every habit you add appears below it with its own icon, colour and current run. Right-click a habit to edit or delete it. Press **N** anywhere outside a form to create a new habit.
- **Fits small windows and half-screen snaps.** The desktop window can shrink down to 360 × 480. On narrow screens the sidebar becomes a slide-in sheet, the top bar turns white with a menu button and a yellow add button, and all pages scroll without horizontal cut-off.
- **A calendar for every habit.** Click a habit to open its month view. Flat tiles sit close together and use colour, an icon and a word, so status is never carried by colour alone.
- **Right-click to mark a day.** The context menu sets **Done** (teal tick), **Not done** (berry cross), **Cheat day** (yellow cookie) or clears the day. Left-click selects a day for touch and keyboard users, with the same actions in the bar under the calendar.
- **Today at a glance.** The day bar under each calendar starts on today, so marking today takes one click. The sidebar footer shows how many habits are done today, plus a small strip of today's tiles.
- **A real statistics dashboard.** Consistency, perfect days, best current run, cheat days, a stacked daily/weekly rhythm chart, a status-mix donut, per-habit breakdown with 10-day strips, and weekday patterns. Switch between **30 days**, **90 days** and **All time**.
- **Local-first and quiet.** Habits and day entries are stored in SQLite on your machine. No accounts, no telemetry, no network requests. Fonts are bundled offline.
- **Fast.** Vite builds the UI in about 300 ms; the UI is a single small React app with no charting or animation libraries; Rust handles storage directly through Tauri commands.
- **NixOS-centered.** `nix run .` builds and launches the app. `nix build .#` produces the release binary, desktop entry and icon. The dev shell contains Rust, Node, `cargo-tauri`, WebKitGTK and every native dependency.

## Screenshots

| Right-click a day | Statistics |
| --- | --- |
| ![Context menu on a calendar day](docs/screenshots/context-menu.png) | ![Statistics dashboard](docs/screenshots/statistics.png) |

| New habit | Empty tracker |
| --- | --- |
| ![New habit dialog](docs/screenshots/new-habit-dialog.png) | ![Empty state](docs/screenshots/empty-state.png) |

More in [`docs/screenshots/`](docs/screenshots): [sidebar habit menu](docs/screenshots/sidebar-menu.png), [statistics in detail](docs/screenshots/statistics-detail.png), [mobile habit view](docs/screenshots/mobile-habit.png), [mobile navigation](docs/screenshots/mobile-navigation.png), [mobile statistics](docs/screenshots/mobile-statistics.png), and the real Tauri window under Xvfb — [habit view](docs/screenshots/native-habit.png) and [right-click menu](docs/screenshots/native-context-menu.png).

## Run it on NixOS

The flake is pinned to `nixos-26.11` in `flake.lock` and supports `x86_64-linux` and `aarch64-linux`. Flakes must be enabled.

```bash
# Build and launch straight from the flake
nix run .

# Or build the release package and run it yourself
nix build .
./result/bin/checkpoint
```

The package includes:

- `bin/checkpoint` — the Tauri desktop app, wrapped with its GSettings schemas, GIO modules and GDK pixbuf loaders
- `share/applications/dev.checkpoint.habits.desktop` — a desktop entry named **Checkpoint**
- `share/icons/hicolor/512x512/apps/checkpoint.png` — the app icon

The release build enables Tauri's `custom-protocol` Cargo feature, so the frontend is embedded in the binary. It runs standalone and never needs the Vite dev server; the Tauri CLI turns the same feature on for `tauri build`.

The first build compiles WebKitGTK bindings and the Rust backend, so expect a few minutes on a cold cache. Later builds reuse the Nix store.

### Install it through your NixOS configuration

Add Checkpoint as a flake input and put its package in `environment.systemPackages` (Home Manager works the same way):

```nix
{
  inputs.checkpoint.url = "github:your-org/checkpoint"; # or "path:/home/you/Projects/checkpoint"

  outputs = { nixpkgs, checkpoint, ... }: {
    nixosConfigurations.your-host = nixpkgs.lib.nixosSystem {
      modules = [
        ({ pkgs, ... }: {
          environment.systemPackages = [
            checkpoint.packages.${pkgs.stdenv.hostPlatform.system}.default
          ];
        })
      ];
    };
  };
}
```

### Flake outputs

| Output | What it is |
| --- | --- |
| `packages.<system>.default` | Release build of Checkpoint (frontend built offline with `importNpmLock` and embedded via `custom-protocol`, Rust built with `cargoLock`, system `sqlite` linked through nixpkgs' cargo hook) |
| `apps.<system>.default` | `nix run` entry point |
| `devShells.<system>.default` | Rust, Cargo, `cargo-tauri`, Node 24, `pkg-config`, `wrapGAppsHook4` and the WebKitGTK/GTK stack |
| `formatter.<system>` | `nixfmt` |

> **Wayland / NVIDIA note:** if WebKitGTK shows a blank window on a particular GPU driver, launch with `WEBKIT_DISABLE_DMABUF_RENDERER=1 checkpoint`.

## Development

```bash
nix develop
npm install

# Desktop app with live reload (Rust + Vite + SQLite)
npm run tauri dev

# Browser-only preview at http://127.0.0.1:1420
npm run dev
```

The browser preview is for working on the UI without rebuilding Rust. It runs the same data layer against `localStorage`, seeded with four sample habits. The real app starts empty and stores everything in SQLite; use **Try sample data** or **Load sample mosaic** in the sidebar's tracker menu to fill it in.

```bash
# Frontend unit tests (Vitest)
npm test

# Backend tests (in-memory SQLite)
(cd src-tauri && cargo test)

# Type-check and production frontend build
npm run build
```

## How tracking works

| Tile | Status | Counts as a win? | Keeps a run alive? | In consistency? |
| --- | --- | --- | --- | --- |
| Teal tick | Done | Yes | Yes | Yes (numerator) |
| Berry cross | Not done | No | No | Yes (denominator) |
| Yellow cookie | Cheat day | No | Yes | No |
| Empty | Not marked yet | No | No | No |

- **Current run** — consecutive done or cheat days ending today. If today is not marked yet, the run is still counted through yesterday; a miss resets it to zero.
- **Best run** — the longest calendar-consecutive run of done or cheat days of all time.
- **Consistency** — `done ÷ (done + not done)`. Cheat days and unmarked days are left out, so a planned pause never dents your rate.
- **Perfect day** — a day on which every habit that already existed was marked done.
- **Future days** are locked. Past days can be backfilled at any time.
- **Cheat days** are deliberately framed as planned rest: they keep the run alive without pretending you did the habit.

## Data & privacy

- The desktop app keeps its database at `~/.local/share/dev.checkpoint.habits/checkpoint.db` (honouring `$XDG_DATA_HOME`). The folder is created on first launch and the schema is applied automatically.
- Upgrading from Tessera: an existing `~/.local/share/dev.tessera.habits/tessera.db` is copied to the new location on first launch. An existing Checkpoint database is never overwritten.
- The browser preview uses the `checkpoint.preview.v1` key in `localStorage`; data saved under the old `tessera.preview.v1` key is carried over automatically.
- **Reset all data** in the sidebar's tracker menu deletes every habit and entry after a confirmation. Deleting a habit removes its calendar entries with it (`ON DELETE CASCADE`).
- Checkpoint makes no network calls at runtime and includes no analytics or crash reporting.

## Project layout

```text
checkpoint/
├── flake.nix / flake.lock        Nix package, app, dev shell and formatter
├── packaging/                    Desktop entry installed by the Nix package
├── src/                          React + TypeScript frontend
│   ├── assets/fonts/             GeneralSans-Medium.woff2 + Switzer-Regular.woff2
│   ├── components/
│   │   ├── ui/                   shadcn/ui primitives (Radix + Tailwind v4)
│   │   ├── Sidebar.tsx           + button, habits, Statistics, today strip, tracker menu
│   │   ├── HabitPage.tsx         Header, quick-mark controls and metric ledger
│   │   ├── HabitCalendar.tsx     Month grid, day tiles, right-click menu, selected-day bar
│   │   ├── StatsPage.tsx         Dashboard, rhythm chart, donut, leaderboard, weekday card
│   │   ├── HabitDialog.tsx       Create / edit habit dialog
│   │   └── EmptyState.tsx        First-run and loading / error screens
│   └── lib/
│       ├── backend.ts            Tauri IPC adapter + localStorage web adapter
│       ├── stats.ts              Pure streak, consistency and range maths (+ tests)
│       ├── date.ts               Local-time calendar helpers
│       ├── demo.ts               Deterministic sample mosaic
│       └── habit-meta.ts         Icons, accent colours and status metadata
├── src-tauri/                    Rust backend
│   ├── src/db.rs                 SQLite schema, commands and unit tests
│   ├── src/lib.rs                Tauri commands and app setup
│   ├── tauri.conf.json
│   └── icons/                    App icon set generated from source.svg
└── docs/screenshots/             Screenshots used in this README
```

## Stack

- **Rust + Tauri 2** — native window, IPC commands, SQLite via `rusqlite` (bundled in dev, system SQLite in the Nix package), `chrono`, `uuid`
- **React 19 + TypeScript** — small component tree and pure calculation modules
- **Vite 8** — dev server and production build
- **Tailwind CSS v4 + shadcn/ui** — Radix primitives, `class-variance-authority`, `tailwind-merge`, `lucide-react`, `sonner`
- **Typography** — General Sans Medium for headings and UI numbers, Switzer Regular for body text, self-hosted from `src/assets/fonts/` (extracted from the complete font archives in the project root)
- **Tests** — Vitest for the statistics/date logic, Rust unit tests against in-memory SQLite

## Design notes

The product idea is a mosaic: a year of small wins, laid tile by tile. The canvas is plain white, the sidebar is a single solid black column, and the day grid sits close together as flat colour tiles with no bevels or pill shapes. The palette is shared with Acre: berry `#A13D63`, yellow `#F1D302`, teal `#62BBC1`, black and white, with small radii and no gradients. Headings and UI numbers use General Sans Medium; body copy uses Switzer Regular. Accent colours belong to habit icons; **teal, berry and yellow are reserved for day statuses** so they stay instantly readable. Text is black, today's tile gets a black outline, the selected tile gets a yellow one, and every action that changes state gives immediate feedback. The Today panel in the sidebar sits over the habit list with a frosted, blurred backdrop.

## License

MIT
