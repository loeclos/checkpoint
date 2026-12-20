mod db;

use std::path::Path;
use std::sync::{Mutex, MutexGuard};

use db::{Entry, Habit, Snapshot};
use rusqlite::Connection;
use tauri::{Manager, State};

struct AppState {
    conn: Mutex<Connection>,
}

fn lock_db<'a>(state: &'a State<'a, AppState>) -> Result<MutexGuard<'a, Connection>, String> {
    state
        .conn
        .lock()
        .map_err(|_| "The local database is busy. Try again in a moment.".to_string())
}

#[tauri::command]
fn load_snapshot(state: State<'_, AppState>) -> Result<Snapshot, String> {
    let conn = lock_db(&state)?;
    db::load_snapshot(&conn)
}

#[tauri::command]
fn create_habit(
    state: State<'_, AppState>,
    name: String,
    icon: String,
    accent: String,
) -> Result<Habit, String> {
    let conn = lock_db(&state)?;
    db::create_habit(&conn, &name, &icon, &accent)
}

#[tauri::command]
fn update_habit(
    state: State<'_, AppState>,
    id: String,
    name: String,
    icon: String,
    accent: String,
) -> Result<Habit, String> {
    let conn = lock_db(&state)?;
    db::update_habit(&conn, &id, &name, &icon, &accent)
}

#[tauri::command]
fn delete_habit(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let conn = lock_db(&state)?;
    db::delete_habit(&conn, &id)
}

#[tauri::command]
fn set_entry(
    state: State<'_, AppState>,
    habit_id: String,
    date: String,
    status: String,
) -> Result<Entry, String> {
    let conn = lock_db(&state)?;
    db::set_entry(&conn, &habit_id, &date, &status)
}

#[tauri::command]
fn clear_entry(state: State<'_, AppState>, habit_id: String, date: String) -> Result<(), String> {
    let conn = lock_db(&state)?;
    db::clear_entry(&conn, &habit_id, &date)
}

#[tauri::command]
fn seed_demo(state: State<'_, AppState>) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::seed_demo(&mut conn)
}

#[tauri::command]
fn reset_all(state: State<'_, AppState>) -> Result<Snapshot, String> {
    let mut conn = lock_db(&state)?;
    db::reset_all(&mut conn)
}

/// Copies an existing Tessera database into the Checkpoint data folder on first launch.
/// Returns true when a legacy database was migrated; never overwrites a Checkpoint database.
fn copy_legacy_database(legacy_dir: &Path, data_dir: &Path) -> std::io::Result<bool> {
    let db_path = data_dir.join("checkpoint.db");
    if db_path.exists() {
        return Ok(false);
    }
    let legacy_db = legacy_dir.join("tessera.db");
    if !legacy_db.exists() {
        return Ok(false);
    }

    std::fs::copy(&legacy_db, &db_path)?;
    for suffix in ["-wal", "-shm"] {
        let source = legacy_dir.join(format!("tessera.db{suffix}"));
        if source.exists() {
            std::fs::copy(&source, data_dir.join(format!("checkpoint.db{suffix}")))?;
        }
    }
    Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app.path().app_data_dir().map_err(|error| {
                std::io::Error::other(format!("Could not find the app data folder: {error}"))
            })?;
            std::fs::create_dir_all(&data_dir)?;
            let db_path = data_dir.join("checkpoint.db");

            // Carry existing Tessera data over to the renamed app on first launch.
            if let Ok(base_dir) = app.path().data_dir() {
                copy_legacy_database(&base_dir.join("dev.tessera.habits"), &data_dir)?;
            }

            let conn = db::open(&db_path).map_err(std::io::Error::other)?;
            app.manage(AppState {
                conn: Mutex::new(conn),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_snapshot,
            create_habit,
            update_habit,
            delete_habit,
            set_entry,
            clear_entry,
            seed_demo,
            reset_all
        ])
        .run(tauri::generate_context!())
        .expect("error while running Checkpoint");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrates_legacy_database_once() {
        let root = std::env::temp_dir().join(format!(
            "checkpoint-legacy-test-{}",
            std::process::id()
        ));
        let legacy_dir = root.join("dev.tessera.habits");
        let data_dir = root.join("dev.checkpoint.habits");
        std::fs::create_dir_all(&legacy_dir).unwrap();
        std::fs::create_dir_all(&data_dir).unwrap();

        std::fs::write(legacy_dir.join("tessera.db"), b"legacy-main").unwrap();
        std::fs::write(legacy_dir.join("tessera.db-wal"), b"legacy-wal").unwrap();

        assert!(copy_legacy_database(&legacy_dir, &data_dir).unwrap());
        assert_eq!(
            std::fs::read(data_dir.join("checkpoint.db")).unwrap(),
            b"legacy-main"
        );
        assert_eq!(
            std::fs::read(data_dir.join("checkpoint.db-wal")).unwrap(),
            b"legacy-wal"
        );

        // An existing Checkpoint database is never overwritten by the legacy copy.
        std::fs::write(data_dir.join("checkpoint.db"), b"current").unwrap();
        std::fs::write(legacy_dir.join("tessera.db"), b"changed").unwrap();
        assert!(!copy_legacy_database(&legacy_dir, &data_dir).unwrap());
        assert_eq!(
            std::fs::read(data_dir.join("checkpoint.db")).unwrap(),
            b"current"
        );

        std::fs::remove_dir_all(root).unwrap();
    }
}
