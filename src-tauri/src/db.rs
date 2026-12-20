use std::path::Path;
use std::time::Duration;

use chrono::{Duration as ChronoDuration, Local, NaiveDate, SecondsFormat};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

const STATUSES: [&str; 3] = ["done", "missed", "cheat"];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Habit {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub accent: String,
    pub created_at: String,
    pub position: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub habit_id: String,
    pub date: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub habits: Vec<Habit>,
    pub entries: Vec<Entry>,
}

fn db_err(error: impl std::fmt::Display) -> String {
    format!("Local database error: {error}")
}

/// Opens (or creates) the SQLite database at `path` and makes sure the schema is ready.
pub fn open(path: &Path) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(db_err)?;
    configure(&conn)?;
    Ok(conn)
}

#[cfg(test)]
pub fn open_in_memory() -> Result<Connection, String> {
    let conn = Connection::open_in_memory().map_err(db_err)?;
    configure(&conn)?;
    Ok(conn)
}

fn configure(conn: &Connection) -> Result<(), String> {
    conn.busy_timeout(Duration::from_secs(5)).map_err(db_err)?;
    conn.execute_batch(
        "
        PRAGMA foreign_keys = ON;
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;

        CREATE TABLE IF NOT EXISTS habits (
            id          TEXT PRIMARY KEY NOT NULL,
            name        TEXT NOT NULL,
            icon        TEXT NOT NULL,
            accent      TEXT NOT NULL,
            created_at  TEXT NOT NULL,
            position    INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS entries (
            habit_id    TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
            date        TEXT NOT NULL,
            status      TEXT NOT NULL CHECK (status IN ('done', 'missed', 'cheat')),
            PRIMARY KEY (habit_id, date)
        );

        CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(date);
        ",
    )
    .map_err(db_err)
}

fn map_habit(row: &Row<'_>) -> rusqlite::Result<Habit> {
    Ok(Habit {
        id: row.get(0)?,
        name: row.get(1)?,
        icon: row.get(2)?,
        accent: row.get(3)?,
        created_at: row.get(4)?,
        position: row.get(5)?,
    })
}

fn clean_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Give your habit a name first.".into());
    }
    if trimmed.chars().count() > 60 {
        return Err("Keep the habit name to 60 characters or fewer.".into());
    }
    Ok(trimmed.to_string())
}

fn clean_token(value: &str, what: &str, max_len: usize) -> Result<String, String> {
    let trimmed = value.trim();
    if trimmed.is_empty() || trimmed.chars().count() > max_len {
        return Err(format!("Pick a {what} for this habit."));
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(format!("That {what} isn't supported."));
    }
    Ok(trimmed.to_string())
}

fn validate_date(date: &str) -> Result<NaiveDate, String> {
    let parsed = NaiveDate::parse_from_str(date, "%Y-%m-%d")
        .map_err(|_| "Dates need to look like 2026-12-19.".to_string())?;
    if parsed > Local::now().date_naive() {
        return Err("You can't mark a day that hasn't happened yet.".into());
    }
    Ok(parsed)
}

fn validate_status(status: &str) -> Result<(), String> {
    if STATUSES.contains(&status) {
        Ok(())
    } else {
        Err("Unknown day status. Use done, missed, or cheat.".into())
    }
}

pub fn load_snapshot(conn: &Connection) -> Result<Snapshot, String> {
    let mut habits_stmt = conn
        .prepare(
            "SELECT id, name, icon, accent, created_at, position
             FROM habits
             ORDER BY position ASC, created_at ASC",
        )
        .map_err(db_err)?;
    let habits = habits_stmt
        .query_map([], map_habit)
        .map_err(db_err)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(db_err)?;

    let mut entries_stmt = conn
        .prepare("SELECT habit_id, date, status FROM entries ORDER BY date ASC")
        .map_err(db_err)?;
    let entries = entries_stmt
        .query_map([], |row| {
            Ok(Entry {
                habit_id: row.get(0)?,
                date: row.get(1)?,
                status: row.get(2)?,
            })
        })
        .map_err(db_err)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(db_err)?;

    Ok(Snapshot { habits, entries })
}

pub fn create_habit(
    conn: &Connection,
    name: &str,
    icon: &str,
    accent: &str,
) -> Result<Habit, String> {
    let name = clean_name(name)?;
    let icon = clean_token(icon, "icon", 32)?;
    let accent = clean_token(accent, "color", 24)?;

    let position: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(position), 0) + 1 FROM habits",
            [],
            |row| row.get(0),
        )
        .map_err(db_err)?;
    let id = Uuid::new_v4().to_string();
    let created_at = Local::now().to_rfc3339_opts(SecondsFormat::Secs, false);

    conn.execute(
        "INSERT INTO habits (id, name, icon, accent, created_at, position)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, name, icon, accent, created_at, position],
    )
    .map_err(db_err)?;

    Ok(Habit {
        id,
        name,
        icon,
        accent,
        created_at,
        position,
    })
}

pub fn update_habit(
    conn: &Connection,
    id: &str,
    name: &str,
    icon: &str,
    accent: &str,
) -> Result<Habit, String> {
    let name = clean_name(name)?;
    let icon = clean_token(icon, "icon", 32)?;
    let accent = clean_token(accent, "color", 24)?;

    let existing: Option<(String, i64)> = conn
        .query_row(
            "SELECT created_at, position FROM habits WHERE id = ?1",
            params![id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(db_err)?;

    let (created_at, position) =
        existing.ok_or_else(|| "That habit no longer exists.".to_string())?;

    conn.execute(
        "UPDATE habits SET name = ?1, icon = ?2, accent = ?3 WHERE id = ?4",
        params![name, icon, accent, id],
    )
    .map_err(db_err)?;

    Ok(Habit {
        id: id.to_string(),
        name,
        icon,
        accent,
        created_at,
        position,
    })
}

pub fn delete_habit(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM habits WHERE id = ?1", params![id])
        .map_err(db_err)?;
    Ok(())
}

pub fn set_entry(
    conn: &Connection,
    habit_id: &str,
    date: &str,
    status: &str,
) -> Result<Entry, String> {
    validate_status(status)?;
    validate_date(date)?;

    let exists: bool = conn
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM habits WHERE id = ?1)",
            params![habit_id],
            |row| row.get(0),
        )
        .map_err(db_err)?;
    if !exists {
        return Err("That habit no longer exists.".into());
    }

    conn.execute(
        "INSERT INTO entries (habit_id, date, status)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(habit_id, date) DO UPDATE SET status = excluded.status",
        params![habit_id, date, status],
    )
    .map_err(db_err)?;

    Ok(Entry {
        habit_id: habit_id.to_string(),
        date: date.to_string(),
        status: status.to_string(),
    })
}

pub fn clear_entry(conn: &Connection, habit_id: &str, date: &str) -> Result<(), String> {
    NaiveDate::parse_from_str(date, "%Y-%m-%d")
        .map_err(|_| "Dates need to look like 2026-12-19.".to_string())?;
    conn.execute(
        "DELETE FROM entries WHERE habit_id = ?1 AND date = ?2",
        params![habit_id, date],
    )
    .map_err(db_err)?;
    Ok(())
}

/// Tiny deterministic RNG (xorshift64*) so sample data looks the same on every run.
struct Rng(u64);

impl Rng {
    fn new(seed: u64) -> Self {
        Self(if seed == 0 { 0x9E37_79B9_7F4A_7C15 } else { seed })
    }

    fn next_f64(&mut self) -> f64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        let value = x.wrapping_mul(0x2545_F491_4F6C_DD1D);
        (value >> 11) as f64 / (1u64 << 53) as f64
    }
}

struct HabitSeed {
    name: &'static str,
    icon: &'static str,
    accent: &'static str,
    age_days: i64,
    done: f64,
    cheat: f64,
    missed: f64,
    /// The most recent N days are forced to "done" so current runs feel alive.
    force_done_days: i64,
    /// Fixed recent tiles (days ago, status) so every calendar shows all three colours.
    recent: &'static [(i64, &'static str)],
    today: Option<&'static str>,
}

/// Days before today when every habit is done, guaranteeing a few perfect days.
const PERFECT_DAYS_AGO: [i64; 3] = [16, 19, 24];

const HABIT_SEEDS: [HabitSeed; 4] = [
    HabitSeed {
        name: "Read 20 pages",
        icon: "book-open",
        accent: "tide",
        age_days: 84,
        done: 0.78,
        cheat: 0.05,
        missed: 0.15,
        force_done_days: 5,
        recent: &[(7, "cheat"), (10, "missed"), (13, "cheat"), (15, "missed")],
        today: Some("done"),
    },
    HabitSeed {
        name: "Morning stretch",
        icon: "sun",
        accent: "coral",
        age_days: 72,
        done: 0.70,
        cheat: 0.08,
        missed: 0.18,
        force_done_days: 3,
        recent: &[(5, "cheat"), (8, "missed"), (11, "cheat"), (14, "missed")],
        today: Some("done"),
    },
    HabitSeed {
        name: "Drink 2L water",
        icon: "droplets",
        accent: "iris",
        age_days: 60,
        done: 0.66,
        cheat: 0.07,
        missed: 0.22,
        force_done_days: 2,
        recent: &[(4, "missed"), (7, "cheat"), (10, "missed"), (13, "cheat")],
        today: None,
    },
    HabitSeed {
        name: "No late-night scroll",
        icon: "moon",
        accent: "berry",
        age_days: 46,
        done: 0.58,
        cheat: 0.11,
        missed: 0.25,
        force_done_days: 1,
        recent: &[
            (3, "cheat"),
            (6, "missed"),
            (9, "missed"),
            (12, "cheat"),
            (15, "missed"),
        ],
        today: Some("cheat"),
    },
];

/// Fills an empty tracker with four starter habits and a couple of months of history.
pub fn seed_demo(conn: &mut Connection) -> Result<Snapshot, String> {
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM habits", [], |row| row.get(0))
        .map_err(db_err)?;
    if count > 0 {
        return Err("Sample data can only be loaded while your habit list is empty.".into());
    }

    let now = Local::now();
    let today = now.date_naive();
    let tx = conn.transaction().map_err(db_err)?;

    for (index, seed) in HABIT_SEEDS.iter().enumerate() {
        let id = Uuid::new_v4().to_string();
        let created_at = (now - ChronoDuration::days(seed.age_days))
            .to_rfc3339_opts(SecondsFormat::Secs, false);

        tx.execute(
            "INSERT INTO habits (id, name, icon, accent, created_at, position)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                id,
                seed.name,
                seed.icon,
                seed.accent,
                created_at,
                index as i64 + 1
            ],
        )
        .map_err(db_err)?;

        let mut rng = Rng::new(
            0x9E37_79B9_7F4A_7C15u64
                ^ (index as u64 + 1).wrapping_mul(0xD1B5_4A32_D192_ED03),
        );

        let mut day = today - ChronoDuration::days(seed.age_days);
        while day < today {
            let days_ago = (today - day).num_days();
            let fixed = seed
                .recent
                .iter()
                .find(|(offset, _)| *offset == days_ago)
                .map(|(_, status)| *status);
            let status = if days_ago <= seed.force_done_days {
                Some("done")
            } else if let Some(status) = fixed {
                Some(status)
            } else if PERFECT_DAYS_AGO.contains(&days_ago) {
                Some("done")
            } else {
                let roll = rng.next_f64();
                if roll < seed.done {
                    Some("done")
                } else if roll < seed.done + seed.cheat {
                    Some("cheat")
                } else if roll < seed.done + seed.cheat + seed.missed {
                    Some("missed")
                } else {
                    None
                }
            };

            if let Some(status) = status {
                tx.execute(
                    "INSERT INTO entries (habit_id, date, status) VALUES (?1, ?2, ?3)",
                    params![id, day.format("%Y-%m-%d").to_string(), status],
                )
                .map_err(db_err)?;
            }
            day = day
                .succ_opt()
                .ok_or_else(|| "Could not build sample dates.".to_string())?;
        }

        if let Some(status) = seed.today {
            tx.execute(
                "INSERT INTO entries (habit_id, date, status) VALUES (?1, ?2, ?3)",
                params![id, today.format("%Y-%m-%d").to_string(), status],
            )
            .map_err(db_err)?;
        }
    }

    tx.commit().map_err(db_err)?;
    load_snapshot(conn)
}

/// Removes every habit and entry. Used by "Start over" in the sidebar.
pub fn reset_all(conn: &mut Connection) -> Result<Snapshot, String> {
    let tx = conn.transaction().map_err(db_err)?;
    tx.execute("DELETE FROM entries", []).map_err(db_err)?;
    tx.execute("DELETE FROM habits", []).map_err(db_err)?;
    tx.commit().map_err(db_err)?;
    load_snapshot(conn)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn today_date() -> NaiveDate {
        Local::now().date_naive()
    }

    fn today_string() -> String {
        today_date().format("%Y-%m-%d").to_string()
    }

    fn status_of(snapshot: &Snapshot, habit_id: &str, date: &str) -> Option<String> {
        snapshot
            .entries
            .iter()
            .find(|entry| entry.habit_id == habit_id && entry.date == date)
            .map(|entry| entry.status.clone())
    }

    #[test]
    fn habit_lifecycle_and_cascade() {
        let conn = open_in_memory().unwrap();

        let first = create_habit(&conn, "  Read 20 pages  ", "book-open", "tide").unwrap();
        assert_eq!(first.name, "Read 20 pages");
        assert_eq!(first.position, 1);

        let second = create_habit(&conn, "Stretch", "sun", "coral").unwrap();
        assert_eq!(second.position, 2);

        let today = today_string();
        set_entry(&conn, &first.id, &today, "done").unwrap();

        let updated = update_habit(&conn, &first.id, "Read 30 pages", "book", "iris").unwrap();
        assert_eq!(updated.name, "Read 30 pages");
        assert_eq!(updated.position, 1);
        assert_eq!(updated.created_at, first.created_at);

        let snapshot = load_snapshot(&conn).unwrap();
        assert_eq!(snapshot.habits.len(), 2);
        assert_eq!(snapshot.habits[0].name, "Read 30 pages");
        assert_eq!(snapshot.entries.len(), 1);

        delete_habit(&conn, &first.id).unwrap();
        let snapshot = load_snapshot(&conn).unwrap();
        assert_eq!(snapshot.habits.len(), 1);
        assert_eq!(snapshot.entries.len(), 0, "entries cascade with the habit");
    }

    #[test]
    fn entries_upsert_and_clear() {
        let conn = open_in_memory().unwrap();
        let habit = create_habit(&conn, "Water", "droplets", "iris").unwrap();
        let today = today_string();

        set_entry(&conn, &habit.id, &today, "done").unwrap();
        set_entry(&conn, &habit.id, &today, "cheat").unwrap();
        let snapshot = load_snapshot(&conn).unwrap();
        assert_eq!(snapshot.entries.len(), 1);
        assert_eq!(status_of(&snapshot, &habit.id, &today).as_deref(), Some("cheat"));

        clear_entry(&conn, &habit.id, &today).unwrap();
        let snapshot = load_snapshot(&conn).unwrap();
        assert!(snapshot.entries.is_empty());
    }

    #[test]
    fn rejects_bad_input_and_future_dates() {
        let conn = open_in_memory().unwrap();

        assert!(create_habit(&conn, "   ", "sun", "coral").is_err());
        assert!(create_habit(&conn, "Stretch", "bad icon!", "coral").is_err());

        let habit = create_habit(&conn, "Stretch", "sun", "coral").unwrap();
        let tomorrow = (Local::now().date_naive() + ChronoDuration::days(1))
            .format("%Y-%m-%d")
            .to_string();
        assert!(set_entry(&conn, &habit.id, &tomorrow, "done").is_err());
        assert!(set_entry(&conn, &habit.id, "not-a-date", "done").is_err());

        let today = today_string();
        assert!(set_entry(&conn, &habit.id, &today, "maybe").is_err());
        assert!(set_entry(&conn, "missing-habit", &today, "done").is_err());
        assert!(update_habit(&conn, "missing-habit", "X", "sun", "coral").is_err());
    }

    #[test]
    fn demo_data_is_populated_and_only_seeded_once() {
        let mut conn = open_in_memory().unwrap();
        let snapshot = seed_demo(&mut conn).unwrap();

        assert_eq!(snapshot.habits.len(), 4);
        assert!(snapshot.entries.len() > 180);

        let today = today_string();
        let read = snapshot
            .habits
            .iter()
            .find(|habit| habit.name == "Read 20 pages")
            .unwrap();
        let water = snapshot
            .habits
            .iter()
            .find(|habit| habit.name == "Drink 2L water")
            .unwrap();
        let scroll = snapshot
            .habits
            .iter()
            .find(|habit| habit.name == "No late-night scroll")
            .unwrap();

        assert_eq!(status_of(&snapshot, &read.id, &today).as_deref(), Some("done"));
        assert_eq!(status_of(&snapshot, &water.id, &today), None);
        assert_eq!(
            status_of(&snapshot, &scroll.id, &today).as_deref(),
            Some("cheat")
        );

        // Fixed recent tiles keep the sample calendars colourful.
        let seven_days_ago = (today_date() - ChronoDuration::days(7))
            .format("%Y-%m-%d")
            .to_string();
        let ten_days_ago = (today_date() - ChronoDuration::days(10))
            .format("%Y-%m-%d")
            .to_string();
        assert_eq!(
            status_of(&snapshot, &read.id, &seven_days_ago).as_deref(),
            Some("cheat")
        );
        assert_eq!(
            status_of(&snapshot, &read.id, &ten_days_ago).as_deref(),
            Some("missed")
        );

        assert!(seed_demo(&mut conn).is_err(), "second seed is refused");
    }

    #[test]
    fn reset_all_clears_habits_and_entries() {
        let mut conn = open_in_memory().unwrap();
        seed_demo(&mut conn).unwrap();

        let snapshot = reset_all(&mut conn).unwrap();
        assert!(snapshot.habits.is_empty());
        assert!(snapshot.entries.is_empty());
        // After a reset, seeding is allowed again.
        assert!(seed_demo(&mut conn).is_ok());
    }
}
